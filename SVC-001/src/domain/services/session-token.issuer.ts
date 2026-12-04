import crypto from 'crypto';
import { AppEnvConfig } from '../../config/env';

export interface IssuedTokens {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  refreshToken: string;
}

interface StoredTokenRecord {
  userId: string;
  expiresAt: number;
  revoked: boolean;
  linkedRefreshToken?: string;
}

/**
 * C3: Session & Token Issuer.
 *
 * TODO: The specification is silent on concrete token format (JWT signing keys,
 * claims, refresh token rotation, and distributed session persistence). This scaffold
 * issues opaque in-memory tokens that preserve exact response contracts.
 */
export class SessionTokenIssuer {
  private readonly accessTokens = new Map<string, StoredTokenRecord>();
  private readonly refreshTokens = new Map<string, StoredTokenRecord>();

  constructor(private readonly tokenConfig: AppEnvConfig['token']) {}

  issueTokens(userId: string): IssuedTokens {
    const accessToken = `atk_${crypto.randomBytes(24).toString('hex')}`;
    const refreshToken = `rtk_${crypto.randomBytes(24).toString('hex')}`;
    const now = Date.now();
    const expiresIn = this.tokenConfig.expiresInSeconds;

    this.accessTokens.set(accessToken, {
      userId,
      expiresAt: now + expiresIn * 1000,
      revoked: false,
      linkedRefreshToken: refreshToken,
    });

    this.refreshTokens.set(refreshToken, {
      userId,
      expiresAt: now + expiresIn * 24 * 1000,
      revoked: false,
    });

    return {
      accessToken,
      tokenType: this.tokenConfig.tokenType,
      expiresIn,
      refreshToken,
    };
  }

  verifyAccessToken(accessToken: string): { userId: string } | null {
    const record = this.accessTokens.get(accessToken);
    if (!record || record.revoked || Date.now() > record.expiresAt) {
      return null;
    }
    return { userId: record.userId };
  }

  refreshAccessToken(refreshToken: string): IssuedTokens | null {
    const record = this.refreshTokens.get(refreshToken);
    if (!record || record.revoked || Date.now() > record.expiresAt) {
      return null;
    }
    return this.issueTokens(record.userId);
  }

  revokeAccessToken(accessToken: string): boolean {
    const record = this.accessTokens.get(accessToken);
    if (!record || record.revoked || Date.now() > record.expiresAt) {
      return false;
    }
    record.revoked = true;
    if (record.linkedRefreshToken) {
      const refreshRecord = this.refreshTokens.get(record.linkedRefreshToken);
      if (refreshRecord) {
        refreshRecord.revoked = true;
      }
    }
    return true;
  }
}
