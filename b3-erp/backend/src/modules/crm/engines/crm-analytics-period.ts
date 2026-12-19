/**
 * Period helpers for the CRM analytics screen: the week/month/quarter/year
 * selector maps to a number of days, and lead-flow figures (new leads, won,
 * lost, sources, team results) count only leads created in that window.
 */

export const PERIOD_DAYS: Record<string, number> = {
  week: 7,
  month: 30,
  quarter: 91,
  year: 365,
};

/** Days from a query value: a known period name or a positive number; 0 = all time. */
export function periodDays(value: unknown): number {
  if (typeof value === 'string' && PERIOD_DAYS[value]) return PERIOD_DAYS[value];
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), 3650) : 0;
}

/** Start of the window, or null for all time. */
export function periodStart(days: number, now: Date = new Date()): Date | null {
  return days > 0 ? new Date(now.getTime() - days * 24 * 60 * 60 * 1000) : null;
}

export function inPeriod(value: Date | string | null | undefined, since: Date | null): boolean {
  if (!since) return true;
  if (!value) return false;
  const d = new Date(value);
  return !Number.isNaN(d.getTime()) && d >= since;
}

export interface SourceBucket {
  source: string;
  count: number;
  won: number;
  share: number;
}

/** Leads per source with their share of the total (percent, one decimal). */
export function sourceBreakdown(
  leads: Array<{ leadSource?: string | null; status?: string | null }>,
  wonStatus: string,
): SourceBucket[] {
  const map = new Map<string, { count: number; won: number }>();
  for (const l of leads) {
    const key = (l.leadSource || '').trim() || 'Not recorded';
    const b = map.get(key) || { count: 0, won: 0 };
    b.count += 1;
    if (l.status === wonStatus) b.won += 1;
    map.set(key, b);
  }
  const total = leads.length;
  return Array.from(map.entries())
    .map(([source, b]) => ({
      source,
      count: b.count,
      won: b.won,
      share: total ? Math.round((b.count / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.count - a.count);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Owner keys that are user ids (to be looked up), as opposed to stored names. */
export function idsToResolve(keys: string[]): string[] {
  return [...new Set(keys.filter((k) => UUID_RE.test(k)))];
}
