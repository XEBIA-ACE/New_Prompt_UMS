import { RedisConnectionHelper } from '../db/redis';
import { EmailMfaOtp, OtpState } from '../domain/entities/email-mfa-otp';

/**
 * C4: EmailMfaOtpRepository / C3: MFA Challenge Repository.
 */
export interface EmailMfaOtpRepository {
  findLatestByTransactionId(loginTransactionId: string): Promise<EmailMfaOtp | null>;
  findAllByTransactionId(loginTransactionId: string): Promise<EmailMfaOtp[]>;
  save(otp: EmailMfaOtp): Promise<EmailMfaOtp>;
}

/**
 * C4: EmailMfaOtpRepositoryRedisImpl
 * Persists OTP hashes and lifecycle metadata in Redis with TTL >= validity window.
 * Stores only hashed OTP values, never plaintext.
 * Falls back to an in-memory map when Redis is not configured in this scaffold.
 */
export class EmailMfaOtpRepositoryRedisImpl implements EmailMfaOtpRepository {
  private readonly otpsByTransaction = new Map<string, EmailMfaOtp[]>();

  constructor(
    private readonly redisHelper?: RedisConnectionHelper,
    private readonly clockSkewToleranceSeconds: number = 0,
  ) {}

  async findLatestByTransactionId(loginTransactionId: string): Promise<EmailMfaOtp | null> {
    const all = await this.findAllByTransactionId(loginTransactionId);
    if (all.length === 0) {
      return null;
    }
    return all[all.length - 1];
  }

  async findAllByTransactionId(loginTransactionId: string): Promise<EmailMfaOtp[]> {
    const client = await this.getConnectedClient();
    if (client) {
      const raw = await client.get(this.key(loginTransactionId));
      return raw ? this.deserializeList(raw) : [];
    }
    return [...(this.otpsByTransaction.get(loginTransactionId) ?? [])];
  }

  async save(otp: EmailMfaOtp): Promise<EmailMfaOtp> {
    const client = await this.getConnectedClient();
    if (client) {
      const existing = await this.findAllByTransactionId(otp.loginTransactionId);
      const index = existing.findIndex((item) => item.id === otp.id);
      if (index >= 0) {
        existing[index] = otp;
      } else {
        existing.push(otp);
      }
      const ttlSeconds = Math.max(
        60,
        Math.ceil((otp.expiresAt.getTime() - Date.now()) / 1000) + this.clockSkewToleranceSeconds,
      );
      await client.set(
        this.key(otp.loginTransactionId),
        this.serializeList(existing),
        'EX',
        ttlSeconds,
      );
      return otp;
    }

    const existing = [...(this.otpsByTransaction.get(otp.loginTransactionId) ?? [])];
    const index = existing.findIndex((item) => item.id === otp.id);
    if (index >= 0) {
      existing[index] = otp;
    } else {
      existing.push(otp);
    }
    this.otpsByTransaction.set(otp.loginTransactionId, existing);
    return otp;
  }

  private async getConnectedClient() {
    const client = this.redisHelper?.getClient() ?? null;
    if (client && client.status === 'wait') {
      await client.connect();
    }
    return client;
  }

  private key(loginTransactionId: string): string {
    return `svc001:mfa_otp:${loginTransactionId}`;
  }

  private serializeList(otps: EmailMfaOtp[]): string {
    return JSON.stringify(
      otps.map((otp) => ({
        id: otp.id,
        loginTransactionId: otp.loginTransactionId,
        userId: otp.userId,
        otpHash: otp.otpHash,
        state: otp.state,
        createdAt: otp.createdAt.toISOString(),
        expiresAt: otp.expiresAt.toISOString(),
        usedAt: otp.usedAt?.toISOString(),
        invalidatedAt: otp.invalidatedAt?.toISOString(),
        attemptCount: otp.attemptCount,
      })),
    );
  }

  private deserializeList(raw: string): EmailMfaOtp[] {
    const items = JSON.parse(raw) as Array<{
      id: string;
      loginTransactionId: string;
      userId: string;
      otpHash: string;
      state: OtpState;
      createdAt: string;
      expiresAt: string;
      usedAt?: string;
      invalidatedAt?: string;
      attemptCount: number;
    }>;
    return items.map(
      (item) =>
        new EmailMfaOtp(
          item.id,
          item.loginTransactionId,
          item.userId,
          item.otpHash,
          item.state,
          new Date(item.createdAt),
          new Date(item.expiresAt),
          item.usedAt ? new Date(item.usedAt) : undefined,
          item.invalidatedAt ? new Date(item.invalidatedAt) : undefined,
          item.attemptCount,
        ),
    );
  }
}
