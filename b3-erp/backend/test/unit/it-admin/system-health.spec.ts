import {
  bucketMinutes,
  errorRatePct,
  formatUptime,
  isOnline,
  statusOf,
  toSeries,
  worstOf,
  THRESHOLDS,
} from '../../../src/modules/it-admin/services/system-health';
import { takeHttpWindow, recordHttpRequest } from '../../../src/common/metrics/metrics';
import { telemetryIntervalMs } from '../../../src/modules/it-admin/services/server-telemetry.service';

const row = (at: string, over: Partial<Record<string, number | null>> = {}) =>
  ({
    at,
    intervalSeconds: 60,
    cpuPct: 10,
    memPct: 50,
    diskPct: 40,
    eventLoopLagMs: 20,
    dbLatencyMs: 1,
    heapUsedMb: 200,
    requests: 0,
    errors5xx: 0,
    avgMs: null,
    p95Ms: null,
    ...over,
  }) as any;

describe('system health rules', () => {
  it('maps values to statuses and picks the worst', () => {
    expect(statusOf(50, THRESHOLDS.cpuPct)).toBe('healthy');
    expect(statusOf(85, THRESHOLDS.cpuPct)).toBe('warning');
    expect(statusOf(99, THRESHOLDS.cpuPct)).toBe('critical');
    expect(statusOf(null, THRESHOLDS.cpuPct)).toBe('unknown');
    expect(worstOf(['healthy', 'warning', 'unknown'])).toBe('warning');
    expect(worstOf(['healthy', 'unknown'])).toBe('unknown');
    expect(worstOf([])).toBe('unknown');
  });

  it('an instance that missed three reports is offline', () => {
    const now = Date.now();
    expect(isOnline(new Date(now - 60_000), 60_000, now)).toBe(true);
    expect(isOnline(new Date(now - 4 * 60_000), 60_000, now)).toBe(false);
  });

  it('buckets samples: resources averaged, requests summed per minute, latency weighted', () => {
    const rows = [
      row('2026-12-20T10:00:10Z', {
        cpuPct: 40,
        requests: 100,
        errors5xx: 1,
        avgMs: 10,
        p95Ms: 50,
      }),
      row('2026-12-20T10:00:20Z', {
        cpuPct: 60,
        requests: 300,
        errors5xx: 3,
        avgMs: 30,
        p95Ms: 90,
      }),
      row('2026-12-20T10:07:00Z', { cpuPct: 20 }),
    ];
    const s = toSeries(rows, 5);
    expect(s).toHaveLength(2);
    expect(s[0]).toMatchObject({
      at: '2026-12-20T10:00:00.000Z',
      cpuPct: 50,
      requestsPerMin: 80,
      errors5xx: 4,
      errorRatePct: 1,
      avgMs: 25,
      p95Ms: 90,
    });
    expect(s[1]).toMatchObject({ cpuPct: 20, requestsPerMin: 0, errorRatePct: null, avgMs: null });
  });

  it('keeps ranges to about 120 points', () => {
    expect(bucketMinutes(1)).toBe(1);
    expect(bucketMinutes(24)).toBe(15);
    expect(bucketMinutes(168)).toBe(120);
    expect(errorRatePct(0, 0)).toBeNull();
    expect(formatUptime(90_061)).toBe('1d 1h');
  });

  it('the HTTP window counts requests since the last take', () => {
    takeHttpWindow();
    recordHttpRequest('GET', '/x', 200, 0.01);
    recordHttpRequest('GET', '/x', 500, 0.03);
    const w = takeHttpWindow();
    expect(w).toMatchObject({ requests: 2, errors5xx: 1, avgMs: 20, p95Ms: 30 });
    expect(takeHttpWindow()).toMatchObject({ requests: 0, avgMs: null, p95Ms: null });
  });

  it('sampling is off in tests unless asked, with a 5 s floor', () => {
    expect(telemetryIntervalMs({ NODE_ENV: 'test' } as any)).toBe(0);
    expect(telemetryIntervalMs({} as any)).toBe(60_000);
    expect(telemetryIntervalMs({ SERVER_TELEMETRY_INTERVAL_MS: '1000' } as any)).toBe(5_000);
    expect(telemetryIntervalMs({ SERVER_TELEMETRY_INTERVAL_MS: '0' } as any)).toBe(0);
  });
});
