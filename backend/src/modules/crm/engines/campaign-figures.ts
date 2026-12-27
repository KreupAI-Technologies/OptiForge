/**
 * Results of a campaign from its metrics column. Different kinds of campaign
 * record them under different names (emailsSent / callsMade / registrations).
 */
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const first = (m: Record<string, unknown>, ...keys: string[]): number => {
  for (const k of keys) if (m[k] !== undefined && m[k] !== null) return num(m[k]);
  return 0;
};

export function campaignFigures(metrics: Record<string, unknown> | null | undefined) {
  const m = metrics ?? {};
  const sent = first(m, 'sent', 'emailsSent', 'callsMade', 'registrations');
  return {
    sent,
    delivered: first(m, 'delivered', 'reach', 'connects', 'attendees') || sent,
    opened: first(m, 'opened', 'opens'),
    clicked: first(m, 'clicked', 'clicks'),
    leads: first(m, 'totalLeads', 'leadsGenerated'),
    converted: first(m, 'conversions', 'ordersWon', 'opportunities'),
    revenue: first(m, 'revenue'),
  };
}
