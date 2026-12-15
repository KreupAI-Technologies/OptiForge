import { timingSafeEqual } from 'crypto';
import {
  Controller,
  Get,
  Headers,
  NotFoundException,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Response } from 'express';
import { Public } from '../decorators/public.decorator';
import { metricsRegistry } from './metrics';

/**
 * GET /api/v1/metrics, for a Prometheus-compatible scraper.
 * Off unless METRICS_TOKEN is set; the scraper sends it as a bearer token.
 */
@ApiExcludeController()
@Public()
@SkipThrottle()
@Controller('metrics')
export class MetricsController {
  @Get()
  async metrics(@Headers('authorization') authorization: string | undefined, @Res() res: Response) {
    const token = (process.env.METRICS_TOKEN ?? '').trim();
    if (!token) {
      throw new NotFoundException();
    }
    const given = Buffer.from((authorization ?? '').replace(/^Bearer\s+/i, ''));
    const expected = Buffer.from(token);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      throw new UnauthorizedException();
    }
    res.setHeader('Content-Type', metricsRegistry.contentType);
    res.send(await metricsRegistry.metrics());
  }
}
