/**
 * Rules for workflow automation (Workflow > Automation, and the alert rules on
 * the finance, procurement and IT admin notification screens, which are the
 * same rules filtered by event). Pure; exported for tests.
 *
 * A rule runs when a workflow event of its type happens in its company
 * (trigger "event") or when someone presses Run (trigger "manual"). If its
 * conditions hold for the event, each action sends an in-app notification, an
 * email or an SMS to the holders of the chosen roles, to chosen users (id or
 * username) and to addresses typed on the rule.
 */
import { RAISED_EVENTS } from './raised-events';

export const AUTOMATION_TRIGGERS = ['event', 'manual'] as const;
export const AUTOMATION_ACTIONS = ['notify', 'email', 'sms'] as const;
export const CONDITION_OPERATORS = [
  'equals',
  'not_equals',
  'greater_than',
  'at_least',
  'less_than',
  'at_most',
  'contains',
  'is_set',
] as const;

export type AutomationActionType = (typeof AUTOMATION_ACTIONS)[number];
export type ConditionOperator = (typeof CONDITION_OPERATORS)[number];

export interface AutomationCondition {
  field: string;
  operator: ConditionOperator;
  value: string;
}

export interface AutomationAction {
  type: AutomationActionType;
  /** RBAC role codes: every active holder in the company. */
  roles?: string[];
  /** User ids or usernames in the company. */
  users?: string[];
  /** Email addresses or phone numbers typed on the rule. */
  to?: string[];
  /** Notification title, email subject or SMS first line; {{field}} is filled from the event. */
  title: string;
  message: string;
  /** Append the event's own fields (order number, amount...) under the message. */
  includeDetails?: boolean;
}

export interface AutomationEventOption {
  type: string;
  label: string;
  area: string;
}

function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** "purchase_order.sent" -> area "Purchase order", label "Purchase order sent". */
export function eventOption(type: string): AutomationEventOption {
  const parts = String(type)
    .replace(/^workflow\./, '')
    .split('.');
  const area = cap(parts[0].replace(/[_-]/g, ' '));
  const rest = parts.slice(1).join(' ').replace(/[_-]/g, ' ');
  return { type: String(type), area, label: `${area} ${rest}`.trim() };
}

/**
 * Events a rule can listen to: the ones business code raises today (a rule
 * on an event nobody emits would never fire).
 */
export const AUTOMATION_EVENTS: AutomationEventOption[] = [
  ...new Set(RAISED_EVENTS.map((e) => String(e.value))),
]
  .map(eventOption)
  .sort((a, b) => a.area.localeCompare(b.area) || a.label.localeCompare(b.label));

const EVENT_TYPES = new Set(AUTOMATION_EVENTS.map((e) => e.type));

/** Value at a dot path such as "order.totalAmount"; undefined when absent. */
export function valueAt(payload: unknown, path: string): unknown {
  return path
    .split('.')
    .filter(Boolean)
    .reduce<unknown>(
      (v, k) =>
        v != null && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined,
      payload,
    );
}

function asNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
}

export function conditionHolds(c: AutomationCondition, payload: unknown): boolean {
  const actual = valueAt(payload, c.field);
  const text = actual == null ? '' : String(actual);
  const want = String(c.value ?? '');
  switch (c.operator) {
    case 'equals':
      return text.toLowerCase() === want.toLowerCase();
    case 'not_equals':
      return text.toLowerCase() !== want.toLowerCase();
    case 'contains':
      return text.toLowerCase().includes(want.toLowerCase());
    case 'is_set':
      return text !== '';
    case 'greater_than':
    case 'at_least':
    case 'less_than':
    case 'at_most': {
      const a = asNumber(actual);
      const b = asNumber(c.value);
      if (a == null || b == null) return false;
      if (c.operator === 'greater_than') return a > b;
      if (c.operator === 'at_least') return a >= b;
      if (c.operator === 'less_than') return a < b;
      return a <= b;
    }
    default:
      return false;
  }
}

/** All conditions must hold; no conditions always holds. */
export function conditionsHold(conditions: unknown, payload: unknown): boolean {
  const list = Array.isArray(conditions) ? (conditions as AutomationCondition[]) : [];
  return list.every((c) => conditionHolds(c, payload));
}

/** Replaces {{path}} with the event's value (empty when absent). */
export function render(template: string, payload: unknown): string {
  return String(template ?? '').replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_m, path: string) => {
    const v = valueAt(payload, path);
    if (v == null) return '';
    return typeof v === 'object' ? JSON.stringify(v) : String(v);
  });
}

const SKIP = new Set(['eventId', 'timestamp', 'tenantId', 'companyId', 'userId']);

/** Short, readable lines from the event payload's scalar fields (max 8). */
export function payloadLines(payload: unknown): string[] {
  if (!payload || typeof payload !== 'object') return [];
  return Object.entries(payload as Record<string, unknown>)
    .filter(
      ([k, v]) =>
        !SKIP.has(k) && v !== null && v !== undefined && v !== '' && typeof v !== 'object',
    )
    .slice(0, 8)
    .map(
      ([k, v]) =>
        `${k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (x) => x.toUpperCase())}: ${String(v).slice(0, 200)}`,
    );
}

/** Title and body an action sends for this event. */
export function actionText(
  action: AutomationAction,
  payload: unknown,
): { title: string; text: string } {
  const lines = [
    render(action.message, payload).trim(),
    ...(action.includeDetails ? payloadLines(payload) : []),
  ].filter(Boolean);
  return { title: render(action.title, payload).trim(), text: lines.join('\n') };
}

