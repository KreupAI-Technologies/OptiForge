import type { NotificationEventType, NotificationRuleTestReport } from '@/services/it-admin.service';

/** Event-name prefixes each screen's rules belong to. */
export const RULE_SCOPES: Record<string, string[]> = {
  procurement: ['procurement.', 'purchase_', 'goods.', 'vendor.', 'contract.', 'inspection.', 'invoice.matched', 'invoice.matching'],
  finance: ['invoice.', 'payment.', 'gl.'],
};

export function inScope(eventType: string, scope?: keyof typeof RULE_SCOPES): boolean {
  if (!scope) return true;
  const e = (eventType || '').toLowerCase();
  return RULE_SCOPES[scope].some((p) => e.startsWith(p));
}

/** "purchase_order.created" -> "Purchase order created". */
export function eventLabel(value: string): string {
  const text = value.replace(/^workflow\./, '').replace(/[._-]+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Event types grouped for an <optgroup> list, scoped events first. */
export function groupEventTypes(types: NotificationEventType[], scope?: keyof typeof RULE_SCOPES) {
  const pick = scope ? types.filter((t) => inScope(t.value, scope)) : types;
  const groups = new Map<string, NotificationEventType[]>();
  for (const t of pick) {
    const g = t.group || 'other';
    groups.set(g, [...(groups.get(g) ?? []), t]);
  }
  return [...groups.entries()].map(([group, items]) => ({ group: eventLabel(group), items }));
}

/** Recipients typed one per line or comma separated. */
export function splitRecipients(text: string): string[] {
  return [...new Set(text.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean))];
}

export interface ConditionInput {
  field: string;
  operator: string;
  value: string;
}

export function conditionsFrom(c: ConditionInput): Record<string, unknown> | null {
  if (!c.field.trim()) return null;
  return { field: c.field.trim(), operator: c.operator || 'eq', value: c.value };
}

export function conditionInput(conditions: unknown): ConditionInput {
  const c = (conditions ?? {}) as Record<string, unknown>;
  return typeof c.field === 'string'
    ? { field: c.field, operator: String(c.operator ?? 'eq'), value: String(c.value ?? '') }
    : { field: '', operator: 'eq', value: '' };
}

/** One-line summary of a test send. */
export function testSummary(r: NotificationRuleTestReport): string {
  const ok = r.delivered.length ? `Sent by ${r.channel} to ${r.delivered.join(', ')}.` : `Nothing was sent by ${r.channel}.`;
  const bad = r.failed.map((f) => `${f.to}: ${f.reason}`).join('; ');
  return bad ? `${ok} Not reached: ${bad}` : ok;
}
