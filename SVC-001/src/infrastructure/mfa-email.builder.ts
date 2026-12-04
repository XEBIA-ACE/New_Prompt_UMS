import { MfaEmailMessage } from '../domain/models/auth.models';

/**
 * C4: MfaEmailBuilder
 * Constructs localized MFA email content including expiry and masked-code hints.
 * Never logs the raw OTP value.
 */
export class MfaEmailBuilder {
  buildEmail(params: {
    toAddress: string;
    plaintextOtp: string;
    expiresAt: Date;
    locale?: string;
    templateId?: string;
  }): MfaEmailMessage {
    const locale = params.locale ?? 'en';
    const templateId = params.templateId ?? 'mfa-email-otp';
    const otpMasked = this.maskOtp(params.plaintextOtp);

    // TODO: Load localized templates from template store when specified.
    return {
      toAddress: params.toAddress,
      subject: 'Your verification code',
      bodyText: `Use verification code ${params.plaintextOtp}. It expires at ${params.expiresAt.toISOString()}.`,
      locale,
      templateId,
      otpMasked,
      expiresAt: params.expiresAt,
    };
  }

  private maskOtp(otp: string): string {
    if (otp.length <= 2) {
      return '*'.repeat(otp.length);
    }
    return `${'*'.repeat(otp.length - 2)}${otp.slice(-2)}`;
  }
}
