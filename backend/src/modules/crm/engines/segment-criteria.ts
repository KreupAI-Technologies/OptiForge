import { testCondition } from './rule-conditions';

/**
 * Customer segments: rules over a per-customer profile built from the CRM
 * customer record and its sales orders. All rules must match (AND).
 */
export interface SegmentRule {
  field: string;
  operator: string;
  value: string;
}

export const SEGMENT_OPERATORS = [
  'greater_than',
  'less_than',
  'equals',
  'not_equals',
  'contains',
  'starts_with',
  'in_list',
] as const;

/** Fields a rule can use, with how they are measured. */
export const SEGMENT_FIELDS: Record<string, { label: string; numeric: boolean }> = {
  industry: { label: 'Industry', numeric: false },
  location: { label: 'Location', numeric: false },
  region: { label: 'Region', numeric: false },
  customer_status: { label: 'Customer Status', numeric: false },
  customer_group: { label: 'Customer Group', numeric: false },
  lifecycle_stage: { label: 'Lifecycle Stage', numeric: false },
  total_spent: { label: 'Total Spent (sales orders)', numeric: true },
  purchase_frequency: { label: 'Orders in Last 12 Months', numeric: true },
  active_duration: { label: 'Customer For (days)', numeric: true },
  credit_limit: { label: 'Credit Limit', numeric: true },
};

export interface SegmentCustomerInput {
  id: string;
  customerName?: string | null;
  industry?: string | null;
  location?: string | null;
  region?: string | null;
  status?: string | null;
  accountStatus?: string | null;
  customerGroup?: string | null;
  customerLifecycleStage?: string | null;
  creditLimit?: number | string | null;
  createdAt?: Date | string | null;
}

export interface CustomerOrderTotals {
  totalSpent: number;
  ordersLast12Months: number;
  lastOrderDate: string | null;
}

export type SegmentProfile = Record<string, string | number | null>;

const DAY_MS = 86_400_000;
const num = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

export function customerProfile(
  c: SegmentCustomerInput,
  orders: CustomerOrderTotals | undefined,
  now: Date,
): SegmentProfile {
  return {
    industry: c.industry ?? null,
    location: c.location ?? null,
    region: c.region ?? null,
    customer_status: c.accountStatus ?? c.status ?? null,
    customer_group: c.customerGroup ?? null,
    lifecycle_stage: c.customerLifecycleStage ?? null,
    total_spent: orders?.totalSpent ?? 0,
    purchase_frequency: orders?.ordersLast12Months ?? 0,
    active_duration: c.createdAt
      ? Math.floor((now.getTime() - new Date(c.createdAt).getTime()) / DAY_MS)
      : null,
    credit_limit: c.creditLimit == null ? null : num(c.creditLimit),
  };
}

/** Saved criteria as rules; legacy free-text entries are returned as unreadable. */
export function readRules(criteria: unknown): { rules: SegmentRule[]; unreadable: string[] } {
  const rules: SegmentRule[] = [];
  const unreadable: string[] = [];
  for (const c of Array.isArray(criteria) ? criteria : []) {
    if (
      c &&
      typeof c === 'object' &&
      typeof (c as any).field === 'string' &&
      typeof (c as any).operator === 'string'
    ) {
      rules.push({
        field: (c as any).field,
        operator: (c as any).operator,
        value: String((c as any).value ?? ''),
      });
    } else if (typeof c === 'string' && c.trim()) {
      unreadable.push(c.trim());
    }
  }
  return { rules, unreadable };
}

export function ruleMatches(rule: SegmentRule, profile: SegmentProfile): boolean {
  const actual = profile[rule.field];
  if (actual === undefined) return false;
  if (rule.operator === 'starts_with') {
    return (
      actual !== null && String(actual).toLowerCase().startsWith(rule.value.trim().toLowerCase())
    );
  }
  if (
    SEGMENT_FIELDS[rule.field]?.numeric &&
    (rule.operator === 'equals' || rule.operator === 'not_equals')
  ) {
    const want = Number(rule.value);
    if (actual === null || !Number.isFinite(want)) return false;
    return rule.operator === 'equals' ? Number(actual) === want : Number(actual) !== want;
  }
  return testCondition(actual, rule.operator === 'in_list' ? 'in' : rule.operator, rule.value);
}

export interface SegmentStats {
  /** null when the criteria cannot be evaluated (unknown fields or free-text entries). */
  customerCount: number | null;
  totalRevenue: number | null;
  avgLifetimeValue: number | null;
  /** Members gained in the last 90 days, as % of members 90 days ago; null without a base. */
  growthRate: number | null;
  unmeasurable: string[];
  memberIds: string[];
}

export function evaluateSegment(
  criteria: unknown,
  customers: SegmentCustomerInput[],
  orders: Map<string, CustomerOrderTotals>,
  now: Date,
): SegmentStats {
  const { rules, unreadable } = readRules(criteria);
  const active = rules.filter((r) => r.value.trim() !== '');
  const unknown = [...new Set(active.filter((r) => !SEGMENT_FIELDS[r.field]).map((r) => r.field))];
  const unmeasurable = [...unknown, ...unreadable];
  if (unmeasurable.length) {
    return {
      customerCount: null,
      totalRevenue: null,
      avgLifetimeValue: null,
      growthRate: null,
      unmeasurable,
      memberIds: [],
    };
  }
  const members = customers.filter((c) => {
    const profile = customerProfile(c, orders.get(c.id), now);
    return active.every((r) => ruleMatches(r, profile));
  });
  const revenue = members.reduce((s, c) => s + (orders.get(c.id)?.totalSpent ?? 0), 0);
  const cutoff = now.getTime() - 90 * DAY_MS;
  const before = members.filter(
    (c) => c.createdAt && new Date(c.createdAt).getTime() < cutoff,
  ).length;
  const round1 = (n: number) => Math.round(n * 10) / 10;
  return {
    customerCount: members.length,
    totalRevenue: Math.round(revenue * 100) / 100,
    avgLifetimeValue: members.length ? Math.round((revenue / members.length) * 100) / 100 : 0,
    growthRate: before ? round1(((members.length - before) / before) * 100) : null,
    unmeasurable: [],
    memberIds: members.map((c) => c.id),
  };
}

/** Sales order totals per customer: live orders only (cancelled/rejected excluded). */
export function orderTotals(
  rows: Array<{
    customerId: string | null;
    totalAmount: unknown;
    orderDate: Date | string | null;
    status: string | null;
  }>,
  now: Date,
): Map<string, CustomerOrderTotals> {
  const dead = new Set(['cancelled', 'rejected']);
  const yearAgo = now.getTime() - 365 * DAY_MS;
  const out = new Map<string, CustomerOrderTotals>();
  for (const r of rows) {
    if (!r.customerId || dead.has(String(r.status ?? '').toLowerCase())) continue;
    const t = out.get(r.customerId) ?? {
      totalSpent: 0,
      ordersLast12Months: 0,
      lastOrderDate: null,
    };
    t.totalSpent += num(r.totalAmount);
    const d = r.orderDate ? new Date(r.orderDate) : null;
    if (d && !isNaN(d.getTime())) {
      if (d.getTime() >= yearAgo) t.ordersLast12Months += 1;
      if (!t.lastOrderDate || d.toISOString() > t.lastOrderDate) t.lastOrderDate = d.toISOString();
    }
    out.set(r.customerId, t);
  }
  return out;
}
