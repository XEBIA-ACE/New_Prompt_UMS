export interface AppEnvConfig {
  serviceName: string;
  nodeEnv: string;
  host?: string;
  port?: number;
  database: {
    connectionString?: string;
    host?: string;
    port?: number;
    database?: string;
    user?: string;
    password?: string;
    sslMode?: string;
  };
  redis: {
    url?: string;
    host?: string;
    port?: number;
    password?: string;
    tls: boolean;
  };
  otp: {
    length: number;
    format: 'numeric' | 'alphanumeric';
    validitySeconds: number;
    clockSkewSeconds: number;
    invalidatePreviousOnRegenerate: boolean;
    allowReuseOnResend: boolean;
  };
  token: {
    expiresInSeconds: number;
    tokenType: string;
  };
  abuse: {
    maxFailedAttemptsWindow: number;
    windowSeconds: number;
  };
  external: {
    emailProviderEndpoint?: string;
    emailProviderApiKey?: string;
    emailFromAddress?: string;
    configServiceEndpoint?: string;
    otelExporterOtlpEndpoint?: string;
    eventBusEndpoint?: string;
  };
}

function parseOptionalInt(value: string | undefined, name: string): number | undefined {
  if (value === undefined || value.trim() === '') {
    return undefined;
  }
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid integer value for environment variable ${name}`);
  }
  return parsed;
}

function parsePositiveInt(value: string | undefined, fallback: number, name: string): number {
  const parsed = parseOptionalInt(value, name);
  if (parsed === undefined) {
    return fallback;
  }
  if (parsed <= 0) {
    throw new Error(`Environment variable ${name} must be a positive integer`);
  }
  return parsed;
}

function parseNonNegativeInt(value: string | undefined, fallback: number, name: string): number {
  const parsed = parseOptionalInt(value, name);
  if (parsed === undefined) {
    return fallback;
  }
  if (parsed < 0) {
    throw new Error(`Environment variable ${name} must be a non-negative integer`);
  }
  return parsed;
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  return value.trim().toLowerCase() === 'true';
}

function parseOptionalString(value: string | undefined): string | undefined {
  if (value === undefined || value.trim() === '') {
    return undefined;
  }
  return value.trim();
}

export function loadEnvConfig(env: NodeJS.ProcessEnv = process.env): AppEnvConfig {
  const rawFormat = parseOptionalString(env.OTP_FORMAT);
  const otpFormat: 'numeric' | 'alphanumeric' =
    rawFormat === 'alphanumeric' ? 'alphanumeric' : 'numeric';
  const otpLength = parsePositiveInt(env.OTP_LENGTH, 6, 'OTP_LENGTH');
  if (otpLength < 4 || otpLength > 16) {
    throw new Error('Environment variable OTP_LENGTH must be between 4 and 16');
  }

  return {
    serviceName: parseOptionalString(env.SERVICE_NAME) ?? 'SVC-001',
    nodeEnv: parseOptionalString(env.NODE_ENV) ?? 'development',
    host: parseOptionalString(env.HOST),
    port: parseOptionalInt(env.PORT, 'PORT'),
    database: {
      connectionString: parseOptionalString(env.DATABASE_URL),
      host: parseOptionalString(env.PGHOST),
      port: parseOptionalInt(env.PGPORT, 'PGPORT'),
      database: parseOptionalString(env.PGDATABASE),
      user: parseOptionalString(env.PGUSER),
      password: parseOptionalString(env.PGPASSWORD),
      sslMode: parseOptionalString(env.PGSSLMODE),
    },
    redis: {
      url: parseOptionalString(env.REDIS_URL),
      host: parseOptionalString(env.REDIS_HOST),
      port: parseOptionalInt(env.REDIS_PORT, 'REDIS_PORT'),
      password: parseOptionalString(env.REDIS_PASSWORD),
      tls: parseBoolean(env.REDIS_TLS, false),
    },
    otp: {
      length: otpLength,
      format: otpFormat,
      validitySeconds: parsePositiveInt(env.OTP_VALIDITY_SECONDS, 300, 'OTP_VALIDITY_SECONDS'),
      clockSkewSeconds: parseNonNegativeInt(
        env.OTP_CLOCK_SKEW_SECONDS,
        30,
        'OTP_CLOCK_SKEW_SECONDS',
      ),
      invalidatePreviousOnRegenerate: parseBoolean(env.OTP_INVALIDATE_PREVIOUS_ON_REGENERATE, true),
      allowReuseOnResend: parseBoolean(env.OTP_ALLOW_REUSE_ON_RESEND, false),
    },
    token: {
      expiresInSeconds: parsePositiveInt(
        env.TOKEN_EXPIRES_IN_SECONDS,
        3600,
        'TOKEN_EXPIRES_IN_SECONDS',
      ),
      tokenType: parseOptionalString(env.TOKEN_TYPE) ?? 'Bearer',
    },
    abuse: {
      maxFailedAttemptsWindow: parsePositiveInt(
        env.ABUSE_MAX_FAILED_ATTEMPTS_WINDOW,
        5,
        'ABUSE_MAX_FAILED_ATTEMPTS_WINDOW',
      ),
      windowSeconds: parsePositiveInt(env.ABUSE_WINDOW_SECONDS, 300, 'ABUSE_WINDOW_SECONDS'),
    },
    external: {
      emailProviderEndpoint: parseOptionalString(env.EMAIL_PROVIDER_ENDPOINT),
      emailProviderApiKey: parseOptionalString(env.EMAIL_PROVIDER_API_KEY),
      emailFromAddress: parseOptionalString(env.EMAIL_FROM_ADDRESS),
      configServiceEndpoint: parseOptionalString(env.CONFIG_SERVICE_ENDPOINT),
      otelExporterOtlpEndpoint: parseOptionalString(env.OTEL_EXPORTER_OTLP_ENDPOINT),
      eventBusEndpoint: parseOptionalString(env.EVENT_BUS_ENDPOINT),
    },
  };
}
