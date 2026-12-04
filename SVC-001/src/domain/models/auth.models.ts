import { OtpConfig, OtpLifecyclePolicy } from '../../config/config-provider';

export type { OtpConfig, OtpLifecyclePolicy };

// --- API Specification Data Models ---

export interface HealthStatus {
  status: 'UP' | 'DOWN';
  details?: Record<string, string | number | boolean | null>;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginSuccessResponse {
  result: 'success';
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  refreshToken?: string;
}

export interface LoginMfaRequiredResponse {
  result: 'mfa_required';
  loginTransactionId: string;
  mfaChannel: 'email';
  otpDeliveryHint?: string;
}

export type LoginResponse = LoginSuccessResponse | LoginMfaRequiredResponse;

export interface MfaVerifyRequest {
  loginTransactionId: string;
  otpCode: string;
}

export interface MfaVerifySuccessResponse {
  result: 'success';
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  refreshToken?: string;
}

export type MfaVerifyResponse = MfaVerifySuccessResponse;

export interface MfaSettingsResponse {
  emailMfaEnabled: boolean;
  email?: string;
  emailVerified?: boolean;
}

export interface MfaSettingsUpdateRequest {
  emailMfaEnabled: boolean;
}

export interface TokenRefreshRequest {
  refreshToken: string;
}

export interface TokenRefreshResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  refreshToken?: string;
}

export type LogoutRequest = Record<string, never>;

export type OtpVerificationOutcome =
  'valid' | 'expired' | 'already_used' | 'invalidated' | 'incorrect';

export type ErrorCode =
  | 'validation_error'
  | 'invalid_credentials'
  | 'otp_incorrect'
  | 'otp_expired'
  | 'otp_already_used'
  | 'otp_invalidated'
  | 'unauthorized'
  | 'forbidden'
  | 'account_locked'
  | 'not_found'
  | 'conflict'
  | 'internal_server_error';

export interface ErrorResponse {
  error: ErrorCode | string;
  message: string;
  details?: Record<string, unknown>;
  traceId?: string;
  internalResult?: OtpVerificationOutcome;
}

// --- C4 Internal Data Structures ---

export interface MfaChallengeRequest {
  loginTransactionId: string;
  channel: 'email';
}

export interface MfaChallengeResponse {
  loginTransactionId: string;
  mfaChannel: 'email';
  expiresAt: string;
  otpDeliveryHint?: string;
}

export interface LoginCommand {
  username: string;
  password: string;
  correlationId?: string;
}

export interface VerifyMfaCommand {
  loginTransactionId: string;
  otpCode: string;
  correlationId?: string;
}

export type LoginResult =
  | {
      status: 'success';
      response: LoginSuccessResponse;
    }
  | {
      status: 'mfa_required';
      response: LoginMfaRequiredResponse;
    }
  | {
      status: 'invalid_credentials';
    }
  | {
      status: 'account_locked';
    };

export interface MfaChallengeResult {
  loginTransactionId: string;
  mfaChannel: 'email';
  expiresAt: Date;
  otpDeliveryHint?: string;
}

export interface OtpVerificationResult {
  outcome: OtpVerificationOutcome;
  otpId?: string;
}

export type MfaVerificationResult =
  | {
      status: 'success';
      response: MfaVerifySuccessResponse;
    }
  | {
      status: 'not_found';
    }
  | {
      status: 'failed';
      outcome: Exclude<OtpVerificationOutcome, 'valid'>;
    };

export interface GeneratedOtp {
  plaintextOtp: string;
  otpHash: string;
  expiresAt: Date;
}

export interface MfaEmailMessage {
  toAddress: string;
  subject: string;
  bodyText: string;
  locale: string;
  templateId: string;
  otpMasked: string;
  expiresAt: Date;
}

export interface OtpAttemptEvent {
  userId: string;
  loginTransactionId: string;
  outcome: OtpVerificationOutcome;
  timestamp: Date;
  /** Redacted or hashed identifier only — NEVER store raw OTP values. */
  otpFingerprint: string;
  correlationId?: string;
}

export interface AbuseSignal {
  userId: string;
  loginTransactionId: string;
  reason: string;
  failedAttemptCount: number;
  windowSeconds: number;
  detectedAt: Date;
}
