/**
 * Salesperson performance from the leads they own and the activities they
 * logged. A lead / activity belongs to a member when its assignedTo is the
 * member's email or name (case-insensitive).
 */
export interface PerfLead {
  assignedTo?: string | null;
  status?: string | null;
  estimatedValue?: number | string | null;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
}

export interface PerfActivity {
  assignedTo?: string | null;
  type?: string | null;
}

export interface MemberPerformance {
  dealsWon: number;
  revenue: number;
  quota: number;
  quotaAttainment: number;
  activePipeline: number;
  pipelineValue: number;
  winRate: number;
  avgDealSize: number;
  salesCycle: number;
  leadConversion: number;
  activities: { calls: number; emails: number; meetings: number; tasks: number };
}

const key = (v: unknown) =>
  String(v ?? '')
    .trim()
    .toLowerCase();
const round1 = (n: number) => Math.round(n * 10) / 10;

export function memberKeys(member: { name?: string | null; email?: string | null }): Set<string> {
  return new Set([key(member.name), key(member.email)].filter(Boolean));
}

export function memberPerformance(
  member: { name?: string | null; email?: string | null; quota?: number | string | null },
  leads: PerfLead[],
  activities: PerfActivity[],
): MemberPerformance {
  const keys = memberKeys(member);
  const own = leads.filter((l) => keys.has(key(l.assignedTo)));
  const won = own.filter((l) => l.status === 'won');
  const lost = own.filter((l) => l.status === 'lost');
  const open = own.filter((l) => l.status !== 'won' && l.status !== 'lost');
  const value = (rows: PerfLead[]) => rows.reduce((s, l) => s + (Number(l.estimatedValue) || 0), 0);
  const revenue = value(won);
  const quota = Number(member.quota) || 0;
  const cycleDays = won
    .map(
      (l) =>
        (new Date(l.updatedAt as any).getTime() - new Date(l.createdAt as any).getTime()) /
        86400000,
    )
    .filter((d) => Number.isFinite(d) && d >= 0);
  const acts = activities.filter((a) => keys.has(key(a.assignedTo)));
  const count = (t: string) => acts.filter((a) => a.type === t).length;
  return {
    dealsWon: won.length,
    revenue,
    quota,
    quotaAttainment: quota ? round1((revenue / quota) * 100) : 0,
    activePipeline: open.length,
    pipelineValue: value(open),
    winRate: won.length + lost.length ? round1((won.length / (won.length + lost.length)) * 100) : 0,
    avgDealSize: won.length ? Math.round(revenue / won.length) : 0,
    salesCycle: cycleDays.length
      ? Math.round(cycleDays.reduce((a, b) => a + b, 0) / cycleDays.length)
      : 0,
    leadConversion: own.length ? round1((won.length / own.length) * 100) : 0,
    activities: {
      calls: count('call'),
      emails: count('email'),
      meetings: count('meeting'),
      tasks: count('task'),
    },
  };
}

export function teamSummary(members: Array<{ performance: MemberPerformance }>) {
  const sum = (f: (p: MemberPerformance) => number) =>
    members.reduce((s, m) => s + f(m.performance), 0);
  const totalRevenue = sum((p) => p.revenue);
  const totalQuota = sum((p) => p.quota);
  const withRate = members.filter((m) => m.performance.winRate > 0);
  return {
    members: members.length,
    totalRevenue,
    totalQuota,
    quotaAttainment: totalQuota ? round1((totalRevenue / totalQuota) * 100) : 0,
    activeDeals: sum((p) => p.activePipeline),
    wonDeals: sum((p) => p.dealsWon),
    avgWinRate: withRate.length
      ? round1(withRate.reduce((s, m) => s + m.performance.winRate, 0) / withRate.length)
      : 0,
  };
}
