/**
 * Rules for workflow automation (Workflow > Automation). Pure; exported for
 * tests. A rule runs when a workflow event of its type happens in its company
 * (trigger "event") or when someone presses Run (trigger "manual"); if its
 * conditions hold for the event, each action sends in-app notifications or
 * emails to the holders of the chosen roles and to chosen users.
 */
import { WorkflowEventType } from '../events/event-types';

export const AUTOMATION_TRIGGERS = ['event', 'manual'] as const;
export const AUTOMATION_ACTIONS = ['notify', 'email'] as const;
export const CONDITION_OPERATORS = ['equals', 'not_equals', 'greater_than', 'less_than', 'contains'] as const;

export type AutomationActionType = (typeof AUTOMATION_ACTIONS)[number];
export type ConditionOperator = (typeof CONDITION_OPERATORS)[number];

export interface AutomationCondition {
  field: string;
  operator: ConditionOperator;
  value: string;
}

export interface AutomationAction {
  type: AutomationActionType;
  roles?: string[];
  users?: string[];
  /** Notification title or email subject; {{field}} is replaced from the event. */
  title: string;
  message: string;
}

export interface AutomationEventOption {
  type: string;
  label: string;
  area: string;
}

/** Every workflow event a rule can listen to, labelled for the picker. */
export const AUTOMATION_EVENTS: AutomationEventOption[] = Object.values(WorkflowEventType)
  .map((type) => {
    const parts = String(type).replace(/^workflow\./, '').split('.');
    const area = parts[0].replace(/[_-]/g, ' ');
    const rest = parts.slice(1).join(' ').replace(/[_-]/g, ' ');
    return { type: String(type), area: cap(area), label: `${cap(area)} ${rest}`.trim() };
  })
  .sort((a, b) => a.area.localeCompare(b.area) || a.label.localeCompare(b.label));

const EVENT_TYPES = new Set(AUTOMATION_EVENTS.map((e) => e.type));

function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Value at a dot path such as "order.totalAmount"; undefined when absent. */
export function valueAt(payload: unknown, path: string): unknown {
  return path
    .split('.')
    .filter(Boolean)
    .reduce<unknown>((v, k) => (v != null && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined), payload);
}

function asNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
}

export function conditionHolds(c: AutomationCondition, payload: unknown): boolean {
  const actual = valueAt(payload, c.field);
  const text = actual == null ? '' : String(actual);
  switch (c.operator) {
    case 'equals':
      return text.toLowerCase() === String(c.value ?? '').toLowerCase();
    case 'not_equals':
      return text.toLowerCase() !== String(c.value ?? '').toLowerCase();
    case 'contains':
      return text.toLowerCase().includes(String(c.value ?? '').toLowerCase());
    case 'greater_than':
    case 'less_than': {
      const a = asNumber(actual);
      const b = asNumber(c.value);
      if (a == null || b == null) return false;
      return c.operator === 'greater_than' ? a > b : a < b;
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
      else if (!(CONDITION_OPERATORS as readonly string[]).includes(c.operator)) out.push(`Condition ${i + 1}: unknown comparison`);
    });
  const actions = rule.actions;
  if (!Array.isArray(actions) || actions.length === 0) out.push('Add at least one action');
  else
    actions.forEach((a: any, i) => {
      if (!a || !(AUTOMATION_ACTIONS as readonly string[]).includes(a.type)) out.push(`Action ${i + 1}: choose notify or email`);
      const who = [...(Array.isArray(a?.roles) ? a.roles : []), ...(Array.isArray(a?.users) ? a.users : [])].filter(Boolean);
      if (!who.length) out.push(`Action ${i + 1}: choose who receives it`);
      if (!String(a?.title ?? '').trim()) out.push(`Action ${i + 1}: add a title or subject`);
      if (!String(a?.message ?? '').trim()) out.push(`Action ${i + 1}: add a message`);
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
    avgExecutionTime: t.avgMs == null ? null : t.avgMs < 1000 ? `${Math.round(t.avgMs)} ms` : `${(t.avgMs / 1000).toFixed(1)} s`,
  };
}