/** Typed addresses split into emails and phone numbers; anything else is unusable. */
export function splitAddresses(to: unknown): {
  emails: string[];
  phones: string[];
  invalid: string[];
} {
  const out = { emails: [] as string[], phones: [] as string[], invalid: [] as string[] };
  for (const raw of Array.isArray(to) ? to : []) {
    const r = String(raw ?? '').trim();
    if (!r) continue;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r)) out.emails.push(r.toLowerCase());
    else if (/^\+?[0-9][0-9\s-]{6,}$/.test(r)) out.phones.push(r.replace(/[\s-]/g, ''));
    else out.invalid.push(r);
  }
  out.emails = [...new Set(out.emails)];
  out.phones = [...new Set(out.phones)];
  return out;
}

export interface RuleShape {
  name?: unknown;
  trigger?: unknown;
  triggerDetails?: unknown;
  conditions?: unknown;
  actions?: unknown;
}

/** Problems that stop a rule from running, in words for the form. */
export function ruleProblems(rule: RuleShape): string[] {
  const out: string[] = [];
  if (!String(rule.name ?? '').trim()) out.push('Give the rule a name');
  const trigger = String(rule.trigger ?? '');
  if (!(AUTOMATION_TRIGGERS as readonly string[]).includes(trigger)) {
    out.push('Choose when the rule runs: on an event or manually');
  } else if (trigger === 'event' && !EVENT_TYPES.has(String(rule.triggerDetails ?? ''))) {
    out.push('Choose the event that starts the rule');
  }
  const conditions = rule.conditions == null ? [] : rule.conditions;
  if (!Array.isArray(conditions)) out.push('Conditions must be a list');
  else
    conditions.forEach((c: any, i) => {
      if (!c || !String(c.field ?? '').trim()) out.push(`Condition ${i + 1}: name the field`);
      else if (!(CONDITION_OPERATORS as readonly string[]).includes(c.operator))
        out.push(`Condition ${i + 1}: unknown comparison`);
    });
  const actions = rule.actions;
  if (!Array.isArray(actions) || actions.length === 0) out.push('Add at least one action');
  else
    actions.forEach((a: any, i) => {
      if (!a || !(AUTOMATION_ACTIONS as readonly string[]).includes(a.type))
        out.push(`Action ${i + 1}: choose notification, email or SMS`);
      const who = [a?.roles, a?.users, a?.to]
        .flatMap((x) => (Array.isArray(x) ? x : []))
        .filter((x) => String(x ?? '').trim());
      if (!who.length) out.push(`Action ${i + 1}: choose who receives it`);
      const bad = splitAddresses(a?.to).invalid;
      if (bad.length) out.push(`Action ${i + 1}: not an email or phone number: ${bad.join(', ')}`);
      if (
        a?.type === 'notify' &&
        splitAddresses(a?.to).emails.length + splitAddresses(a?.to).phones.length > 0
      ) {
        out.push(`Action ${i + 1}: in-app notifications go to users and roles, not addresses`);
      }
      if (!String(a?.title ?? '').trim()) out.push(`Action ${i + 1}: add a title or subject`);
      if (!String(a?.message ?? '').trim() && !a?.includeDetails)
        out.push(`Action ${i + 1}: add a message`);
    });
  return out;
}

export interface RunTally {
  total: number;
  completed: number;
  avgMs: number | null;
}

/** Success rate (0-100, two decimals) and average duration text from a rule's runs. */
export function ruleStats(t: RunTally): { successRate: number; avgExecutionTime: string | null } {
  return {
    successRate: t.total ? Math.round((t.completed / t.total) * 10000) / 100 : 0,
    avgExecutionTime:
      t.avgMs == null
        ? null
        : t.avgMs < 1000
          ? `${Math.round(t.avgMs)} ms`
          : `${(t.avgMs / 1000).toFixed(1)} s`,
  };
}

const OPERATOR_FROM_LEGACY: Record<string, ConditionOperator> = {
  eq: 'equals',
  '=': 'equals',
  neq: 'not_equals',
  '!=': 'not_equals',
  gt: 'greater_than',
  '>': 'greater_than',
  gte: 'at_least',
  '>=': 'at_least',
  lt: 'less_than',
  '<': 'less_than',
  lte: 'at_most',
  '<=': 'at_most',
  contains: 'contains',
  exists: 'is_set',
};

/**
 * Conditions as the old notification rules stored them (one {field,operator,
 * value}, {all:[...]}, or a {field: value} map) in the automation form.
 */
export function conditionsFromLegacy(conditions: unknown): AutomationCondition[] {
  if (!conditions || typeof conditions !== 'object') return [];
  const c = conditions as Record<string, unknown>;
  const list: Array<{ field: string; operator?: string; value?: unknown }> = Array.isArray(c.all)
    ? (c.all as any[])
    : typeof c.field === 'string'
      ? [c as any]
      : Object.entries(c).map(([field, value]) => ({ field, operator: 'eq', value }));
  return list
    .filter((x) => x && typeof x.field === 'string')
    .map((x) => ({
      field: x.field,
      operator: OPERATOR_FROM_LEGACY[String(x.operator ?? 'eq')] ?? 'equals',
      value: String(x.value ?? ''),
    }));
}
