import crypto from 'crypto';
import { ConfigProvider } from '../config/config-provider';
import { LoginTransaction } from '../domain/entities/login-transaction';
import {
  LoginCommand,
  LoginResult,
  MfaChallengeResult,
  MfaVerificationResult,
  TokenRefreshResponse,
  VerifyMfaCommand,
} from '../domain/models/auth.models';
import { MfaPolicyEngine } from '../domain/services/mfa-policy.engine';
import { PasswordAuthenticationService } from '../domain/services/password-auth.service';
import { SessionTokenIssuer } from '../domain/services/session-token.issuer';
import { AbuseEventPublisher } from '../infrastructure/abuse-event.publisher';
import { AuditLogger } from '../infrastructure/audit-logger';
import { LoggingObservabilityAdapter } from '../infrastructure/observability.adapter';
import { LoginTransactionRepository } from '../repositories/login-transaction.repository';
import { UserRepository } from '../repositories/user.repository';
import { MfaChallengeOrchestrator } from './mfa-challenge.orchestrator';
import { OtpVerificationService } from './otp-verification.service';

/**
 * C4: AuthApplicationService / C3: Authentication Application Service.
 * Orchestrates login, MFA challenge initiation, OTP verification, token refresh, and logout.
 */
export class AuthApplicationService {
  constructor(
    private readonly passwordAuthService: PasswordAuthenticationService,
    private readonly mfaPolicyEngine: MfaPolicyEngine,
    private readonly mfaChallengeOrchestrator: MfaChallengeOrchestrator,
    private readonly otpVerificationService: OtpVerificationService,
    private readonly sessionTokenIssuer: SessionTokenIssuer,
    private readonly userRepository: UserRepository,
    private readonly loginTransactionRepository: LoginTransactionRepository,
    private readonly configProvider: ConfigProvider,
    private readonly auditLogger: AuditLogger,
    private readonly eventPublisher: AbuseEventPublisher,
    private readonly observabilityAdapter: LoggingObservabilityAdapter,
  ) {}

  async authenticateAndMaybeChallenge(command: LoginCommand): Promise<LoginResult> {
    const authResult = await this.passwordAuthService.verifyCredentials(
      command.username,
      command.password,
    );

    if (authResult.status === 'invalid') {
      this.auditLogger.logLoginAttempt(undefined, false, {
        correlationId: command.correlationId,
      });
      return { status: 'invalid_credentials' };
    }

    if (authResult.status === 'locked') {
      this.auditLogger.logLoginAttempt(authResult.user.id, false, {
        reason: 'account_locked',
        correlationId: command.correlationId,
      });
      return { status: 'account_locked' };
    }

    const user = authResult.user;
    const mfaRequired = await this.mfaPolicyEngine.isMfaRequired(user.id, {
      correlationId: command.correlationId,
    });

    if (!mfaRequired) {
      const tokens = this.sessionTokenIssuer.issueTokens(user.id);
      this.auditLogger.logLoginAttempt(user.id, true, {
        mfaUsed: false,
        correlationId: command.correlationId,
      });
      await this.eventPublisher.publishUserLoggedIn({
        userId: user.id,
        mfaUsed: false,
      });
      this.observabilityAdapter.recordMetric('auth.login.success', 1, { mfa: 'false' });

      return {
        status: 'success',
        response: {
          result: 'success',
          accessToken: tokens.accessToken,
          tokenType: tokens.tokenType,
          expiresIn: tokens.expiresIn,
          refreshToken: tokens.refreshToken,
        },
      };
    }

    const now = new Date();
    const otpConfig = this.configProvider.getOtpConfig();
    const transaction = new LoginTransaction(
      crypto.randomUUID(),
      user.id,
      'email',
      'OPEN',
      now,
      new Date(
        now.getTime() +
          (otpConfig.validityWindowSeconds + otpConfig.clockSkewToleranceSeconds) * 1000,
      ),
    );
    await this.loginTransactionRepository.save(transaction);

    const challenge = await this.startEmailMfaChallenge(transaction.id);
    if (!challenge) {
      return { status: 'invalid_credentials' };
    }

    return {
      status: 'mfa_required',
      response: {
        result: 'mfa_required',
        loginTransactionId: challenge.loginTransactionId,
        mfaChannel: challenge.mfaChannel,
        ...(challenge.otpDeliveryHint ? { otpDeliveryHint: challenge.otpDeliveryHint } : {}),
      },
    };
  }

  async startEmailMfaChallenge(loginTransactionId: string): Promise<MfaChallengeResult | null> {
    const transaction = await this.loginTransactionRepository.findById(loginTransactionId);
    if (!transaction || !transaction.isEligibleForMfa()) {
      return null;
    }

    const user = await this.userRepository.findById(transaction.userId);
    if (!user || !user.mfaSettings.email) {
      return null;
    }

    return this.mfaChallengeOrchestrator.createOrResendChallenge(
      transaction,
      user.mfaSettings.email,
    );
  }

  async verifyEmailMfa(command: VerifyMfaCommand): Promise<MfaVerificationResult> {
    const transaction = await this.loginTransactionRepository.findById(command.loginTransactionId);
    if (!transaction || !transaction.isEligibleForMfa()) {
      return { status: 'not_found' };
    }

    const verification = await this.otpVerificationService.verifyOtp(
      transaction.id,
      command.otpCode,
      transaction.userId,
      command.correlationId,
    );

    await this.mfaChallengeOrchestrator.handlePostVerification(transaction, verification.outcome);

    if (verification.outcome !== 'valid') {
      return {
        status: 'failed',
        outcome: verification.outcome,
      };
    }

    const tokens = this.sessionTokenIssuer.issueTokens(transaction.userId);
    this.auditLogger.logLoginAttempt(transaction.userId, true, {
      mfaUsed: true,
      loginTransactionId: transaction.id,
      correlationId: command.correlationId,
    });
    await this.eventPublisher.publishUserLoggedIn({
      userId: transaction.userId,
      mfaUsed: true,
    });
    this.observabilityAdapter.recordMetric('auth.login.success', 1, { mfa: 'true' });

    return {
      status: 'success',
      response: {
        result: 'success',
        accessToken: tokens.accessToken,
        tokenType: tokens.tokenType,
        expiresIn: tokens.expiresIn,
        refreshToken: tokens.refreshToken,
      },
    };
  }

  refreshToken(refreshToken: string): TokenRefreshResponse | null {
    const refreshed = this.sessionTokenIssuer.refreshAccessToken(refreshToken);
    if (!refreshed) {
      return null;
    }
    return {
      accessToken: refreshed.accessToken,
      tokenType: refreshed.tokenType,
      expiresIn: refreshed.expiresIn,
      refreshToken: refreshed.refreshToken,
    };
  }

  logout(accessToken: string): boolean {
    return this.sessionTokenIssuer.revokeAccessToken(accessToken);
  }
}
