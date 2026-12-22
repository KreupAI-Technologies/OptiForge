import type { CrmSegmentRule } from '@/services/crm.service';

const OPERATOR_TEXT: Record<string, string> = {
  greater_than: '>',
  less_than: '<',
  equals: '=',
  not_equals: '≠',
  contains: 'contains',
  starts_with: 'starts with',
  in_list: 'in',
};

const FIELD_TEXT: Record<string, string> = {
  industry: 'Industry',
  location: 'Location',
  region: 'Region',
  customer_status: 'Status',
  customer_group: 'Group',
  lifecycle_stage: 'Lifecycle stage',
  total_spent: 'Total spent',
  purchase_frequency: 'Orders (12 m)',
  active_duration: 'Customer for (days)',
  credit_limit: 'Credit limit',
};

/** "Industry = Hospitality" for a rule; free-text criteria pass through. */
export function criterionLabel(c: CrmSegmentRule | string): string {
  if (typeof c === 'string') return c;
  return `${FIELD_TEXT[c.field] ?? c.field} ${OPERATOR_TEXT[c.operator] ?? c.operator} ${c.value}`;
}

/** Compact number, or "—" when unknown. */
export function compact(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return new Intl.NumberFormat(undefined, { notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(n);
}

export function growthText(rate: number | null): string {
  if (rate === null) return '—';
  return `${rate > 0 ? '+' : ''}${rate.toFixed(1)}%`;
}
