import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { AppLogger, logFormat, logLevels } from '../../src/common/logging/app-logger';
import { RequestContext } from '../../src/common/logging/request-context';
import { recordHttpRequest } from '../../src/common/metrics/metrics';
import { MetricsController } from '../../src/common/metrics/metrics.controller';
import { AccessLogMiddleware } from '../../src/common/middleware/access-log.middleware';
import { pickCorrelationId } from '../../src/common/middleware/correlation-id.middleware';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { configuredRedis } from '../../src/modules/health/redis-ping';

describe('log settings', () => {
  it('defaults to JSON at info in production and text at warn in development', () => {
    expect(logFormat({ NODE_ENV: 'production' })).toBe('json');
    expect(logFormat({ NODE_ENV: 'development' })).toBe('text');
    expect(logLevels({ NODE_ENV: 'production' })).toEqual(['error', 'warn', 'log']);
    expect(logLevels({ NODE_ENV: 'development' })).toEqual(['error', 'warn']);
  });

  it('honours LOG_LEVEL, LOG_FORMAT and NEST_VERBOSE', () => {
    expect(logLevels({ LOG_LEVEL: 'debug' })).toEqual(['error', 'warn', 'log', 'debug']);
    expect(logLevels({ NEST_VERBOSE: '1' })).toHaveLength(5);
    expect(logFormat({ NODE_ENV: 'production', LOG_FORMAT: 'text' })).toBe('text');
  });
});

describe('JSON logger', () => {
  const lines: string[] = [];
  const logger = new AppLogger({ NODE_ENV: 'production' }, (l) => lines.push(l));
  beforeEach(() => (lines.length = 0));

  it('writes one JSON object per line with request and tenant ids', () => {
    RequestContext.run({ correlationId: 'abc-123' }, () =>
      TenantContext.run({ companyId: 'c1', userId: 'u1', isSystemAdmin: false }, () =>
        logger.log({ msg: 'request', status: 200 }, 'HTTP'),
      ),
    );
    const entry = JSON.parse(lines[0]);
    expect(entry).toMatchObject({
      level: 'info',
      context: 'HTTP',
      correlationId: 'abc-123',
      companyId: 'c1',
      userId: 'u1',
      msg: 'request',
      status: 200,
    });
    expect(typeof entry.ts).toBe('string');
  });

  it('keeps errors with their stack and escapes newlines', () => {
    logger.error(new Error('boom\nfake line'), undefined, 'Process');
    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0]);
    expect(entry).toMatchObject({ level: 'error', msg: 'boom\nfake line', error: 'Error' });
    expect(entry.stack).toContain('boom');
  });

  it('drops route-mapping chatter at the default level', () => {
    logger.log('Mapped {/api/v1/x, GET} route', 'RouterExplorer');
    expect(lines).toHaveLength(0);
  });

  it('does not log below the configured level', () => {
    logger.debug('details', 'X');
    expect(lines).toHaveLength(0);
  });
});

describe('correlation id', () => {
  it('reuses a safe upstream id and replaces an unsafe one', () => {
    expect(pickCorrelationId({ headers: { 'x-correlation-id': 'lb-42.a:b' } } as any)).toBe(
      'lb-42.a:b',
    );
    expect(pickCorrelationId({ headers: { 'x-request-id': 'req-7' } } as any)).toBe('req-7');
    const replaced = pickCorrelationId({
      headers: { 'x-correlation-id': 'x\n{"level":"error"}' },
    } as any);
    expect(replaced).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('metrics endpoint', () => {
  const saved = process.env.METRICS_TOKEN;
  afterAll(() => {
    if (saved === undefined) {
      delete process.env.METRICS_TOKEN;
    } else {
      process.env.METRICS_TOKEN = saved;
    }
  });
  const res = () => {
    const r: any = { headers: {} };
    r.setHeader = (k: string, v: string) => (r.headers[k] = v);
    r.send = (b: string) => (r.body = b);
    return r;
  };

  it('is off without METRICS_TOKEN', async () => {
    delete process.env.METRICS_TOKEN;
    await expect(new MetricsController().metrics('Bearer x', res())).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('needs the token, then serves Prometheus text with request metrics', async () => {
    process.env.METRICS_TOKEN = 'scrape-token-0123456789';
    await expect(new MetricsController().metrics('Bearer wrong', res())).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    recordHttpRequest('GET', '/api/v1/items/:id', 200, 0.02);
    const r = res();
    await new MetricsController().metrics('Bearer scrape-token-0123456789', r);
    expect(r.headers['Content-Type']).toContain('text/plain');
    expect(r.body).toContain(
      'http_requests_total{method="GET",route="/api/v1/items/:id",status="200"} 1',
    );
    expect(r.body).toContain('process_cpu_user_seconds_total');
  });
});

describe('readiness Redis target', () => {
  it('is skipped when no Redis is configured', () => {
    expect(configuredRedis({})).toBeNull();
  });
  it('prefers REDIS_URL, else the Bull host', () => {
    expect(configuredRedis({ REDIS_URL: 'rediss://h:6380' })?.url).toBe('rediss://h:6380');
    expect(
      configuredRedis({ BULL_REDIS_HOST: 'r', BULL_REDIS_PORT: '6390' })?.options,
    ).toMatchObject({
      host: 'r',
      port: 6390,
    });
  });
});

describe('access log', () => {
  it('logs guard refusals with the request ids and no query string', () => {
    const { EventEmitter } = require('events');
    const res: any = new EventEmitter();
    res.statusCode = 401;
    const req: any = {
      method: 'GET',
      originalUrl: '/api/v1/finance/journal-entries?email=a@b.c',
      baseUrl: '',
      headers: { 'x-correlation-id': 'cid-9' },
    };
    const mw = new AccessLogMiddleware();
    const warn = jest.spyOn((mw as any).logger, 'warn').mockImplementation(() => undefined);
    const next = jest.fn();
    mw.use(req, res, next);
    expect(next).toHaveBeenCalled();
    res.emit('finish');
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 401,
        path: '/api/v1/finance/journal-entries',
        route: 'unmatched',
        correlationId: 'cid-9',
      }),
    );
  });
});
