export type LoginTransactionStatus = 'OPEN' | 'COMPLETED' | 'EXPIRED' | 'CLOSED';

/**
 * C4: LoginTransaction
 * Ephemeral transaction tying a password-authenticated login attempt to an MFA challenge.
 */
export class LoginTransaction {
  constructor(
    public readonly id: string,
    public readonly userId: string,
    public readonly mfaChannel: 'email',
    public status: LoginTransactionStatus,
    public readonly createdAt: Date,
    public readonly expiresAt: Date,
    public completedAt?: Date,
  ) {}

  isEligibleForMfa(now: Date = new Date()): boolean {
    if (this.status !== 'OPEN') {
      return false;
    }
    return now.getTime() <= this.expiresAt.getTime();
  }

  markCompleted(now: Date = new Date()): void {
    this.status = 'COMPLETED';
    this.completedAt = now;
  }

  markClosed(): void {
    this.status = 'CLOSED';
  }
}
