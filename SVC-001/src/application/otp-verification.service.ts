import {
  OtpAttemptEvent,
  OtpVerificationOutcome,
  OtpVerificationResult,
} from '../domain/models/auth.models';
import { IOtpVerifier } from '../domain/services/mfa-provider.strategy';
import { OtpLifecycleService } from '../domain/services/otp-lifecycle.service';
import { AuditLogger } from '../infrastructure/audit-logger';
import { CryptoRandomProvider } from '../infrastructure/crypto-random.provider';
import { LoggingObservabilityAdapter } from '../infrastructure/observability.adapter';
import { EmailMfaOtpRepository } from '../repositories/email-mfa-otp.repository';
import { AbuseSignalService } from './abuse-signal.service';

/**
 * C4: OtpVerificationService
 * Verifies submitted OTP codes against stored hashed OTPs for a login transaction,
 * classifies outcomes (valid, expired, already_used, invalidated, incorrect),
 * updates lifecycle state, and always records attempts for abuse monitoring and audit.
 */
export class OtpVerificationService implements IOtpVerifier {
  constructor(
    private readonly otpRepository: EmailMfaOtpRepository,
    private readonly otpLifecycleService: OtpLifecycleService,
    private readonly cryptoRandomProvider: CryptoRandomProvider,
    private readonly abuseSignalService: AbuseSignalService,
    private readonly auditLogger: AuditLogger,
    private readonly observabilityAdapter: LoggingObservabilityAdapter,
  ) {}

  async verifyOtp(
    loginTransactionId: string,
    submittedOtp: string,
    userId: string,
    correlationId?: string,
  ): Promise<OtpVerificationResult> {
    const now = new Date();
    const otps = await this.otpRepository.findAllByTransactionId(loginTransactionId);

    // Search newest-first so the most recent matching OTP takes precedence.
    const matchedOtp = [...otps]
      .reverse()
      .find((otp) => this.cryptoRandomProvider.compareHashSecurely(submittedOtp, otp.otpHash));

    let outcome: OtpVerificationOutcome;
    let otpId: string | undefined;

    if (!matchedOtp) {
      outcome = 'incorrect';
    } else {
      otpId = matchedOtp.id;
      matchedOtp.attemptCount += 1;
      outcome = await this.otpLifecycleService.classifyVerification(matchedOtp, now);
      if (outcome !== 'valid') {
        await this.otpRepository.save(matchedOtp);
      }
    }

    // SECURITY: Never include raw OTP in logs, events, or telemetry — use truncated hash fingerprint only.
    const otpFingerprint = this.cryptoRandomProvider.hashSecret(submittedOtp).slice(0, 12);

    const attemptEvent: OtpAttemptEvent = {
      userId,
      loginTransactionId,
      outcome,
      timestamp: now,
      otpFingerprint,
      correlationId,
    };

    await this.abuseSignalService.recordOtpAttempt(attemptEvent);

    this.auditLogger.logOtpVerified(userId, loginTransactionId, outcome, {
      otpId,
      otpFingerprint,
      correlationId,
    });

    this.observabilityAdapter.recordMetric('auth.mfa.otp.verification', 1, {
      outcome,
    });

    return { outcome, otpId };
  }
}
