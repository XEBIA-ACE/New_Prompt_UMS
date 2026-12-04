import { ConfigProvider } from '../config/config-provider';
import { AbuseSignal, OtpAttemptEvent } from '../domain/models/auth.models';
import { AbuseEventPublisher } from '../infrastructure/abuse-event.publisher';
import { AuditLogger } from '../infrastructure/audit-logger';

/**
 * C4: AbuseSignalService / C3: OTP Abuse Signal Generator.
 * Records OTP verification attempts and emits abuse signals to external rate limiting /
 * abuse detection systems without enforcing blocking or throttling locally.
 *
 * SECURITY CONSTRAINT: Full OTP values must never be stored or published.
 * TODO: Threshold heuristics are stubbed because the spec does not mandate concrete thresholds.
 */
export class AbuseSignalService {
  private readonly recentAttempts: OtpAttemptEvent[] = [];

  constructor(
    private readonly abuseEventPublisher: AbuseEventPublisher,
    private readonly auditLogger: AuditLogger,
    private readonly configProvider: ConfigProvider,
  ) {}

  async recordOtpAttempt(event: OtpAttemptEvent): Promise<void> {
    this.recentAttempts.push(event);
    await this.abuseEventPublisher.publishOtpAttempt(event);
    await this.emitAbuseSignalsIfNeeded(event.userId, event.loginTransactionId);
  }

  async emitAbuseSignalsIfNeeded(
    userId: string,
    loginTransactionId: string,
  ): Promise<AbuseSignal | null> {
    const config = this.configProvider.getAbuseDetectionConfig();
    const cutoffMs = Date.now() - config.windowSeconds * 1000;

    const failedCount = this.recentAttempts.filter(
      (attempt) =>
        attempt.userId === userId &&
        attempt.outcome !== 'valid' &&
        attempt.timestamp.getTime() >= cutoffMs,
    ).length;

    if (failedCount < config.maxFailedAttemptsWindow) {
      return null;
    }

    const signal: AbuseSignal = {
      userId,
      loginTransactionId,
      reason: 'excessive_failed_otp_attempts',
      failedAttemptCount: failedCount,
      windowSeconds: config.windowSeconds,
      detectedAt: new Date(),
    };

    this.auditLogger.logMfaEvent(
      userId,
      loginTransactionId,
      'otp_abuse_signal_emitted',
      signal.reason,
    );
    await this.abuseEventPublisher.publishAbuseSignal(signal);
    return signal;
  }
}
