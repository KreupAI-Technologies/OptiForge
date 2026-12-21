import { collectDefaultMetrics, Counter, Histogram, Registry } from 'prom-client';

/**
 * Prometheus metrics: Node process metrics plus HTTP request count and
 * latency by method, route pattern and status. Scraped from GET
 * /api/v1/metrics (see MetricsController), which works with Prometheus,
 * Grafana Agent, Azure Monitor managed Prometheus and CloudWatch agent.
 */
export const metricsRegistry = new Registry();
collectDefaultMetrics({ register: metricsRegistry });

const requests = new Counter({
  name: 'http_requests_total',
  help: 'HTTP requests handled',
  labelNames: ['method', 'route', 'status'] as const,
  registers: [metricsRegistry],
});

const duration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status'] as const,
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [metricsRegistry],
});

export function recordHttpRequest(
  method: string,
  route: string,
  status: number,
  seconds: number,
): void {
  const labels = { method, route, status: String(status) };
  requests.inc(labels);
  duration.observe(labels, seconds);
  noteWindow(status, seconds);
}

/**
 * Request figures since the last take, for this process (the server
 * telemetry sampler stores one row per instance per interval).
 */
export interface HttpWindow {
  requests: number;
  errors5xx: number;
  avgMs: number | null;
  p95Ms: number | null;
}

const WINDOW_RESERVOIR = 2000;
let windowCount = 0;
let windowErrors = 0;
let windowTotalMs = 0;
let windowSamples: number[] = [];

function noteWindow(status: number, seconds: number): void {
  const ms = seconds * 1000;
  windowCount++;
  windowTotalMs += ms;
  if (status >= 500) windowErrors++;
  // Reservoir sampling keeps the p95 honest under load with bounded memory.
  if (windowSamples.length < WINDOW_RESERVOIR) windowSamples.push(ms);
  else {
    const i = Math.floor(Math.random() * windowCount);
    if (i < WINDOW_RESERVOIR) windowSamples[i] = ms;
  }
}

export function takeHttpWindow(): HttpWindow {
  const sorted = windowSamples.sort((a, b) => a - b);
  const result: HttpWindow = {
    requests: windowCount,
    errors5xx: windowErrors,
    avgMs: windowCount ? Math.round((windowTotalMs / windowCount) * 10) / 10 : null,
    p95Ms: sorted.length
      ? Math.round(sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)] * 10) /
        10
      : null,
  };
  windowCount = 0;
  windowErrors = 0;
  windowTotalMs = 0;
  windowSamples = [];
  return result;
}

/** Busiest and slowest routes this process has served since it started. */
export async function routeStats(
  limit = 15,
): Promise<
  Array<{ method: string; route: string; requests: number; errors5xx: number; avgMs: number }>
> {
  const metric = await duration.get();
  const byRoute = new Map<
    string,
    { method: string; route: string; requests: number; errors5xx: number; seconds: number }
  >();
  for (const v of metric.values) {
    const name = String(v.metricName ?? '');
    if (!name.endsWith('_count') && !name.endsWith('_sum')) continue;
    const method = String(v.labels.method ?? '');
    const route = String(v.labels.route ?? '');
    const key = `${method} ${route}`;
    const row = byRoute.get(key) ?? { method, route, requests: 0, errors5xx: 0, seconds: 0 };
    if (name.endsWith('_count')) {
      row.requests += v.value;
      if (Number(v.labels.status) >= 500) row.errors5xx += v.value;
    } else {
      row.seconds += v.value;
    }
    byRoute.set(key, row);
  }
  return [...byRoute.values()]
    .filter((r) => r.requests > 0)
    .map((r) => ({
      method: r.method,
      route: r.route,
      requests: r.requests,
      errors5xx: r.errors5xx,
      avgMs: Math.round((r.seconds / r.requests) * 10000) / 10,
    }))
    .sort((a, b) => b.requests * b.avgMs - a.requests * a.avgMs)
    .slice(0, limit);
}
