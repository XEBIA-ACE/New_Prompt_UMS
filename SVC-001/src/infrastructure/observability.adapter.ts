/**
 * C3: Logging & Observability Adapter.
 * Lightweight placeholder for OpenTelemetry tracing, metrics, and structured logging.
 *
 * SECURITY CONSTRAINT: Must never emit raw OTP values, password hashes, or secrets.
 * TODO: Wire OpenTelemetry SDK exporters via OTEL_EXPORTER_OTLP_ENDPOINT when specified.
 */
export class LoggingObservabilityAdapter {
  constructor(private readonly otlpEndpoint?: string) {}

  logAuthEvent(_eventName: string, _fields: Record<string, unknown>): void {
    // Placeholder: strip sensitive keys before emitting to structured logger.
  }

  recordMetric(_metricName: string, _value: number, _tags?: Record<string, string>): void {
    // Placeholder: emit metric to OpenTelemetry meter when configured.
  }

  startAndFinishTraceSpan(_spanName: string, _context?: Record<string, unknown>): void {
    // Placeholder: create and end OpenTelemetry span when configured.
  }

  isConfigured(): boolean {
    return Boolean(this.otlpEndpoint);
  }
}
