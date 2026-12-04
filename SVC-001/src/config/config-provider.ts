import { AppEnvConfig } from './env';

export interface OtpConfig {
  length: number;
  format: 'numeric' | 'alphanumeric';
  validityWindowSeconds: number;
  clockSkewToleranceSeconds: number;
}

export interface OtpLifecyclePolicy {
  invalidatePreviousOnRegenerate: boolean;
  allowReuseOnResend: boolean;
}

export interface AbuseDetectionConfig {
  maxFailedAttemptsWindow: number;
  windowSeconds: number;
}

export interface EmailProviderConfig {
  endpoint?: string;
  apiKeyConfigured: boolean;
  fromAddress?: string;
}

export interface IConfigProvider {
  getOtpConfig(): OtpConfig;
  getOtpLifecyclePolicy(): OtpLifecyclePolicy;
  getAbuseDetectionConfig(): AbuseDetectionConfig;
  getEmailProviderConfig(): EmailProviderConfig;
}

/**
 * C4: ConfigProvider / C3: Configuration Client.
 * Reads configuration exclusively from environment-loaded AppEnvConfig.
 * TODO: Integrate with external Configuration & Secrets Service when specified.
 */
export class ConfigProvider implements IConfigProvider {
  constructor(private readonly envConfig: AppEnvConfig) {}

  getOtpConfig(): OtpConfig {
    return {
      length: this.envConfig.otp.length,
      format: this.envConfig.otp.format,
      validityWindowSeconds: this.envConfig.otp.validitySeconds,
      clockSkewToleranceSeconds: this.envConfig.otp.clockSkewSeconds,
    };
  }

  getOtpLifecyclePolicy(): OtpLifecyclePolicy {
    return {
      invalidatePreviousOnRegenerate: this.envConfig.otp.invalidatePreviousOnRegenerate,
      allowReuseOnResend: this.envConfig.otp.allowReuseOnResend,
    };
  }

  getAbuseDetectionConfig(): AbuseDetectionConfig {
    return {
      maxFailedAttemptsWindow: this.envConfig.abuse.maxFailedAttemptsWindow,
      windowSeconds: this.envConfig.abuse.windowSeconds,
    };
  }

  getEmailProviderConfig(): EmailProviderConfig {
    return {
      endpoint: this.envConfig.external.emailProviderEndpoint,
      apiKeyConfigured: Boolean(this.envConfig.external.emailProviderApiKey),
      fromAddress: this.envConfig.external.emailFromAddress,
    };
  }
}
