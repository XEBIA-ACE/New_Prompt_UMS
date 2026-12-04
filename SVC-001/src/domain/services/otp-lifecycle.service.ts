import crypto from 'crypto';
import { ConfigProvider } from '../../config/config-provider';
import { EmailMfaOtpRepository } from '../../repositories/email-mfa-otp.repository';
import { EmailMfaOtp, OtpState } from '../entities/email-mfa-otp';
import { OtpVerificationOutcome } from '../models/auth.models';

/**
 * C4: OtpLifecycleService / C3: OTP Lifecycle & Verification Service.
 * Manages OTP lifecycle states (ISSUED, USED, EXPIRED, INVALIDATED), validity windows
 * with clock skew tolerance, and verification classification.
 */
export class OtpLifecycleService {
  constructor(
    private readonly otpRepository: EmailMfaOtpRepository,
    private readonly configProvider: ConfigProvider,
  ) {}

  async createOrRegenerate(params: {
    loginTransactionId: string;
    userId: string;
    otpHash: string;
    expiresAt: Date;
    now?: Date;
  }): Promise<EmailMfaOtp> {
    const now = params.now ?? new Date();
    const policy = this.configProvider.getOtpLifecyclePolicy();

    if (policy.invalidatePreviousOnRegenerate) {
      await this.invalidatePreviousOtps(params.loginTransactionId, now);
    }

    const otp = new EmailMfaOtp(
      crypto.randomUUID(),
      params.loginTransactionId,
      params.userId,
      params.otpHash,
      OtpState.ISSUED,
      now,
      params.expiresAt,
    );

    return this.otpRepository.save(otp);
  }

  async invalidatePreviousOtps(loginTransactionId: string, now: Date = new Date()): Promise<void> {
    const existingOtps = await this.otpRepository.findAllByTransactionId(loginTransactionId);
    for (const otp of existingOtps) {
      if (otp.state === OtpState.ISSUED) {
        otp.markInvalidated(now);
        await this.otpRepository.save(otp);
      }
    }
  }

  async classifyVerification(
    matchedOtp: EmailMfaOtp,
    now: Date = new Date(),
  ): Promise<OtpVerificationOutcome> {
    const config = this.configProvider.getOtpConfig();

    if (matchedOtp.state === OtpState.USED) {
      return 'already_used';
    }

    if (matchedOtp.state === OtpState.INVALIDATED) {
      return 'invalidated';
    }

    if (matchedOtp.state === OtpState.EXPIRED) {
      return 'expired';
    }

    if (matchedOtp.isExpired(now, config.clockSkewToleranceSeconds)) {
      matchedOtp.markExpired();
      await this.otpRepository.save(matchedOtp);
      return 'expired';
    }

    if (matchedOtp.canVerify(now, config.clockSkewToleranceSeconds)) {
      matchedOtp.markUsed(now);
      await this.otpRepository.save(matchedOtp);
      return 'valid';
    }

    return 'invalidated';
  }
}
