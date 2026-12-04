import { AbuseSignal, OtpAttemptEvent } from '../domain/models/auth.models';

/**
 * C4: AbuseEventPublisher / C3: Domain Event Publisher.
 * Lightweight adapter for publishing OTP attempt events, abuse signals, and
 * authentication/MFA lifecycle events to an external event bus.
 *
 * SECURITY CONSTRAINT: Full OTP values must never be published in events.
 * TODO: Wire to external Internal Event Bus (Kafka/RabbitMQ/PubSub) using EVENT_BUS_ENDPOINT.
 */
export class AbuseEventPublisher {
  private readonly publishedAttempts: OtpAttemptEvent[] = [];
  private readonly publishedSignals: AbuseSignal[] = [];
  private readonly domainEvents: Array<{ type: string; payload: Record<string, unknown> }> = [];

  constructor(private readonly eventBusEndpoint?: string) {}

  async publishOtpAttempt(event: OtpAttemptEvent): Promise<void> {
    this.publishedAttempts.push(event);
  }

  async publishAbuseSignal(signal: AbuseSignal): Promise<void> {
    this.publishedSignals.push(signal);
  }

  async publishUserLoggedIn(eventPayload: Record<string, unknown>): Promise<void> {
    this.domainEvents.push({ type: 'UserLoggedIn', payload: eventPayload });
  }

  async publishMfaChallenged(eventPayload: Record<string, unknown>): Promise<void> {
    this.domainEvents.push({ type: 'MfaChallenged', payload: eventPayload });
  }

  async publishMfaSucceeded(eventPayload: Record<string, unknown>): Promise<void> {
    this.domainEvents.push({ type: 'MfaSucceeded', payload: eventPayload });
  }

  async publishMfaFailed(eventPayload: Record<string, unknown>): Promise<void> {
    this.domainEvents.push({ type: 'MfaFailed', payload: eventPayload });
  }

  getPublishedAttempts(): readonly OtpAttemptEvent[] {
    return this.publishedAttempts;
  }

  getPublishedSignals(): readonly AbuseSignal[] {
    return this.publishedSignals;
  }

  getDomainEvents(): ReadonlyArray<{ type: string; payload: Record<string, unknown> }> {
    return this.domainEvents;
  }

  isConfigured(): boolean {
    return Boolean(this.eventBusEndpoint);
  }
}
