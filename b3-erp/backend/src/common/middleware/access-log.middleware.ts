import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { recordHttpRequest } from '../metrics/metrics';
import { CORRELATION_HEADER } from './correlation-id.middleware';

/**
 * One access-log line and the request metrics for every request, written
 * when the response finishes, so requests refused by a guard (401/403), not
 * found (404) or failing (5xx) are included. The query string is left out
 * because it can carry personal data.
 */
@Injectable()
export class AccessLogMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction) {
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
      const route = routeOf(req);
      const status = res.statusCode;
      recordHttpRequest(req.method, route, status, durationMs / 1000);
      const user = (req as Request & { user?: { id?: string; companyId?: string | null } }).user;
      const entry = {
        msg: 'request',
        method: req.method,
        path: req.originalUrl.split('?')[0],
        route,
        status,
        durationMs: Math.round(durationMs * 10) / 10,
        correlationId: req.headers[CORRELATION_HEADER],
        userId: user?.id,
        companyId: user?.companyId ?? undefined,
      };
      if (status >= 500) {
        this.logger.error(entry);
      } else if (status >= 400) {
        this.logger.warn(entry);
      } else {
        this.logger.log(entry);
      }
    });
    next();
  }
}

/** The matched route pattern (e.g. /api/v1/items/:id), so metrics stay low-cardinality. */
export function routeOf(req: Request): string {
  const pattern = (req as Request & { route?: { path?: string } }).route?.path;
  return pattern ? `${req.baseUrl ?? ''}${pattern}` : 'unmatched';
}
