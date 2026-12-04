/**
 * C4: MfaSettings
 * User MFA configuration entity.
 */
export class MfaSettings {
  constructor(
    public emailMfaEnabled: boolean,
    public email?: string,
    public emailVerified?: boolean,
  ) {}
}

/**
 * C4: User
 * Domain entity representing an account identity, stored password hash, and MFA configuration.
 */
export class User {
  constructor(
    public readonly id: string,
    public readonly username: string,
    public readonly passwordHash: string,
    public mfaSettings: MfaSettings,
    public readonly isLocked: boolean = false,
    public readonly isActive: boolean = true,
  ) {}
}
