/** Results of a sales territory from the leads inside it. */
interface TerritoryLead {
  country?: string | null;
  state?: string | null;
  city?: string | null;
  status?: string | null;
  estimatedValue?: unknown;
  createdAt?: Date | string | null;
  wonAt?: Date | string | null;
}

const num = (v: unknown): number => Number(v) || 0;
const same = (a?: string | null, b?: string | null) =>
  (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();

/** Same rule as automatic lead assignment: every place the territory names must match. */
export function inTerritory(
  t: { country?: string | null; state?: string | null; city?: string | null },
  lead: TerritoryLead,
): boolean {
  if (!t.country && !t.state && !t.city) return false;
  // Some leads carry the state in the city: "Cleveland, OH".
  const [city, cityState] = (lead.city ?? '').split(',');
  return (
    (!t.country || same(t.country, lead.country)) &&
    (!t.state || same(t.state, lead.state || cityState)) &&
    (!t.city || same(t.city, city))
  );
}

export function territoryPerformance(leads: TerritoryLead[], quota: number, now = new Date()) {
  const won = leads.filter((l) => l.status === 'won');
  const lost = leads.filter((l) => l.status === 'lost').length;
  const revenue = won.reduce((s, l) => s + num(l.estimatedValue), 0);
  const quarter = 91 * 24 * 60 * 60 * 1000;
  const wonBetween = (from: number, to: number) =>
    won.filter((l) => {
      const at = l.wonAt ? new Date(l.wonAt).getTime() : NaN;
      return at >= from && at < to;
    });
  const value = (rows: TerritoryLead[]) => rows.reduce((s, l) => s + num(l.estimatedValue), 0);
  const end = now.getTime();
  const current = wonBetween(end - quarter, end + 1);
  const previous = value(wonBetween(end - 2 * quarter, end - quarter));
  return {
    performance: {
      accounts: won.length,
      activeOpportunities: leads.length - won.length - lost,
      revenue,
      quota,
      quotaAttainment: quota ? Math.round((revenue / quota) * 1000) / 10 : 0,
      avgDealSize: won.length ? Math.round(revenue / won.length) : 0,
      winRate: won.length + lost ? Math.round((won.length / (won.length + lost)) * 100) : 0,
    },
    growth: {
      accountsChange: current.length,
      revenueChange: previous
        ? Math.round(((value(current) - previous) / previous) * 1000) / 10
        : null,
    },
    metrics: { totalLeads: leads.length, convertedLeads: won.length },
  };
}
