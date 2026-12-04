import { PasswordHasher } from '../../infrastructure/password-hasher';
import { UserRepository } from '../../repositories/user.repository';
import { User } from '../entities/user';

export type CredentialVerificationResult =
  { status: 'valid'; user: User } | { status: 'invalid' } | { status: 'locked'; user: User };

/**
 * C3: Password Authentication Service.
 * Validates user credentials via UserRepository and PasswordHasher abstractions.
 */
export class PasswordAuthenticationService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async verifyCredentials(
    identifier: string,
    password: string,
  ): Promise<CredentialVerificationResult> {
    const user = await this.userRepository.findByUsernameOrEmail(identifier);
    if (!user || !user.isActive) {
      return { status: 'invalid' };
    }

    if (user.isLocked) {
      return { status: 'locked', user };
    }

    const matches = await this.passwordHasher.verify(password, user.passwordHash);
    if (!matches) {
      return { status: 'invalid' };
    }

    return { status: 'valid', user };
  }
}
