import { ConfigProvider } from '../../config/config-provider';
import { AuditLogger } from '../../infrastructure/audit-logger';
import { EmailFacade } from '../../infrastructure/email.facade';
import { MfaEmailBuilder } from '../../infrastructure/mfa-email.builder';
import { EmailMfaOtpRepository } from '../../repositories/email-mfa-otp.repository';
import { MfaChallengeResult, OtpVerificationResult } from '../models/auth.models';
import { OtpGenerator } from './otp-generator';
import { OtpLifecycleService } from './otp-lifecycle.service';

/**
 * C4: IMfaProviderStrategy / C3: MFA Provider Strategy Interface.
 */
export interface IMfaProviderStrategy {
  readonly channel: 'email';
  createChallenge(
    loginTransactionId: string,
    userId: string,
    destination: string,
  ): Promise<MfaChallengeResult>;
  verifyChallenge(
    loginTransactionId: string,
    submittedOtp: string,
    userId?: string,
    correlationId?: string,
  ): Promise<OtpVerificationResult>;
}

export interface IOtpVerifier {
  verifyOtp(
    loginTransactionId: string,
    submittedOtp: string,
    userId: string,
    correlationId?: string,
  ): Promise<OtpVerificationResult>;
}

/**
 * C4: EmailMfaProviderStrategy / C3: EmailMfaProvider.
 * Concrete email MFA strategy generating/storing hashed OTPs and sending MFA emails.
 */
export class EmailMfaProviderStrategy implements IMfaProviderStrategy {
  public readonly channel = 'email' as const;

  constructor(
    private readonly otpGenerator: OtpGenerator,
    private readonly otpLifecycleService: OtpLifecycleService,
    private readonly otpRepository: EmailMfaOtpRepository,
    private readonly emailBuilder: MfaEmailBuilder,
    private readonly emailFacade: EmailFacade,
    private readonly auditLogger: AuditLogger,
    private readonly configProvider: ConfigProvider,
    private readonly otpVerifier: IOtpVerifier,
  ) {}

  async createChallenge(
    loginTransactionId: string,
    userId: string,
    destination: string,
  ): Promise<MfaChallengeResult> {
    const now = new Date();
    const policy = this.configProvider.getOtpLifecyclePolicy();
    const otpConfig = this.configProvider.getOtpConfig();

    if (policy.allowReuseOnResend) {
      const latest = await this.otpRepository.findLatestByTransactionId(loginTransactionId);
      if (latest && latest.canVerify(now, otpConfig.clockSkewToleranceSeconds)) {
        // Note: plaintext OTP is never stored, so resend-without-regeneration returns
        // existing expiry metadata without re-creating the OTP record.
        this.auditLogger.logMfaEvent(userId, loginTransactionId, 'otp_reused', 'issued');
        return {
          loginTransactionId,
          mfaChannel: 'email',
          expiresAt: latest.expiresAt,
          otpDeliveryHint: this.maskEmail(destination),
        };
      }
    }

    const generated = this.otpGenerator.generateOtp(now);
    const persisted = await this.otpLifecycleService.createOrRegenerate({
      loginTransactionId,
      userId,
      otpHash: generated.otpHash,
      expiresAt: generated.expiresAt,
      now,
    });

    const emailMessage = this.emailBuilder.buildEmail({
      toAddress: destination,
      plaintextOtp: generated.plaintextOtp,
      expiresAt: persisted.expiresAt,
    });

    await this.emailFacade.sendMfaEmail(emailMessage);

    // SECURITY: Never log plaintext OTP.
    this.auditLogger.logOtpGenerated(userId, loginTransactionId, {
      otpId: persisted.id,
      expiresAt: persisted.expiresAt.toISOString(),
    });

    return {
      loginTransactionId,
      mfaChannel: 'email',
      expiresAt: persisted.expiresAt,
      otpDeliveryHint: this.maskEmail(destination),
    };
  }

  async verifyChallenge(
    loginTransactionId: string,
    submittedOtp: string,
    userId: string = '',
    correlationId?: string,
  ): Promise<OtpVerificationResult> {
    return this.otpVerifier.verifyOtp(loginTransactionId, submittedOtp, userId, correlationId);
  }

  private maskEmail(email: string): string {
    const parts = email.split('@');
    if (parts.length !== 2 || parts[0].length === 0) {
      return '***';
    }
    const local = parts[0];
    const prefix = local.slice(0, Math.min(2, local.length));
    return `${prefix}***@${parts[1]}`;
  }
}
