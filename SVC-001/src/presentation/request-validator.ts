import { Request } from 'express';
import {
  LoginRequest,
  MfaSettingsUpdateRequest,
  MfaVerifyRequest,
  TokenRefreshRequest,
} from '../domain/models/auth.models';

export interface ValidationFailure {
  ok: false;
  details: Record<string, string>;
}

export interface ValidationSuccess<T> {
  ok: true;
  data: T;
}

export type ValidationResult<T> = ValidationSuccess<T> | ValidationFailure;

const CORRELATION_ID_MAX_LENGTH = 128;

export function extractAndValidateCorrelationId(
  req: Request,
): ValidationResult<string | undefined> {
  const raw = req.header('X-Correlation-Id');
  if (raw === undefined) {
    return { ok: true, data: undefined };
  }
  if (raw.length > CORRELATION_ID_MAX_LENGTH) {
    return {
      ok: false,
      details: {
        'X-Correlation-Id': `Must not exceed ${CORRELATION_ID_MAX_LENGTH} characters.`,
      },
    };
  }
  return { ok: true, data: raw };
}

export function extractBearerToken(req: Request): string | null {
  const header = req.header('Authorization');
  if (!header) {
    return null;
  }
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match ? match[1] : null;
}

export function validateLoginRequest(body: unknown): ValidationResult<LoginRequest> {
  if (!isPlainObject(body)) {
    return { ok: false, details: { body: 'Request body must be a JSON object.' } };
  }

  const errors: Record<string, string> = {};
  const { username, password } = body;

  if (typeof username !== 'string' || username.length < 1 || username.length > 254) {
    errors.username = 'username must be a string between 1 and 254 characters.';
  }

  if (typeof password !== 'string' || password.length < 8 || password.length > 1024) {
    errors.password = 'password must be a string between 8 and 1024 characters.';
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, details: errors };
  }

  return {
    ok: true,
    data: {
      username: username as string,
      password: password as string,
    },
  };
}

export function validateMfaVerifyRequest(body: unknown): ValidationResult<MfaVerifyRequest> {
  if (!isPlainObject(body)) {
    return { ok: false, details: { body: 'Request body must be a JSON object.' } };
  }

  const errors: Record<string, string> = {};
  const { loginTransactionId, otpCode } = body;

  if (
    typeof loginTransactionId !== 'string' ||
    loginTransactionId.length < 1 ||
    loginTransactionId.length > 128
  ) {
    errors.loginTransactionId = 'loginTransactionId must be a string between 1 and 128 characters.';
  }

  if (typeof otpCode !== 'string' || otpCode.length < 4 || otpCode.length > 16) {
    errors.otpCode = 'otpCode must be a string between 4 and 16 characters.';
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, details: errors };
  }

  return {
    ok: true,
    data: {
      loginTransactionId: loginTransactionId as string,
      otpCode: otpCode as string,
    },
  };
}

export function validateMfaSettingsUpdateRequest(
  body: unknown,
): ValidationResult<MfaSettingsUpdateRequest> {
  if (!isPlainObject(body)) {
    return { ok: false, details: { body: 'Request body must be a JSON object.' } };
  }

  if (typeof body.emailMfaEnabled !== 'boolean') {
    return {
      ok: false,
      details: { emailMfaEnabled: 'emailMfaEnabled must be a boolean.' },
    };
  }

  return {
    ok: true,
    data: { emailMfaEnabled: body.emailMfaEnabled },
  };
}

export function validateTokenRefreshRequest(body: unknown): ValidationResult<TokenRefreshRequest> {
  if (!isPlainObject(body)) {
    return { ok: false, details: { body: 'Request body must be a JSON object.' } };
  }

  if (typeof body.refreshToken !== 'string' || body.refreshToken.length < 1) {
    return {
      ok: false,
      details: { refreshToken: 'refreshToken must be a non-empty string.' },
    };
  }

  return {
    ok: true,
    data: { refreshToken: body.refreshToken },
  };
}

export function validateLogoutRequest(body: unknown): ValidationResult<Record<string, never>> {
  if (body === undefined) {
    return { ok: true, data: {} };
  }
  if (!isPlainObject(body) || Object.keys(body).length > 0) {
    return {
      ok: false,
      details: { body: 'Logout request body must be an empty JSON object.' },
    };
  }
  return { ok: true, data: {} };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
