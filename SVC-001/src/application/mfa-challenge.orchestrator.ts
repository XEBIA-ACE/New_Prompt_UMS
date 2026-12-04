import { LoginTransaction } from '../domain/entities/login-transaction';
import {
  MfaChallengeResult,
  OtpVerificationOutcome,
  OtpVerificationResult,
} from '../domain/models/auth.models';
import { IMfaProviderStrategy } from '../domain/services/mfa-provider.strategy';
import { OtpLifecycleService } from '../domain/services/otp-lifecycle.service';
import { AbuseEventPublisher } from '../infrastructure/abuse-event.publisher';
import { AuditLogger } from '../infrastructure/audit-logger';
import { LoggingObservabilityAdapter } from '../infrastructure/observability.adapter';
import { LoginTransactionRepository } from '../repositories/login-transaction.repository';

/**
 * C4: MfaChallengeOrchestrator / C3: MFA Orchestration Service.
 * Coordinates MFA challenge creation/resend and post-verification transaction updates.
 */
export class MfaChallengeOrchestrator {
  private readonly strategies = new Map<'email', IMfaProviderStrategy>();

  constructor(
    strategies: IMfaProviderStrategy[],
    private readonly loginTransactionRepository: LoginTransactionRepository,
    private readonly otpLifecycleService: OtpLifecycleService,
    private readonly auditLogger: AuditLogger,
    private readonly eventPublisher: AbuseEventPublisher,
    private readonly observabilityAdapter: LoggingObservabilityAdapter,
  ) {
    for (const strategy of strategies) {
      this.strategies.set(strategy.channel, strategy);
    }
  }

  async createOrResendChallenge(
    transaction: LoginTransaction,
    destination: string,
  ): Promise<MfaChallengeResult> {
    const strategy = this.getStrategy(transaction.mfaChannel);
    const challenge = await strategy.createChallenge(
      transaction.id,
      transaction.userId,
      destination,
    );

    this.auditLogger.logMfaEvent(
      transaction.userId,
      transaction.id,
      'mfa_challenge_created',
      'issued',
    );
    await this.eventPublisher.publishMfaChallenged({
      userId: transaction.userId,
      loginTransactionId: transaction.id,
      mfaChannel: transaction.mfaChannel,
    });
    this.observabilityAdapter.recordMetric('auth.mfa.challenge.created', 1, {
      channel: transaction.mfaChannel,
    });

    return challenge;
  }

  async verifyMfaChallenge(
    transaction: LoginTransaction,
    submittedOtp: string,
    correlationId?: string,
  ): Promise<OtpVerificationResult> {
    const strategy = this.getStrategy(transaction.mfaChannel);
    return strategy.verifyChallenge(
      transaction.id,
      submittedOtp,
      transaction.userId,
      correlationId,
    );
  }

  async handlePostVerification(
    transaction: LoginTransaction,
    outcome: OtpVerificationOutcome,
  ): Promise<void> {
    const now = new Date();
    if (outcome === 'valid') {
      transaction.markCompleted(now);
      await this.loginTransactionRepository.save(transaction);
      await this.otpLifecycleService.invalidatePreviousOtps(transaction.id, now);
      this.auditLogger.logMfaEvent(
        transaction.userId,
        transaction.id,
        'mfa_verification_succeeded',
        'valid',
      );
      await this.eventPublisher.publishMfaSucceeded({
        userId: transaction.userId,
        loginTransactionId: transaction.id,
      });
    } else {
      this.auditLogger.logMfaEvent(
        transaction.userId,
        transaction.id,
        'mfa_verification_failed',
        outcome,
      );
      await this.eventPublisher.publishMfaFailed({
        userId: transaction.userId,
        loginTransactionId: transaction.id,
        outcome,
      });
    }
  }

  private getStrategy(channel: 'email'): IMfaProviderStrategy {
    const strategy = this.strategies.get(channel);
    if (!strategy) {
      throw new Error(`Unsupported MFA channel: ${channel}`);
    }
    return strategy;
  }
}
