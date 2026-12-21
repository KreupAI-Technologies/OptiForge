/**
 * Pure rules for the system health and performance pages: thresholds,
 * statuses and how samples are bucketed into a time series.
 */
export type HealthStatus = 'healthy' | 'warning' | 'critical' | 'unknown';

export interface Threshold {
  warning: number;
  critical: number;
}

export const THRESHOLDS = {
  cpuPct: { warning: 80, critical: 95 },
  memPct: { warning: 85, critical: 95 },
  diskPct: { warning: 80, critical: 90 },
  eventLoopLagMs: { warning: 100, critical: 500 },
  dbLatencyMs: { warning: 100, critical: 1000 },
  redisLatencyMs: { warning: 50, critical: 500 },
  dbConnectionsPct: { warning: 80, critical: 95 },
  errorRatePct: { warning: 1, critical: 5 },
  p95Ms: { warning: 1000, critical: 3000 },
} satisfies Record<string, Threshold>;

/** Higher is worse. null/NaN = unknown. */
export function statusOf(value: number | null | undefined, t: Threshold): HealthStatus {
  if (value == null || Number.isNaN(value)) return 'unknown';
  if (value >= t.critical) return 'critical';
  if (value >= t.warning) return 'warning';
  return 'healthy';
}

const RANK: Record<HealthStatus, number> = { healthy: 0, unknown: 1, warning: 2, critical: 3 };

/** The worst status of several (unknown only counts when nothing is worse). */
export function worstOf(statuses: HealthStatus[]): HealthStatus {
  if (!statuses.length) return 'unknown';
  return statuses.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), 'healthy' as HealthStatus);
}

/** An instance that missed three reports is offline. */
export function isOnline(lastSeenAt: Date, intervalMs: number, now = Date.now()): boolean {
  return now - new Date(lastSeenAt).getTime() <= intervalMs * 3 + 5000;
}

export function errorRatePct(requests: number, errors: number): number | null {
  return requests > 0 ? Math.round((errors / requests) * 10000) / 100 : null;
}

export interface SampleRow {
  at: Date | string;
  intervalSeconds: number;
  cpuPct: number | null;
  memPct: number | null;
  diskPct: number | null;
  eventLoopLagMs: number | null;
  dbLatencyMs: number | null;
  heapUsedMb: number | null;
  requests: number;
  errors5xx: number;
  avgMs: number | null;
  p95Ms: number | null;
}

export interface SeriesPoint {
  at: string;
  cpuPct: number | null;
  memPct: number | null;
  diskPct: number | null;
  eventLoopLagMs: number | null;
  dbLatencyMs: number | null;
  heapUsedMb: number | null;
  /** Requests per minute across all instances. */
  requestsPerMin: number;
  errors5xx: number;
  errorRatePct: number | null;
  /** Request-weighted average latency. */
  avgMs: number | null;
  /** Worst instance p95 in the bucket. */
  p95Ms: number | null;
}

/** Bucket size so a range has at most ~120 points (1 min minimum). */
export function bucketMinutes(hours: number): number {
  const minutes = hours * 60;
  for (const b of [1, 5, 10, 15, 30, 60, 120, 180, 360]) if (minutes / b <= 120) return b;
  return 720;
}

function avg(values: Array<number | null>): number | null {
  const v = values.filter((x): x is number => x != null && !Number.isNaN(x));
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
}

function max(values: Array<number | null>): number | null {
  const v = values.filter((x): x is number => x != null && !Number.isNaN(x));
  return v.length ? Math.max(...v) : null;
}

/**
 * Samples of all instances into time buckets. Resource figures are averaged
 * over the bucket's samples (two instances at 40% read 40%, not 80%);
 * request counts are summed and turned into a per-minute rate.
 */
export function toSeries(rows: SampleRow[], bucketMin: number): SeriesPoint[] {
  const size = bucketMin * 60_000;
  const buckets = new Map<number, SampleRow[]>();
  for (const r of rows) {
    const t = new Date(r.at).getTime();
    const key = Math.floor(t / size) * size;
    const list = buckets.get(key) ?? [];
    list.push(r);
    buckets.set(key, list);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => a - b)
    .map(([key, list]) => {
      const requests = list.reduce((a, r) => a + (r.requests ?? 0), 0);
      const errors = list.reduce((a, r) => a + (r.errors5xx ?? 0), 0);
      const weighted = list.filter((r) => r.avgMs != null && r.requests > 0);
      const weightedAvg = weighted.length
        ? Math.round(
            (weighted.reduce((a, r) => a + r.avgMs! * r.requests, 0) /
              weighted.reduce((a, r) => a + r.requests, 0)) *
              10,
          ) / 10
        : null;
      return {
        at: new Date(key).toISOString(),
        cpuPct: avg(list.map((r) => r.cpuPct)),
        memPct: avg(list.map((r) => r.memPct)),
        diskPct: avg(list.map((r) => r.diskPct)),
        eventLoopLagMs: avg(list.map((r) => r.eventLoopLagMs)),
        dbLatencyMs: avg(list.map((r) => r.dbLatencyMs)),
        heapUsedMb: avg(list.map((r) => r.heapUsedMb)),
        requestsPerMin: Math.round((requests / bucketMin) * 10) / 10,
        errors5xx: errors,
        errorRatePct: errorRatePct(requests, errors),
        avgMs: weightedAvg,
        p95Ms: max(list.map((r) => r.p95Ms)),
      };
    });
}

export function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return `${m}m`;
}
