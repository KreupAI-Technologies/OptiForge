/** Results per lead source, with the leads of this month and of last month. */
interface SourceLead {
  leadSource?: string | null;
  status: string;
  estimatedValue?: unknown;
  leadScore?: unknown;
  createdAt: Date | string;
}

const num = (v: unknown): number => Number(v) || 0;

export function leadSourceReport(leads: SourceLead[], now = new Date()) {
  const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
  const sources = new Map<string, SourceLead[]>();
  for (const l of leads) {
    const name = l.leadSource?.trim() || 'Not recorded';
    sources.set(name, [...(sources.get(name) ?? []), l]);
  }
  return [...sources].map(([name, rows]) => {
    const created = (from: number, to: number) =>
      rows.filter((l) => {
        const at = new Date(l.createdAt).getTime();
        return at >= from && at < to;
      }).length;
    const current = created(thisMonth, Infinity);
    const previous = created(lastMonth, thisMonth);
    const won = rows.filter((l) => l.status === 'won').length;
    return {
      name,
      totalLeads: rows.length,
      qualifiedLeads: rows.filter((l) =>
        ['qualified', 'proposal', 'negotiation', 'won'].includes(l.status),
      ).length,
      wonLeads: won,
      conversionRate: Math.round((won / rows.length) * 1000) / 10,
      totalValue: rows.reduce((s, l) => s + num(l.estimatedValue), 0),
      avgScore: Math.round(rows.reduce((s, l) => s + num(l.leadScore), 0) / rows.length),
      thisMonth: current,
      lastMonth: previous,
      trend: current > previous ? 'up' : current < previous ? 'down' : 'stable',
    };
  });
}
