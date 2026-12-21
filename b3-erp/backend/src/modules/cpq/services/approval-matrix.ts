/**
 * CPQ approval matrix: which quotes need whose sign-off.
 *
 * A rule matches a quote on its deal value, discount % or margin %; every
 * matching active rule adds its required approvers (an RBAC role and how
 * many different people holding it). A quote is approved once every role has
 * its count of sign-offs.
 */

export const CONDITION_TYPES = ['deal_value', 'discount_percent', 'margin_percent'] as const;
export const OPERATORS = ['greater_than', 'less_than', 'equals', 'between'] as const;
export const PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;

export interface MatrixCondition {
  type: string;
  operator: string;
  value: number | [number, number];
}

export interface MatrixRule {
  name: string;
  condition?: MatrixCondition | null;
  requiredApprovers?: { role: string; count: number }[] | null;
  priority?: string | null;
  isActive?: boolean | null;
}

export interface QuoteFigures {
  dealValue: number;
  discountPercent: number;
  marginPercent: number;
}

export interface RequiredSignoff {
  role: string;
  count: number;
  rules: string[];
}

export interface Signoff {
  role: string;
  by: string;
  at: string;
  notes?: string;
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
};

/** Why a rule can't be saved, or null. */
export function ruleProblem(rule: Partial<MatrixRule>): string | null {
  if (!rule.name?.trim()) return 'Give the rule a name';
  const c = rule.condition;
  if (!c || !(CONDITION_TYPES as readonly string[]).includes(c.type)) {
    return 'Condition must be on deal value, discount % or margin %';
  }
  if (!(OPERATORS as readonly string[]).includes(c.operator)) {
    return 'Condition operator must be greater than, less than, equals or between';
  }
  if (c.operator === 'between') {
    if (
      !Array.isArray(c.value) ||
      c.value.length !== 2 ||
      c.value.some((v) => Number.isNaN(num(v)))
    ) {
      return '"Between" needs a lower and an upper number';
    }
    if (num(c.value[0]) > num(c.value[1])) return 'The lower bound is above the upper bound';
  } else if (Array.isArray(c.value) || Number.isNaN(num(c.value))) {
    return 'Condition needs a number';
  }
  const approvers = rule.requiredApprovers ?? [];
  if (!approvers.length) return 'Add at least one approver role';
  for (const a of approvers) {
    if (!a?.role?.trim()) return 'Every approver line needs a role';
    if (!Number.isInteger(Number(a.count)) || Number(a.count) < 1) {
      return 'Approver count must be a whole number of at least 1';
    }
  }
  const roles = approvers.map((a) => a.role.trim().toUpperCase());
  if (new Set(roles).size !== roles.length) return 'List each role once and set its count';
  if (rule.priority && !(PRIORITIES as readonly string[]).includes(rule.priority)) {
    return 'Priority must be low, medium, high or critical';
  }
  return null;
}

export function ruleMatches(
  condition: MatrixCondition | null | undefined,
  figures: QuoteFigures,
): boolean {
  if (!condition) return false;
  const actual =
    condition.type === 'deal_value'
      ? figures.dealValue
      : condition.type === 'discount_percent'
        ? figures.discountPercent
        : condition.type === 'margin_percent'
          ? figures.marginPercent
          : NaN;
  if (Number.isNaN(actual)) return false;
  const v = condition.value;
  switch (condition.operator) {
    case 'greater_than':
      return actual > num(v);
    case 'less_than':
      return actual < num(v);
    case 'equals':
      return Math.abs(actual - num(v)) < 0.005;
    case 'between':
      return Array.isArray(v) && actual >= num(v[0]) && actual <= num(v[1]);
    default:
      return false;
  }
}

export function matchingRules<R extends MatrixRule>(rules: R[], figures: QuoteFigures): R[] {
  return rules.filter((r) => r.isActive !== false && ruleMatches(r.condition, figures));
}

/** Sign-offs a quote needs: per role, the highest count any matching rule asks for. */
export function requiredSignoffs(rules: MatrixRule[], figures: QuoteFigures): RequiredSignoff[] {
  const byRole = new Map<string, RequiredSignoff>();
  for (const rule of matchingRules(rules, figures)) {
    for (const a of rule.requiredApprovers ?? []) {
      const key = a.role.trim().toUpperCase();
      const have = byRole.get(key);
      if (have) {
        have.count = Math.max(have.count, Number(a.count) || 1);
        if (!have.rules.includes(rule.name)) have.rules.push(rule.name);
      } else {
        byRole.set(key, { role: a.role.trim(), count: Number(a.count) || 1, rules: [rule.name] });
      }
    }
  }
  return [...byRole.values()];
}

/** What is still missing after these sign-offs (one person counts once overall). */
export function outstandingSignoffs(
  required: RequiredSignoff[],
  signoffs: Signoff[],
): RequiredSignoff[] {
  return required
    .map((r) => {
      const people = new Set(
        signoffs
          .filter((s) => s.role.trim().toUpperCase() === r.role.trim().toUpperCase())
          .map((s) => s.by),
      );
      return { ...r, count: r.count - people.size };
    })
    .filter((r) => r.count > 0);
}

/** Highest priority among the matching rules. */
export function matrixPriority(rules: MatrixRule[]): (typeof PRIORITIES)[number] | null {
  let best = -1;
  for (const r of rules)
    best = Math.max(best, PRIORITIES.indexOf((r.priority ?? 'medium') as never));
  return best < 0 ? null : PRIORITIES[best];
}

export function describeSignoffs(required: RequiredSignoff[]): string {
  return required.map((r) => `${r.count} × ${r.role}`).join(', ');
}
