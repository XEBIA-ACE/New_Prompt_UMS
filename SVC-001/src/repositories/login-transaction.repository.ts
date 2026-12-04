import { RedisConnectionHelper } from '../db/redis';
import { LoginTransaction } from '../domain/entities/login-transaction';

/**
 * C4: LoginTransactionRepository
 */
export interface LoginTransactionRepository {
  findById(transactionId: string): Promise<LoginTransaction | null>;
  save(transaction: LoginTransaction): Promise<LoginTransaction>;
}

/**
 * C4: LoginTransactionRepositoryRedisImpl
 * Stores ephemeral login transactions in Redis with TTL matching the MFA window.
 * Falls back to an in-memory map when Redis is not configured in this scaffold.
 */
export class LoginTransactionRepositoryRedisImpl implements LoginTransactionRepository {
  private readonly store = new Map<string, LoginTransaction>();

  constructor(private readonly redisHelper?: RedisConnectionHelper) {}

  async findById(transactionId: string): Promise<LoginTransaction | null> {
    const client = this.redisHelper?.getClient();
    if (client && client.status === 'ready') {
      const raw = await client.get(this.key(transactionId));
      if (!raw) {
        return null;
      }
      return this.deserialize(raw);
    }
    return this.store.get(transactionId) ?? null;
  }

  async save(transaction: LoginTransaction): Promise<LoginTransaction> {
    const client = this.redisHelper?.getClient();
    if (client && client.status === 'ready') {
      const ttlSeconds = Math.max(
        1,
        Math.ceil((transaction.expiresAt.getTime() - Date.now()) / 1000),
      );
      await client.set(this.key(transaction.id), this.serialize(transaction), 'EX', ttlSeconds);
    }
    this.store.set(transaction.id, transaction);
    return transaction;
  }

  private key(transactionId: string): string {
    return `svc001:login_tx:${transactionId}`;
  }

  private serialize(tx: LoginTransaction): string {
    return JSON.stringify({
      id: tx.id,
      userId: tx.userId,
      mfaChannel: tx.mfaChannel,
      status: tx.status,
      createdAt: tx.createdAt.toISOString(),
      expiresAt: tx.expiresAt.toISOString(),
      completedAt: tx.completedAt?.toISOString(),
    });
  }

  private deserialize(raw: string): LoginTransaction {
    const data = JSON.parse(raw) as {
      id: string;
      userId: string;
      mfaChannel: 'email';
      status: LoginTransaction['status'];
      createdAt: string;
      expiresAt: string;
      completedAt?: string;
    };
    return new LoginTransaction(
      data.id,
      data.userId,
      data.mfaChannel,
      data.status,
      new Date(data.createdAt),
      new Date(data.expiresAt),
      data.completedAt ? new Date(data.completedAt) : undefined,
    );
  }
}
