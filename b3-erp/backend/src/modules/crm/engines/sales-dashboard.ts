import { memberKeys } from './sales-performance';

/**
 * Sales analytics dashboard from CRM leads (the pipeline records) and the
 * sales team master. A lead counts as won in the period of its wonAt (else
 * its last update) and as lost in the period of its last update. A lead
 * belongs to a salesperson when its assignedTo is the member's name or email.
 */
export type SalesRange = 'week' | 'month' | 'quarter' | 'year';

export interface DashLead {
  assignedTo?: string | null;
  status?: string | null;
  estimatedValue?: number | string | null;
  productInterest?: string[] | null;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
  wonAt?: Date | string | null;
}

export interface DashMember {
  id?: string;
  name?: string | null;
  email?: string | null;
  quota?: number | string | null;
  status?: string | null;
}

export interface Metric {
  value: number;
  previous: number;
  /** % change against the previous period; null when the previous period had nothing. */
  change: number | null;
}

const DAY = 86400000;
const r1 = (n: number) => Math.round(n * 10) / 10;
const money = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const time = (v: unknown) => (v ? new Date(v as any).getTime() : NaN);
const key = (v: unknown) =>
  String(v ?? '')
    .trim()
    .toLowerCase();

/** [from, to) of the range containing `now`, and of the one before it. */
export function periodBounds(
  range: SalesRange,
  now: Date,
): { from: Date; to: Date; prevFrom: Date; label: string } {
  const y = now.getFullYear();
  const m = now.getMonth();
  if (range === 'week') {
    const start = new Date(y, m, now.getDate() - ((now.getDay() + 6) % 7)); // Monday
    return {
      from: start,
      to: new Date(start.getTime() + 7 * DAY),
      prevFrom: new Date(start.getTime() - 7 * DAY),
      label: 'This week',
    };
  }
  if (range === 'quarter') {
    const q = Math.floor(m / 3) * 3;
    return {
      from: new Date(y, q, 1),
      to: new Date(y, q + 3, 1),
      prevFrom: new Date(y, q - 3, 1),
      label: `Q${q / 3 + 1} ${y}`,
    };
  }
  if (range === 'year') {
    return {
      from: new Date(y, 0, 1),
      to: new Date(y + 1, 0, 1),
      prevFrom: new Date(y - 1, 0, 1),
      label: String(y),
    };
  }
  return {
    from: new Date(y, m, 1),
    to: new Date(y, m + 1, 1),
    prevFrom: new Date(y, m - 1, 1),
    label: new Date(y, m, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' }),
  };
}

const wonTime = (l: DashLead) => time(l.wonAt ?? l.updatedAt);
const within = (t: number, from: Date, to: Date) =>
  Number.isFinite(t) && t >= from.getTime() && t < to.getTime();

function stats(leads: DashLead[], from: Date, to: Date) {
  const won = leads.filter((l) => l.status === 'won' && within(wonTime(l), from, to));
  const lost = leads.filter((l) => l.status === 'lost' && within(time(l.updatedAt), from, to));
  const revenue = won.reduce((s, l) => s + money(l.estimatedValue), 0);
  const cycles = won
    .map((l) => (wonTime(l) - time(l.createdAt)) / DAY)
    .filter((d) => Number.isFinite(d) && d >= 0);
  return {
    won,
    revenue,
    deals: won.length,
    avgDealSize: won.length ? Math.round(revenue / won.length) : 0,
    winRate: won.length + lost.length ? r1((won.length / (won.length + lost.length)) * 100) : 0,
    salesCycle: cycles.length ? Math.round(cycles.reduce((a, b) => a + b, 0) / cycles.length) : 0,
    newLeads: leads.filter((l) => within(time(l.createdAt), from, to)).length,
  };
}

const metric = (value: number, previous: number): Metric => ({
  value,
  previous,
  change: previous ? r1(((value - previous) / Math.abs(previous)) * 100) : null,
});

/** Deal size bands (INR). */
export const DEAL_SIZE_BANDS: Array<{ label: string; min: number; max: number }> = [
  { label: 'Under ₹1L', min: 0, max: 100000 },
  { label: '₹1L - ₹5L', min: 100000, max: 500000 },
  { label: '₹5L - ₹10L', min: 500000, max: 1000000 },
  { label: '₹10L - ₹50L', min: 1000000, max: 5000000 },
  { label: '₹50L and above', min: 5000000, max: Infinity },
];

export function salesDashboard(
  leads: DashLead[],
  members: DashMember[],
  range: SalesRange,
  now = new Date(),
) {
  const p = periodBounds(range, now);
  const cur = stats(leads, p.from, p.to);
  const prev = stats(leads, p.prevFrom, p.from);
  const activeMembers = members.filter((m) => key(m.status || 'active') === 'active');
  const totalQuota = activeMembers.reduce((s, m) => s + money(m.quota), 0);

  // Last 12 months, oldest first.
  const monthly = Array.from({ length: 12 }, (_, i) => {
    const from = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    const to = new Date(from.getFullYear(), from.getMonth() + 1, 1);
    const s = stats(leads, from, to);
    return {
      month: from.toLocaleString('en-US', { month: 'short' }),
      year: from.getFullYear(),
      revenue: s.revenue,
      deals: s.deals,
      newLeads: s.newLeads,
    };
  });

  // Team: every active member, plus assignees on won deals who are not in the master.
  const claimed = new Set<string>();
  const team = activeMembers.map((m) => {
    const keys = memberKeys(m);
    keys.forEach((k) => claimed.add(k));
    const own = leads.filter((l) => keys.has(key(l.assignedTo)));
    const s = stats(own, p.from, p.to);
    const quota = money(m.quota);
    const open = own.filter((l) => l.status !== 'won' && l.status !== 'lost');
    return {
      id: m.id ?? m.name ?? '',
      name: m.name || m.email || 'Unnamed',
      inMaster: true,
      dealsWon: s.deals,
      revenue: s.revenue,
      quota,
      quotaAttainment: quota ? r1((s.revenue / quota) * 100) : null,
      avgDealSize: s.avgDealSize,
      winRate: s.winRate,
      openDeals: open.length,
      pipelineValue: open.reduce((t, l) => t + money(l.estimatedValue), 0),
    };
  });
  const others = new Map<string, DashLead[]>();
  for (const l of cur.won) {
    const k = key(l.assignedTo);
    if (claimed.has(k)) continue;
    const name = k ? String(l.assignedTo).trim() : 'Unassigned';
    others.set(name, [...(others.get(name) ?? []), l]);
  }
  for (const [name, won] of others) {
    const revenue = won.reduce((t, l) => t + money(l.estimatedValue), 0);
    team.push({
      id: `unlisted:${name}`,
      name,
      inMaster: false,
      dealsWon: won.length,
      revenue,
      quota: 0,
      quotaAttainment: null,
      avgDealSize: Math.round(revenue / won.length),
      winRate: 0,
      openDeals: 0,
      pipelineValue: 0,
    });
  }
  team.sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name));

  const dealSizes = DEAL_SIZE_BANDS.map((b) => {
    const count = cur.won.filter(
      (l) => money(l.estimatedValue) >= b.min && money(l.estimatedValue) < b.max,
    ).length;
    return { range: b.label, count, percentage: cur.deals ? r1((count / cur.deals) * 100) : 0 };
  });

  // A deal interested in several products splits its value evenly between them.
  const mix = new Map<string, { revenue: number; deals: number }>();
  for (const l of cur.won) {
    const products = (l.productInterest ?? []).map((x) => String(x).trim()).filter(Boolean);
    const list = products.length ? products : ['Not specified'];
    for (const prod of list) {
      const row = mix.get(prod) ?? { revenue: 0, deals: 0 };
      row.revenue += money(l.estimatedValue) / list.length;
      row.deals += 1;
      mix.set(prod, row);
    }
  }
  const productMix = [...mix.entries()]
    .map(([product, v]) => ({
      product,
      revenue: Math.round(v.revenue),
      deals: v.deals,
      avgDeal: Math.round(v.revenue / v.deals),
    }))
    .sort((a, b) => b.revenue - a.revenue || a.product.localeCompare(b.product));

  return {
    range,
    period: { label: p.label, from: p.from.toISOString(), to: p.to.toISOString() },
    metrics: {
      revenue: metric(cur.revenue, prev.revenue),
      deals: metric(cur.deals, prev.deals),
      avgDealSize: metric(cur.avgDealSize, prev.avgDealSize),
      winRate: metric(cur.winRate, prev.winRate),
      salesCycle: metric(cur.salesCycle, prev.salesCycle),
      newLeads: metric(cur.newLeads, prev.newLeads),
    },
    quota: {
      total: totalQuota,
      attainment: totalQuota ? r1((cur.revenue / totalQuota) * 100) : null,
    },
    monthly,
    team,
    dealSizes,
    productMix,
  };
}
