import { readField, testCondition } from './rule-conditions';

/**
 * Lead automation rules: when a trigger fires for a lead and the conditions
 * hold, the actions run. Evaluation is pure; the service applies the plan.
 */
export interface WorkflowConditionLike {
  id?: string;
  field: string;
  operator: string;
  value?: string;
  logicOperator?: 'AND' | 'OR';
}

export interface WorkflowActionLike {
  id?: string;
  type: string;
  config?: Record<string, any>;
}

export interface WorkflowRuleLike {
  id?: string;
  name: string;
  status: string;
  trigger: { type: string; config?: Record<string, any> };
  conditions: WorkflowConditionLike[];
  actions: WorkflowActionLike[];
}

export type LeadEvent = 'record_created' | 'record_updated' | 'manual';

/** Does the rule's trigger fire for this event? (field_changed needs the changed fields.) */
export function triggerFires(
  rule: WorkflowRuleLike,
  event: LeadEvent,
  changedFields: string[] = [],
): boolean {
  const type = rule.trigger?.type;
  if (event === 'manual') return true;
  if (type === 'record_created') return event === 'record_created';
  if (type === 'record_updated') return event === 'record_updated';
  if (type === 'field_changed') {
    const field = rule.trigger?.config?.field;
    return event === 'record_updated' && (!field || changedFields.includes(field));
  }
  return false;
}

/**
 * Conditions are read left to right; each one's logicOperator joins it to the
 * result so far (default AND). No conditions means the rule always applies.
 */
export function evaluateConditions(
  record: Record<string, any>,
  conditions: WorkflowConditionLike[],
): {
  passed: boolean;
  results: Array<{
    field: string;
    operator: string;
    value?: string;
    actual: unknown;
    passed: boolean;
  }>;
} {
  const results = (conditions ?? []).map((c) => {
    const actual = readField(record, c.field);
    return {
      field: c.field,
      operator: c.operator,
      value: c.value,
      actual,
      passed: testCondition(actual, c.operator, c.value),
    };
  });
  if (results.length === 0) return { passed: true, results };
  let passed = results[0].passed;
  for (let i = 1; i < results.length; i++) {
    const op = conditions[i].logicOperator === 'OR' ? 'OR' : 'AND';
    passed = op === 'OR' ? passed || results[i].passed : passed && results[i].passed;
  }
  return { passed, results };
}

/** Replaces {{field}} in action text with the record's values. */
export function fillTemplate(text: string, record: Record<string, any>): string {
  return String(text ?? '').replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, f) => {
    const v = readField(record, f);
    return v == null ? '' : String(v);
  });
}
