/**
 * Lead conversion report: how the leads created in a period moved through the
 * funnel, compared with the period before. Pure; the service loads the leads.
 */
export interface ConversionLead {
  status: string;
  leadSource?: string | null;
  estimatedValue?: number | string | null;
  createdAt: Date | string;
  wonAt?: Date | string | null;
}

export const FUNNEL_ORDER = [
  'new',
  'contacted',
  'qualified',
  'proposal',
  'negotiation',
  'won',
  'lost',
];
const DAY = 24 * 60 * 60 * 1000;

/** Keeps `wonAt` in step with the status: set when a lead becomes won, cleared when it leaves. */
export function stampWonAt(
  lead: { status: string; wonAt?: Date | null },
  previousStatus: string | null | undefined,
  now = new Date(),
): void {
  if (lead.status === 'won' && previousStatus !== 'won') lead.wonAt = now;
  else if (lead.status !== 'won' && previousStatus === 'won') lead.wonAt = null;
}

const pct = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;
const time = (v: Date | string | null | undefined) => (v ? new Date(v).getTime() : NaN);

function summarize(leads: ConversionLead[]) {
  const total = leads.length;
  const won = leads.filter((l) => l.status === 'won');
  const lost = leads.filter((l) => l.status === 'lost').length;
  const days = won
    .map((l) => (time(l.wonAt) - time(l.createdAt)) / DAY)
    .filter((d) => Number.isFinite(d) && d >= 0);
  return {
    totalLeads: total,
    wonLeads: won.length,
    lostLeads: lost,
    conversionRate: pct(won.length, total),
    winRate: pct(won.length, won.length + lost),
    avgDaysToWon: days.length
      ? Math.round((days.reduce((a, b) => a + b, 0) / days.length) * 10) / 10
      : null,
    wonValue: won.reduce((s, l) => s + (Number(l.estimatedValue) || 0), 0),
  };
}

export function conversionReport(leads: ConversionLead[], days: number, now = new Date()) {
  const span = Math.max(1, Math.min(3650, Math.floor(days) || 30)) * DAY;
  const end = now.getTime();
  const inRange = (from: number, to: number) =>
    leads.filter((l) => {
      const t = time(l.createdAt);
      return t >= from && t < to;
    });

  const current = inRange(end - span, end + 1);
  const previous = inRange(end - 2 * span, end - span);
  const cur = summarize(current);
  const prev = summarize(previous);

  const statusCounts = new Map<string, number>();
  for (const l of current) statusCounts.set(l.status, (statusCounts.get(l.status) ?? 0) + 1);
  const byStatus = Array.from(statusCounts.entries())
    .sort((a, b) => {
      const ia = FUNNEL_ORDER.indexOf(a[0]);
      const ib = FUNNEL_ORDER.indexOf(b[0]);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    })
    .map(([status, count]) => ({ status, count, percentage: pct(count, current.length) }));

  const sources = new Map<string, ConversionLead[]>();
  for (const l of current) {
    const key = l.leadSource || 'Unknown';
    sources.set(key, [...(sources.get(key) ?? []), l]);
  }
  const bySource = Array.from(sources.entries())
    .map(([source, list]) => {
      const s = summarize(list);
      return {
        source,
        totalLeads: s.totalLeads,
        wonLeads: s.wonLeads,
        conversionRate: s.conversionRate,
      };
    })
    .sort((a, b) => b.totalLeads - a.totalLeads);

  // Eight trailing weeks, by the week the lead was created.
  const weekly = Array.from({ length: 8 }, (_, i) => {
    const to = end + 1 - i * 7 * DAY;
    const from = to - 7 * DAY;
    const s = summarize(inRange(from, to));
    return {
      weekStart: new Date(from).toISOString().slice(0, 10),
      totalLeads: s.totalLeads,
      wonLeads: s.wonLeads,
      conversionRate: s.conversionRate,
    };
  });
  const weeksWithLeads = weekly.filter((w) => w.totalLeads > 0);

  return {
    days: span / DAY,
    from: new Date(end - span).toISOString(),
    to: now.toISOString(),
    ...cur,
    previous: prev,
    change: {
      conversionRate: Math.round((cur.conversionRate - prev.conversionRate) * 10) / 10,
      totalLeads: cur.totalLeads - prev.totalLeads,
      avgDaysToWon:
        cur.avgDaysToWon !== null && prev.avgDaysToWon !== null
          ? Math.round((cur.avgDaysToWon - prev.avgDaysToWon) * 10) / 10
          : null,
    },
    byStatus,
    bySource,
    weekly,
    weeklyAverageConversion: weeksWithLeads.length
      ? Math.round(
          (weeksWithLeads.reduce((s, w) => s + w.conversionRate, 0) / weeksWithLeads.length) * 10,
        ) / 10
      : 0,
  };
}
