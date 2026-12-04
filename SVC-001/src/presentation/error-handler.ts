import { NextFunction, Request, Response } from 'express';
import { ErrorCode, ErrorResponse } from '../domain/models/auth.models';

export function buildErrorResponse(params: {
  error: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
  traceId?: string;
}): ErrorResponse {
  const body: ErrorResponse = {
    error: params.error,
    message: params.message,
  };

  if (params.details && Object.keys(params.details).length > 0) {
    body.details = params.details;
  }

  if (params.traceId) {
    body.traceId = params.traceId.slice(0, 128);
  }

  return body;
}

export function sendError(
  res: Response,
  statusCode: number,
  error: ErrorCode,
  message: string,
  options?: {
    details?: Record<string, unknown>;
    traceId?: string;
  },
): void {
  res.status(statusCode).json(
    buildErrorResponse({
      error,
      message,
      details: options?.details,
      traceId: options?.traceId,
    }),
  );
}

export function globalErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (res.headersSent) {
    return next(err);
  }

  const rawCorrelationId = req.header('X-Correlation-Id');
  const traceId = rawCorrelationId && rawCorrelationId.length <= 128 ? rawCorrelationId : undefined;

  if (err instanceof SyntaxError && 'body' in err) {
    sendError(res, 400, 'validation_error', 'Malformed JSON request body.', { traceId });
    return;
  }

  // SECURITY: Never expose stack traces, internal details, or OTP values to clients.
  sendError(res, 500, 'internal_server_error', 'An unexpected error occurred.', { traceId });
}
