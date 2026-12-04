export enum OtpState {
  ISSUED = 'ISSUED',
  USED = 'USED',
  EXPIRED = 'EXPIRED',
  INVALIDATED = 'INVALIDATED',
}

/**
 * C4: EmailMfaOtp
 * Domain entity representing a single email-based OTP record and its lifecycle state.
 * Stores only the hashed OTP value, never plaintext.
 */
export class EmailMfaOtp {
  constructor(
    public readonly id: string,
    public readonly loginTransactionId: string,
    public readonly userId: string,
    public readonly otpHash: string,
    public state: OtpState,
    public readonly createdAt: Date,
    public readonly expiresAt: Date,
    public usedAt?: Date,
    public invalidatedAt?: Date,
    public attemptCount: number = 0,
  ) {}

  isExpired(now: Date, clockSkewToleranceSeconds: number = 0): boolean {
    const allowedExpiryMs = this.expiresAt.getTime() + clockSkewToleranceSeconds * 1000;
    return now.getTime() > allowedExpiryMs;
  }

  canVerify(now: Date, clockSkewToleranceSeconds: number = 0): boolean {
    return this.state === OtpState.ISSUED && !this.isExpired(now, clockSkewToleranceSeconds);
  }

  markUsed(now: Date = new Date()): void {
    this.state = OtpState.USED;
    this.usedAt = now;
  }

  markExpired(): void {
    this.state = OtpState.EXPIRED;
  }

  markInvalidated(now: Date = new Date()): void {
    this.state = OtpState.INVALIDATED;
    this.invalidatedAt = now;
  }
}
