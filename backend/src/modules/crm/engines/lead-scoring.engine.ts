import { readField, testCondition } from './rule-conditions';

/**
 * Rule-based lead scoring. Each active rule that holds for a lead adds its
 * points (negative points subtract); the score is clamped to 0..100. No
 * statistics are invented: factor percentages are points earned against the
 * points available in each category.
 */
export interface ScoringRuleLike {
  id?: string;
  name: string;
  category: string;
  field: string;
  operator: string;
  value?: string | null;
  points: number;
  isActive?: boolean;
}

/** Facts derived from a lead's activities, readable by rules as `activity.*`. */
export interface LeadActivityFacts {
  calls: number;
  emails: number;
  meetings: number;
  tasks: number;
  total: number;
  daysSinceLastActivity: number | null;
}

export const SCORING_CATEGORIES = [
  'demographic',
  'firmographic',
  'engagement',
  'behavior',
  'source',
] as const;

/** Used until a company saves its own rules; mirrors the original fixed scoring. */
export const DEFAULT_SCORING_RULES: ScoringRuleLike[] = [
  {
    name: '1000+ employees',
    category: 'firmographic',
    field: 'employeeCount',
    operator: 'equals',
    value: '1000+',
    points: 20,
  },
  {
    name: '500-999 employees',
    category: 'firmographic',
    field: 'employeeCount',
    operator: 'equals',
    value: '500-999',
    points: 15,
  },
  {
    name: '100-499 employees',
    category: 'firmographic',
    field: 'employeeCount',
    operator: 'equals',
    value: '100-499',
    points: 10,
  },
  {
    name: 'Revenue $100M+',
    category: 'firmographic',
    field: 'annualRevenue',
    operator: 'equals',
    value: '$100M+',
    points: 20,
  },
  {
    name: 'Revenue $10M-$100M',
    category: 'firmographic',
    field: 'annualRevenue',
    operator: 'in',
    value: '$50M-$100M,$10M-$50M',
    points: 10,
  },
  {
    name: 'Has email',
    category: 'demographic',
    field: 'email',
    operator: 'is_not_empty',
    value: null,
    points: 10,
  },
  {
    name: 'Has phone',
    category: 'demographic',
    field: 'phone',
    operator: 'is_not_empty',
    value: null,
    points: 10,
  },
  {
    name: 'Has website',
    category: 'demographic',
    field: 'website',
    operator: 'is_not_empty',
    value: null,
    points: 5,
  },
  {
    name: 'Rated hot',
    category: 'behavior',
    field: 'rating',
    operator: 'equals',
    value: 'hot',
    points: 20,
  },
  {
    name: 'Rated warm',
    category: 'behavior',
    field: 'rating',
    operator: 'equals',
    value: 'warm',
    points: 10,
  },
  {
    name: 'Interested in 2+ products',
    category: 'behavior',
    field: 'productInterest',
    operator: 'greater_or_equal',
    value: '2',
    points: 10,
  },
  {
    name: 'Referral source',
    category: 'source',
    field: 'leadSource',
    operator: 'equals',
    value: 'Referral',
    points: 15,
  },
  {
    name: 'Event source',
    category: 'source',
    field: 'leadSource',
    operator: 'equals',
    value: 'Events',
    points: 10,
  },
  {
    name: 'Logged a meeting',
    category: 'engagement',
    field: 'activity.meetings',
    operator: 'greater_or_equal',
    value: '1',
    points: 10,
  },
  {
    name: '3+ touches',
    category: 'engagement',
    field: 'activity.total',
    operator: 'greater_or_equal',
    value: '3',
    points: 5,
  },
];

export interface ScoreBreakdown {
  score: number;
  matched: Array<{ name: string; category: string; points: number }>;
  factors: Record<string, number>;
}

export function scoreLead(
  lead: Record<string, any>,
  activity: LeadActivityFacts,
  rules: ScoringRuleLike[],
): ScoreBreakdown {
  const record = { ...lead, activity };
  const active = rules.filter((r) => r.isActive !== false);
  const earned: Record<string, number> = {};
  const available: Record<string, number> = {};
  const matched: ScoreBreakdown['matched'] = [];
  let total = 0;
  for (const rule of active) {
    const points = Number(rule.points) || 0;
    if (points > 0) available[rule.category] = (available[rule.category] ?? 0) + points;
    if (testCondition(readField(record, rule.field), rule.operator, rule.value)) {
      total += points;
      earned[rule.category] = (earned[rule.category] ?? 0) + points;
      matched.push({ name: rule.name, category: rule.category, points });
    }
  }
  const factors: Record<string, number> = {};
  for (const c of new Set([...SCORING_CATEGORIES, ...Object.keys(available)])) {
    factors[c] = available[c]
      ? Math.max(0, Math.round(((earned[c] ?? 0) / available[c]) * 100))
      : 0;
  }
  return { score: Math.max(0, Math.min(100, Math.round(total))), matched, factors };
}

export const ratingFor = (score: number): 'hot' | 'warm' | 'cold' =>
  score >= 70 ? 'hot' : score >= 40 ? 'warm' : 'cold';

/** Next steps that follow from the lead's own data. */
export function recommendedActions(
  lead: Record<string, any>,
  activity: LeadActivityFacts,
  score: number,
): string[] {
  const actions: string[] = [];
  if (!lead.email) actions.push('Capture an email address');
  if (!lead.phone && !lead.mobile) actions.push('Capture a phone number');
  if (activity.total === 0) actions.push('Make first contact with a call');
  else if (activity.daysSinceLastActivity != null && activity.daysSinceLastActivity > 14)
    actions.push(`Follow up — no activity for ${activity.daysSinceLastActivity} days`);
  if (score >= 70 && activity.meetings === 0) actions.push('Schedule a discovery meeting');
  if (score >= 70 && ['new', 'contacted'].includes(String(lead.status)))
    actions.push('Qualify the lead');
  if (!lead.assignedTo) actions.push('Assign an owner');
  if (!lead.estimatedValue) actions.push('Estimate the deal value');
  return actions.slice(0, 4);
}

export function activityFacts(
  rows: Array<{
    type: string;
    createdAt?: Date | string | null;
    completedAt?: Date | string | null;
    scheduledAt?: Date | string | null;
  }>,
  now = new Date(),
): LeadActivityFacts {
  const count = (t: string) => rows.filter((r) => r.type === t).length;
  const times = rows
    .map((r) => new Date((r.completedAt ?? r.scheduledAt ?? r.createdAt) as any).getTime())
    .filter((t) => Number.isFinite(t) && t <= now.getTime());
  const last = times.length ? Math.max(...times) : null;
  return {
    calls: count('call'),
    emails: count('email'),
    meetings: count('meeting'),
    tasks: count('task'),
    total: rows.length,
    daysSinceLastActivity: last == null ? null : Math.floor((now.getTime() - last) / 86400000),
  };
}
