import { ConfigProvider } from '../../config/config-provider';
import { CryptoRandomProvider } from '../../infrastructure/crypto-random.provider';
import { GeneratedOtp } from '../models/auth.models';

const NUMERIC_CHARSET = '0123456789';
const ALPHANUMERIC_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * C4: OtpGenerator
 * Generates cryptographically secure OTP values, calculates expiry from OtpConfig,
 * and returns both the transient plaintext (for email delivery only) and its hash.
 */
export class OtpGenerator {
  constructor(
    private readonly cryptoRandomProvider: CryptoRandomProvider,
    private readonly configProvider: ConfigProvider,
  ) {}

  generateOtp(now: Date = new Date()): GeneratedOtp {
    const config = this.configProvider.getOtpConfig();
    const charset = config.format === 'alphanumeric' ? ALPHANUMERIC_CHARSET : NUMERIC_CHARSET;
    const plaintextOtp = this.cryptoRandomProvider.generateSecureRandomCode(config.length, charset);
    const otpHash = this.cryptoRandomProvider.hashSecret(plaintextOtp);
    const expiresAt = new Date(now.getTime() + config.validityWindowSeconds * 1000);

    return {
      plaintextOtp,
      otpHash,
      expiresAt,
    };
  }
}
