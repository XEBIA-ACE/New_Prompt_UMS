import { MfaSettings } from '../domain/entities/user';
import { OtpVerificationOutcome } from '../domain/models/auth.models';

export interface AuditEntry {
  eventType: string;
  userId?: string;
  loginTransactionId?: string;
  outcome?: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

/**
 * C4: AuditLogger / C3: Audit Event Logger.
 *
 * SECURITY CONSTRAINT: Full OTP values and raw secrets MUST NEVER be included
 * in any audit log entry. Only metadata, hashes, or redacted values are permitted.
 *
 * TODO: Wire to external Audit Logging Store once specified.
 */
export class AuditLogger {
  private readonly entries: AuditEntry[] = [];

  logLoginAttempt(
    userId: string | undefined,
    successFlag: boolean,
    context?: Record<string, unknown>,
  ): void {
    this.record({
      eventType: 'login_attempt',
      userId,
      outcome: successFlag ? 'success' : 'failure',
      timestamp: new Date().toISOString(),
      metadata: context,
    });
  }

  logOtpGenerated(
    userId: string,
    loginTransactionId: string,
    metadata?: Record<string, unknown>,
  ): void {
    // SECURITY: Never include plaintext OTP in metadata or logs.
    this.record({
      eventType: 'otp_generated',
      userId,
      loginTransactionId,
      outcome: 'issued',
      timestamp: new Date().toISOString(),
      metadata,
    });
  }

  logOtpVerified(
    userId: string,
    loginTransactionId: string,
    outcome: OtpVerificationOutcome,
    metadata?: Record<string, unknown>,
  ): void {
    // SECURITY: Never include plaintext OTP in metadata or logs.
    this.record({
      eventType: 'otp_verified',
      userId,
      loginTransactionId,
      outcome,
      timestamp: new Date().toISOString(),
      metadata,
    });
  }

  logMfaEvent(userId: string, transactionRef: string, eventType: string, outcome: string): void {
    this.record({
      eventType,
      userId,
      loginTransactionId: transactionRef,
      outcome,
      timestamp: new Date().toISOString(),
    });
  }

  logMfaSettingsChange(
    userId: string,
    previousSettings: MfaSettings,
    newSettings: MfaSettings,
  ): void {
    this.record({
      eventType: 'mfa_settings_changed',
      userId,
      timestamp: new Date().toISOString(),
      metadata: {
        previousEmailMfaEnabled: previousSettings.emailMfaEnabled,
        newEmailMfaEnabled: newSettings.emailMfaEnabled,
      },
    });
  }

  getRecordedEntries(): readonly AuditEntry[] {
    return this.entries;
  }

  private record(entry: AuditEntry): void {
    this.entries.push(entry);
  }
}
