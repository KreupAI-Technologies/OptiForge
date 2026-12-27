/**
 * Results of a campaign from its metrics column. Different kinds of campaign
 * record them under different names (emailsSent / callsMade / registrations).
 */
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const recorded = (m: Record<string, unknown>, ...keys: string[]): number | null => {
  for (const k of keys) if (m[k] !== undefined && m[k] !== null) return num(m[k]);
  return null;
};
const first = (m: Record<string, unknown>, ...keys: string[]): number => recorded(m, ...keys) ?? 0;

export function campaignFigures(metrics: Record<string, unknown> | null | undefined) {
  const m = metrics ?? {};
  const sent = first(m, 'sent', 'emailsSent', 'callsMade', 'registrations');
  return {
    sent,
    delivered: recorded(m, 'delivered', 'reach', 'connects', 'attendees') ?? sent,
    opened: first(m, 'opened', 'opens'),
    clicked: first(m, 'clicked', 'clicks'),
    /** Opens or clicks are recorded, even if there were none. */
    tracked: recorded(m, 'opened', 'opens', 'clicked', 'clicks') !== null,
    leads: first(m, 'totalLeads', 'leadsGenerated'),
    converted: first(m, 'conversions', 'ordersWon', 'opportunities'),
    revenue: first(m, 'revenue'),
  };
}
