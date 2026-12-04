import { Request, Response, NextFunction } from 'express';
import { AuthApplicationService } from '../application/auth-application.service';
import { UserMfaSettingsService } from '../application/user-mfa-settings.service';
import { AppEnvConfig } from '../config/env';
import { DatabaseConnectionHelper } from '../db/postgres';
import { RedisConnectionHelper } from '../db/redis';
import {
  ErrorCode,
  HealthStatus,
  MfaChallengeResponse,
  OtpVerificationOutcome,
} from '../domain/models/auth.models';
import { SessionTokenIssuer } from '../domain/services/session-token.issuer';
import { sendError } from './error-handler';
import {
  extractAndValidateCorrelationId,
  extractBearerToken,
  validateLoginRequest,
  validateLogoutRequest,
  validateMfaSettingsUpdateRequest,
  validateMfaVerifyRequest,
  validateTokenRefreshRequest,
} from './request-validator';

/**
 * C4: AuthController / C3: Auth API Controllers.
 * Thin REST controller delegating auth, MFA, settings, token lifecycle, and health flows
 * to application services while preserving exact API contracts.
 */
export class AuthController {
  constructor(
    private readonly authApplicationService: AuthApplicationService,
    private readonly userMfaSettingsService: UserMfaSettingsService,
    private readonly sessionTokenIssuer: SessionTokenIssuer,
    private readonly dbHelper: DatabaseConnectionHelper,
    private readonly redisHelper: RedisConnectionHelper,
    private readonly envConfig: AppEnvConfig,
  ) {}

  health = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const correlation = extractAndValidateCorrelationId(req);
      if (!correlation.ok) {
        sendError(res, 400, 'validation_error', 'Invalid request header.', {
          details: correlation.details,
        });
        return;
      }

      const details: Record<string, string | number | boolean | null> = {
        service: this.envConfig.serviceName,
        database: 'not_configured',
        redis: 'not_configured',
      };

      let healthy = true;

      if (this.dbHelper.isConfigured()) {
        try {
          const ok = await this.dbHelper.checkConnection();
          details.database = ok ? 'up' : 'down';
          if (!ok) {
            healthy = false;
          }
        } catch {
          details.database = 'down';
          healthy = false;
        }
      }

      if (this.redisHelper.isConfigured()) {
        try {
          const ok = await this.redisHelper.checkConnection();
          details.redis = ok ? 'up' : 'down';
          if (!ok) {
            healthy = false;
          }
        } catch {
          details.redis = 'down';
          healthy = false;
        }
      }

      const payload: HealthStatus = {
        status: healthy ? 'UP' : 'DOWN',
        details,
      };

