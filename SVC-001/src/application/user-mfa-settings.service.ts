import { MfaSettings } from '../domain/entities/user';
import { MfaSettingsResponse, MfaSettingsUpdateRequest } from '../domain/models/auth.models';
import { AuditLogger } from '../infrastructure/audit-logger';
import { AuthorizationAccessControl } from '../infrastructure/authorization.guard';
import { UserRepository } from '../repositories/user.repository';

export type MfaSettingsReadResult =
  | { status: 'ok'; settings: MfaSettingsResponse }
  | { status: 'forbidden' }
  | { status: 'not_found' };

export type MfaSettingsUpdateResult =
  | { status: 'ok'; settings: MfaSettingsResponse }
  | { status: 'forbidden' }
  | { status: 'not_found' }
  | { status: 'conflict'; message: string };

/**
 * C3: User MFA Settings Service / UserProfileService.
 * Reads and updates user MFA configuration with authorization and audit hooks.
 */
export class UserMfaSettingsService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly authzComponent: AuthorizationAccessControl,
    private readonly auditLogger: AuditLogger,
  ) {}

  async getUserMfaSettings(userId: string): Promise<MfaSettingsReadResult> {
    const allowed = await this.authzComponent.canReadMfaSettings(userId, userId);
    if (!allowed) {
      return { status: 'forbidden' };
    }

    const user = await this.userRepository.findById(userId);
    if (!user) {
      return { status: 'not_found' };
    }

    return {
      status: 'ok',
      settings: this.toResponse(user.mfaSettings),
    };
  }

  async updateUserMfaSettings(
    userId: string,
    update: MfaSettingsUpdateRequest,
  ): Promise<MfaSettingsUpdateResult> {
    const allowed = await this.authzComponent.canUpdateMfaSettings(userId, userId);
    if (!allowed) {
      return { status: 'forbidden' };
    }

    const user = await this.userRepository.findById(userId);
    if (!user) {
      return { status: 'not_found' };
    }

    if (update.emailMfaEnabled && (!user.mfaSettings.email || !user.mfaSettings.emailVerified)) {
      return {
        status: 'conflict',
        message: 'A verified email address is required to enable email MFA.',
      };
    }

    const previousSettings = new MfaSettings(
      user.mfaSettings.emailMfaEnabled,
      user.mfaSettings.email,
      user.mfaSettings.emailVerified,
    );

    const newSettings = new MfaSettings(
      update.emailMfaEnabled,
      user.mfaSettings.email,
      user.mfaSettings.emailVerified,
    );

    const updatedUser = await this.userRepository.updateMfaSettings(userId, newSettings);
    if (!updatedUser) {
      return { status: 'not_found' };
    }

    this.auditLogger.logMfaSettingsChange(userId, previousSettings, updatedUser.mfaSettings);

    return {
      status: 'ok',
      settings: this.toResponse(updatedUser.mfaSettings),
    };
  }

  private toResponse(settings: MfaSettings): MfaSettingsResponse {
    const response: MfaSettingsResponse = {
      emailMfaEnabled: settings.emailMfaEnabled,
    };
    if (settings.email !== undefined) {
      response.email = settings.email;
    }
    if (settings.emailVerified !== undefined) {
      response.emailVerified = settings.emailVerified;
    }
    return response;
  }
}

export { UserMfaSettingsService as UserProfileService };
