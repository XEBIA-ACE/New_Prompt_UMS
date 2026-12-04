import { EmailProviderConfig } from '../config/config-provider';
import { MfaEmailMessage } from '../domain/models/auth.models';

/**
 * C4: EmailFacade / C3: Email Sender Facade.
 * Lightweight adapter for dispatching MFA OTP emails through an external email provider.
 *
 * SECURITY CONSTRAINT: Must never log full OTP values — only non-sensitive metadata.
 * TODO: Integrate concrete email provider HTTP/SMTP transport when specified.
 */
export class EmailFacade {
  private readonly sentMetadata: Array<{
    toAddress: string;
    templateId: string;
    locale: string;
    sentAt: string;
  }> = [];

  constructor(private readonly providerConfig: EmailProviderConfig) {}

  async sendMfaEmail(message: MfaEmailMessage): Promise<void> {
    // Placeholder adapter: records non-sensitive dispatch metadata only (never bodyText/raw OTP).
    this.sentMetadata.push({
      toAddress: message.toAddress,
      templateId: message.templateId,
      locale: message.locale,
      sentAt: new Date().toISOString(),
    });
  }

  async sendTransactionalEmail(
    toAddress: string,
    templateId: string,
    _variables: Record<string, string>,
  ): Promise<void> {
    this.sentMetadata.push({
      toAddress,
      templateId,
      locale: 'en',
      sentAt: new Date().toISOString(),
    });
  }

  isConfigured(): boolean {
    return Boolean(this.providerConfig.endpoint && this.providerConfig.apiKeyConfigured);
  }

  getSentMetadata(): ReadonlyArray<{
    toAddress: string;
    templateId: string;
    locale: string;
    sentAt: string;
  }> {
    return this.sentMetadata;
  }
}
