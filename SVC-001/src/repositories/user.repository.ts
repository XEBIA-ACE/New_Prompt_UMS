import { DatabaseConnectionHelper } from '../db/postgres';
import { MfaSettings, User } from '../domain/entities/user';

/**
 * C4: UserRepository / C3: User Repository Interface.
 */
export interface UserRepository {
  findByUsernameOrEmail(identifier: string): Promise<User | null>;
  findByIdentifier(identifier: string): Promise<User | null>;
  findById(userId: string): Promise<User | null>;
  updateMfaSettings(userId: string, mfaSettings: MfaSettings): Promise<User | null>;
  save(user: User): Promise<User>;
}

/**
 * C4: UserRepositoryJpaImpl
 * Relational database repository implementation for User and MfaSettings.
 *
 * TODO: The specification is silent on schema migrations and data seeding strategy
 * for existing users/MFA settings. This scaffold retains the PostgreSQL connection
 * helper and provides an in-memory backing map for stubbed local execution until
 * SQL schema/ORM mappings are finalized.
 */
export class UserRepositoryJpaImpl implements UserRepository {
  private readonly usersById = new Map<string, User>();

  constructor(private readonly dbHelper?: DatabaseConnectionHelper) {}

  async findByUsernameOrEmail(identifier: string): Promise<User | null> {
    const normalized = identifier.trim().toLowerCase();
    for (const user of this.usersById.values()) {
      if (
        user.username.toLowerCase() === normalized ||
        user.mfaSettings.email?.toLowerCase() === normalized
      ) {
        return user;
      }
    }
    return null;
  }

  async findByIdentifier(identifier: string): Promise<User | null> {
    return this.findByUsernameOrEmail(identifier);
  }

  async findById(userId: string): Promise<User | null> {
    return this.usersById.get(userId) ?? null;
  }

  async updateMfaSettings(userId: string, mfaSettings: MfaSettings): Promise<User | null> {
    const existing = this.usersById.get(userId);
    if (!existing) {
      return null;
    }
    existing.mfaSettings = new MfaSettings(
      mfaSettings.emailMfaEnabled,
      mfaSettings.email ?? existing.mfaSettings.email,
      mfaSettings.emailVerified ?? existing.mfaSettings.emailVerified,
    );
    return this.save(existing);
  }

  async save(user: User): Promise<User> {
    // TODO: Execute parameterized SQL via this.dbHelper?.getPool() once user table schema is specified.
    void this.dbHelper;
    this.usersById.set(user.id, user);
    return user;
  }
}
