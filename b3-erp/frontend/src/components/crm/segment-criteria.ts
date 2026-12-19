/**
 * Counts CRM customers that match a segment's criteria rules (all rules AND).
 * Only fields the CRM customer record holds can be measured; a rule on any
 * other field makes the estimate unknown rather than guessed.
 */
export interface SegmentRule {
  field: string;
  operator: string;
  value: string;
}

export interface SegmentCustomer {
  industry?: string | null;
  location?: string | null;
  region?: string | null;
  status?: string | null;
  accountStatus?: string | null;
  lifetimeValue?: number | string | null;
  totalOrders?: number | string | null;
  createdAt?: string | Date | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Field -> value read from a customer; undefined = the CRM does not record it. */
const READERS: Record<string, (c: SegmentCustomer, now: Date) => string | number | null> = {
  industry: (c) => c.industry ?? null,
  location: (c) => [c.location, c.region].filter(Boolean).join(', ') || null,
  customer_status: (c) => c.accountStatus ?? c.status ?? null,
  total_spent: (c) => (c.lifetimeValue == null ? null : Number(c.lifetimeValue)),
  purchase_frequency: (c) => (c.totalOrders == null ? null : Number(c.totalOrders)),
  active_duration: (c, now) => (c.createdAt ? Math.floor((now.getTime() - new Date(c.createdAt).getTime()) / DAY_MS) : null),
};

export const MEASURABLE_FIELDS = Object.keys(READERS);

export function ruleMatches(rule: SegmentRule, customer: SegmentCustomer, now: Date): boolean {
  const read = READERS[rule.field];
  if (!read) return false;
  const actual = read(customer, now);
  if (actual === null || actual === undefined) return false;
  const text = String(actual).toLowerCase();
  const want = rule.value.trim().toLowerCase();
  const num = Number(rule.value);
  switch (rule.operator) {
    case 'greater_than':
      return typeof actual === 'number' && Number.isFinite(num) && actual > num;
    case 'less_than':
      return typeof actual === 'number' && Number.isFinite(num) && actual < num;
    case 'equals':
      return typeof actual === 'number' ? Number.isFinite(num) && actual === num : text === want;
    case 'not_equals':
      return typeof actual === 'number' ? Number.isFinite(num) && actual !== num : text !== want;
    case 'contains':
      return text.includes(want);
    case 'starts_with':
      return text.startsWith(want);
    case 'in_list':
      return want.split(',').map((v) => v.trim()).filter(Boolean).includes(text);
    default:
      return false;
  }
}

export interface SegmentEstimate {
  /** null when a rule uses a field the CRM does not record. */
  count: number | null;
  unmeasurable: string[];
}

export function estimateSegment(rules: SegmentRule[], customers: SegmentCustomer[], now = new Date()): SegmentEstimate {
  const active = rules.filter((r) => r.value.trim() !== '');
  const unmeasurable = [...new Set(active.filter((r) => !READERS[r.field]).map((r) => r.field))];
  if (unmeasurable.length) return { count: null, unmeasurable };
  return { count: customers.filter((c) => active.every((r) => ruleMatches(r, c, now))).length, unmeasurable };
}
