import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  HealthCheck,
  HealthCheckService,
  HealthIndicatorService,
  TypeOrmHealthIndicator,
} from '@nestjs/terminus';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { configuredRedis, pingRedis } from '../../common/jobs/redis-config';

/**
 * GET /health        readiness: database, and Redis when one is configured.
 *                    Load balancers and Render's healthCheckPath use this.
 * GET /health/ready  the same, under the name Kubernetes/App Service expect.
 * GET /health/live   liveness: the process answers. No dependencies, so a
 *                    database outage does not get the container restarted.
 */
@ApiTags('System')
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: TypeOrmHealthIndicator,
    private readonly indicators: HealthIndicatorService,
  ) {}

  @Get()
  @HealthCheck()
  @ApiOperation({ summary: 'Readiness: database and Redis' })
  check() {
    return this.ready();
  }

  @Get('ready')
  @HealthCheck()
  @ApiOperation({ summary: 'Readiness: database and Redis' })
  ready() {
    const redis = configuredRedis();
    return this.health.check([
      () => this.db.pingCheck('database', { timeout: 3000 }),
      ...(redis ? [() => this.redisCheck(redis)] : []),
    ]);
  }

  @Get('live')
  @ApiOperation({ summary: 'Liveness: the process is running' })
  live() {
    return { status: 'ok', uptimeSeconds: Math.round(process.uptime()) };
  }

  private async redisCheck(redis: NonNullable<ReturnType<typeof configuredRedis>>) {
    const indicator = this.indicators.check('redis');
    try {
      const latencyMs = await pingRedis(redis);
      return indicator.up({ latencyMs });
    } catch (err) {
      return indicator.down({ message: (err as Error).message });
    }
  }
}