      res.status(healthy ? 200 : 503).json(payload);
    } catch (err) {
      next(err);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const correlation = extractAndValidateCorrelationId(req);
      if (!correlation.ok) {
        sendError(res, 400, 'validation_error', 'Invalid request header.', {
          details: correlation.details,
        });
        return;
      }

      const validation = validateLoginRequest(req.body);
      if (!validation.ok) {
        sendError(res, 400, 'validation_error', 'Invalid login request.', {
          details: validation.details,
          traceId: correlation.data,
        });
        return;
      }

      const result = await this.authApplicationService.authenticateAndMaybeChallenge({
        username: validation.data.username,
        password: validation.data.password,
        correlationId: correlation.data,
      });

      if (result.status === 'invalid_credentials') {
        sendError(res, 401, 'invalid_credentials', 'Invalid username or password.', {
          traceId: correlation.data,
        });
        return;
      }

      if (result.status === 'account_locked') {
        sendError(res, 423, 'account_locked', 'Account is locked.', {
          traceId: correlation.data,
        });
        return;
      }

      if (result.status === 'mfa_required') {
        res.status(202).json(result.response);
        return;
      }

      res.status(200).json(result.response);
    } catch (err) {
      next(err);
    }
  };

  /**
   * C4: AuthController.triggerMfa
   * Internal controller method for requesting/resending an email MFA challenge
   * without exposing an unrequested HTTP route.
   */
  async triggerMfa(loginTransactionId: string): Promise<MfaChallengeResponse | null> {
    const challenge = await this.authApplicationService.startEmailMfaChallenge(loginTransactionId);
    if (!challenge) {
      return null;
    }
    return {
      loginTransactionId: challenge.loginTransactionId,
      mfaChannel: challenge.mfaChannel,
      expiresAt: challenge.expiresAt.toISOString(),
      ...(challenge.otpDeliveryHint ? { otpDeliveryHint: challenge.otpDeliveryHint } : {}),
    };
  }

  verifyMfa = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const correlation = extractAndValidateCorrelationId(req);
      if (!correlation.ok) {
        sendError(res, 400, 'validation_error', 'Invalid request header.', {
          details: correlation.details,
        });
        return;
      }

      const validation = validateMfaVerifyRequest(req.body);
      if (!validation.ok) {
        sendError(res, 400, 'validation_error', 'Invalid MFA verification request.', {
          details: validation.details,
          traceId: correlation.data,
        });
        return;
      }

      const result = await this.authApplicationService.verifyEmailMfa({
        loginTransactionId: validation.data.loginTransactionId,
        otpCode: validation.data.otpCode,
        correlationId: correlation.data,
      });

      if (result.status === 'not_found') {
        sendError(res, 404, 'not_found', 'Login transaction not found or not eligible for MFA.', {
          traceId: correlation.data,
        });
        return;
      }

      if (result.status === 'failed') {
        // Keep user-facing message generic and do NOT expose internalResult to untrusted clients.
        const errorCode = this.mapOtpOutcomeToErrorCode(result.outcome);
        sendError(res, 401, errorCode, 'Verification failed. Please request a new code.', {
          traceId: correlation.data,
        });
        return;
      }

      res.status(200).json(result.response);
    } catch (err) {
      next(err);
    }
  };

  getMfaSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const correlation = extractAndValidateCorrelationId(req);
      if (!correlation.ok) {
        sendError(res, 400, 'validation_error', 'Invalid request header.', {
          details: correlation.details,
        });
        return;
      }

      const token = extractBearerToken(req);
      const principal = token ? this.sessionTokenIssuer.verifyAccessToken(token) : null;
      if (!principal) {
        sendError(res, 401, 'unauthorized', 'Authentication required.', {
          traceId: correlation.data,
        });
        return;
      }

      const result = await this.userMfaSettingsService.getUserMfaSettings(principal.userId);
      if (result.status === 'forbidden') {
        sendError(res, 403, 'forbidden', 'Access denied.', { traceId: correlation.data });
        return;
      }
      if (result.status === 'not_found') {
        sendError(res, 404, 'not_found', 'User not found.', { traceId: correlation.data });
        return;
      }

      res.status(200).json(result.settings);
    } catch (err) {
      next(err);
    }
  };

  updateMfaSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const correlation = extractAndValidateCorrelationId(req);
      if (!correlation.ok) {
        sendError(res, 400, 'validation_error', 'Invalid request header.', {
          details: correlation.details,
        });
        return;
      }

      const token = extractBearerToken(req);
      const principal = token ? this.sessionTokenIssuer.verifyAccessToken(token) : null;
      if (!principal) {
        sendError(res, 401, 'unauthorized', 'Authentication required.', {
          traceId: correlation.data,
        });
        return;
      }

      const validation = validateMfaSettingsUpdateRequest(req.body);
      if (!validation.ok) {
        sendError(res, 400, 'validation_error', 'Invalid MFA settings update request.', {
          details: validation.details,
          traceId: correlation.data,
        });
        return;
      }

      const result = await this.userMfaSettingsService.updateUserMfaSettings(
        principal.userId,
        validation.data,
      );

      if (result.status === 'forbidden') {
        sendError(res, 403, 'forbidden', 'Access denied.', { traceId: correlation.data });
        return;
      }
      if (result.status === 'not_found') {
        sendError(res, 404, 'not_found', 'User not found.', { traceId: correlation.data });
        return;
      }
      if (result.status === 'conflict') {
        sendError(res, 409, 'conflict', result.message, { traceId: correlation.data });
        return;
      }

      res.status(200).json(result.settings);
    } catch (err) {
      next(err);
    }
  };

  refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const correlation = extractAndValidateCorrelationId(req);
      if (!correlation.ok) {
        sendError(res, 400, 'validation_error', 'Invalid request header.', {
          details: correlation.details,
        });
        return;
      }

      const validation = validateTokenRefreshRequest(req.body);
      if (!validation.ok) {
        sendError(res, 400, 'validation_error', 'Invalid token refresh request.', {
          details: validation.details,
          traceId: correlation.data,
        });
        return;
      }

      const refreshed = this.authApplicationService.refreshToken(validation.data.refreshToken);
      if (!refreshed) {
        sendError(res, 401, 'unauthorized', 'Invalid or expired refresh token.', {
          traceId: correlation.data,
        });
        return;
      }

      res.status(200).json(refreshed);
    } catch (err) {
      next(err);
    }
  };

  logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const correlation = extractAndValidateCorrelationId(req);
      if (!correlation.ok) {
        sendError(res, 400, 'validation_error', 'Invalid request header.', {
          details: correlation.details,
        });
        return;
      }

      const token = extractBearerToken(req);
      if (!token) {
        sendError(res, 401, 'unauthorized', 'Authentication required.', {
          traceId: correlation.data,
        });
        return;
      }

      const validation = validateLogoutRequest(req.body);
      if (!validation.ok) {
        sendError(res, 400, 'validation_error', 'Invalid logout request.', {
          details: validation.details,
          traceId: correlation.data,
        });
        return;
      }

      const revoked = this.authApplicationService.logout(token);
      if (!revoked) {
        sendError(res, 401, 'unauthorized', 'Invalid or expired access token.', {
          traceId: correlation.data,
        });
        return;
      }

      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  private mapOtpOutcomeToErrorCode(outcome: Exclude<OtpVerificationOutcome, 'valid'>): ErrorCode {
    switch (outcome) {
      case 'expired':
        return 'otp_expired';
      case 'already_used':
        return 'otp_already_used';
      case 'invalidated':
        return 'otp_invalidated';
      case 'incorrect':
        return 'otp_incorrect';
    }
  }
}
