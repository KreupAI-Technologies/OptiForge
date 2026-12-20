/**
 * Pure rules for event-driven notification rules (it_notification_rules):
 * condition matching, message text and recipient parsing.
 */

export type RuleChannel = 'email' | 'sms' | 'in-app';

export function normaliseChannel(channel: string | null | undefined): RuleChannel {
  const c = String(channel ?? '').toLowerCase().replace(/[_\s]/g, '-');
  if (c === 'sms') return 'sms';
  if (c === 'in-app' || c === 'inapp' || c === 'app' || c === 'push') return 'in-app';
  return 'email';
}

/** Reads a dotted path ("order.totalAmount") from an event payload. */
export function readPath(payload: unknown, path: string): unknown {
  return String(path)
    .split('.')
    .reduce<unknown>((v, k) => (v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined), payload);
}

type Condition = { field: string; operator?: string; value?: unknown };

function test(actual: unknown, operator: string, expected: unknown): boolean {
  const num = (x: unknown) => (x === null || x === undefined || x === '' ? NaN : Number(x));
  switch (operator) {
    case 'neq':
    case '!=':
      return String(actual ?? '') !== String(expected ?? '');
    case 'gt':
    case '>':
      return num(actual) > num(expected);
    case 'gte':
    case '>=':
      return num(actual) >= num(expected);
    case 'lt':
    case '<':
      return num(actual) < num(expected);
    case 'lte':
    case '<=':
      return num(actual) <= num(expected);
    case 'contains':
      return String(actual ?? '').toLowerCase().includes(String(expected ?? '').toLowerCase());
    case 'exists':
      return actual !== undefined && actual !== null && actual !== '';
    default:
      return String(actual ?? '') === String(expected ?? '');
  }
}

/**
 * Conditions may be one { field, operator, value }, a list of them under
 * `all`, or a plain { field: value } equality map. No conditions = always.
 */
export function matchesConditions(conditions: unknown, payload: unknown): boolean {
  if (!conditions || typeof conditions !== 'object') return true;
  const c = conditions as Record<string, unknown>;
  const list: Condition[] = Array.isArray(c.all)
    ? (c.all as Condition[])
    : typeof c.field === 'string'
      ? [c as unknown as Condition]
      : Object.entries(c).map(([field, value]) => ({ field, operator: 'eq', value }));
  return list.every((x) => x && typeof x.field === 'string' && test(readPath(payload, x.field), x.operator ?? 'eq', x.value));
}

const SKIP = new Set(['eventId', 'timestamp', 'tenantId', 'companyId', 'userId']);

/** Short, readable lines from the event payload's scalar fields (max 8). */
export function payloadLines(payload: unknown): string[] {
  if (!payload || typeof payload !== 'object') return [];
  return Object.entries(payload as Record<string, unknown>)
    .filter(([k, v]) => !SKIP.has(k) && v !== null && v !== undefined && v !== '' && typeof v !== 'object')
    .slice(0, 8)
    .map(([k, v]) => `${k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (x) => x.toUpperCase())}: ${String(v).slice(0, 200)}`);
}

export function ruleMessage(rule: { name: string; description?: string | null }, eventType: string, payload: unknown, test = false) {
  const title = `${test ? '[Test] ' : ''}${rule.name}`;
  const lines = [rule.description?.trim(), `Event: ${eventType}`, ...payloadLines(payload)].filter(Boolean) as string[];
  return { title, text: lines.join('\n') };
}

export interface ParsedRecipients {
  emails: string[];
  phones: string[];
  /** user ids or usernames to resolve against it_users */
  users: string[];
}

/** Splits recipients into raw emails, phone numbers and user references. */
export function parseRecipients(recipients: unknown): ParsedRecipients {
  const out: ParsedRecipients = { emails: [], phones: [], users: [] };
  const list = Array.isArray(recipients) ? recipients : typeof recipients === 'string' ? recipients.split(/[,;\n]/) : [];
  for (const raw of list) {
    const r = String(raw ?? '').trim();
    if (!r) continue;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r)) out.emails.push(r.toLowerCase());
    else if (/^\+?[0-9][0-9\s-]{6,}$/.test(r)) out.phones.push(r.replace(/[\s-]/g, ''));
    else out.users.push(r);
  }
  out.emails = [...new Set(out.emails)];
  out.phones = [...new Set(out.phones)];
  out.users = [...new Set(out.users)];
  return out;
}
