import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { EntityNotFoundError } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { captureError } from '../errors/error-capture';
import { routeOf } from '../middleware/access-log.middleware';
import { clientErrorOf } from './database-errors';

/** Correlation ids we echo back must be short and plain (no log forging). */
const SAFE_CORRELATION_ID = /^[A-Za-z0-9._:-]{1,64}$/;

/** Show internals (raw message, stack) only when explicitly in development. */
function exposeDetails(): boolean {
  return process.env.NODE_ENV === 'development' || process.env.EXPOSE_ERROR_DETAILS === 'true';
}

function correlationIdFrom(request: Request): string {
  const header = request.headers['x-correlation-id'];
  const value = Array.isArray(header) ? header[0] : header;
  return value && SAFE_CORRELATION_ID.test(value) ? value : uuidv4();
}

/**
 * Global HTTP Exception Filter
 * Standardizes error responses across the entire application.
 *
 * HttpExceptions keep their status and body (those messages are written for
 * clients). Anything else is logged in full with the correlation id, and the
 * client gets a generic message plus that id, so database errors, file paths
 * and stack traces never reach the browser outside development.
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('GlobalExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const correlationId = correlationIdFrom(request);
    const details = exposeDetails();
    const clientError = clientErrorOf(exception);

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: unknown = 'Internal server error';
    let errorResponse: Record<string, unknown> = {};

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const responseBody = exception.getResponse();

      if (typeof responseBody === 'object' && responseBody !== null) {
        errorResponse = responseBody as Record<string, unknown>;
        message = errorResponse.message || message;
      } else {
        message = responseBody;
      }
      if (status >= 500) {
        this.logger.error(
          `[${correlationId}] ${request.method} ${request.path} -> ${status}: ${String(message)}`,
          (exception as Error).stack,
        );
      }
    } else if (exception instanceof EntityNotFoundError) {
      status = HttpStatus.NOT_FOUND;
      message = 'Record not found';
    } else if (clientError) {
      status = clientError.status;
      message = clientError.message;
      this.logger.warn(
        `[${correlationId}] ${request.method} ${request.path}: ${(exception as Error).message}`,
      );
    } else if (exception instanceof Error) {
      this.logger.error(
        `[${correlationId}] Unhandled exception on ${request.method} ${request.path}: ${exception.message}`,
        exception.stack,
      );
    } else {
      this.logger.error(`[${correlationId}] Unknown exception: ${safeStringify(exception)}`);
    }

    const responseContent: Record<string, unknown> = {
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.url,
      method: request.method,
      message,
      correlationId,
      ...(details && exception instanceof Error
        ? { detail: exception.message, stack: exception.stack }
        : {}),
      // Include any additional fields from the original exception response
      ...errorResponse,
    };

    // Ensure we don't accidentally override essential fields
    responseContent.statusCode = status;
    responseContent.correlationId = correlationId;

    if (status >= 500) {
      const user = (request as Request & { user?: { id?: string; companyId?: string | null } })
        .user;
      captureError({
        source: 'http',
        error: exception,
        method: request.method,
        route: routeOf(request),
        path: request.path,
        status,
        correlationId,
        companyId: user?.companyId ?? null,
        userId: user?.id ?? null,
      });
    }

    response.setHeader('X-Correlation-Id', correlationId);
    response.status(status).json(responseContent);
  }
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
