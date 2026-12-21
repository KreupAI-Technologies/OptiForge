import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { RequestContext } from '../logging/request-context';

export const CORRELATION_HEADER = 'x-correlation-id';
const REQUEST_ID_HEADER = 'x-request-id';

// Accept an upstream id (load balancer, API gateway, frontend) only when it is
// short and plain, so it cannot inject fake lines or junk into the logs.
const SAFE_ID = /^[A-Za-z0-9._:-]{1,64}$/;

export function pickCorrelationId(req: Pick<Request, 'headers'>): string {
  for (const name of [CORRELATION_HEADER, REQUEST_ID_HEADER]) {
    const raw = req.headers[name];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value && SAFE_ID.test(value)) {
      return value;
    }
  }
  return uuidv4();
}

/**
 * Gives every request a correlation id (reusing a safe upstream one), echoes
 * it in the response, and makes it available to every log line written while
 * the request is handled.
 */
@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const correlationId = pickCorrelationId(req);
    req.headers[CORRELATION_HEADER] = correlationId;
    res.setHeader(CORRELATION_HEADER, correlationId);
    RequestContext.run({ correlationId }, next);
  }
}
