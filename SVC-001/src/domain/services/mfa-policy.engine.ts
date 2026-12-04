import { ConfigProvider } from '../../config/config-provider';
import { UserRepository } from '../../repositories/user.repository';

/**
 * C3: MFA Policy Engine.
 * Determines whether MFA is required for a login based on user MfaSettings and configuration.
 */
export class MfaPolicyEngine {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly configProvider: ConfigProvider,
  ) {}

  async isMfaRequired(userId: string, _context?: Record<string, unknown>): Promise<boolean> {
    void this.configProvider;
    const user = await this.userRepository.findById(userId);
    if (!user) {
      return false;
    }
    return user.mfaSettings.emailMfaEnabled;
  }

  async getRequiredMfaChannel(
    userId: string,
    context?: Record<string, unknown>,
  ): Promise<'email' | null> {
    const required = await this.isMfaRequired(userId, context);
    return required ? 'email' : null;
  }
}
