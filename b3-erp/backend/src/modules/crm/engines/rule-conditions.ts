/**
 * Field conditions shared by lead scoring rules and workflow rules:
 * a record field compared with a value.
 */
export type ConditionOperator =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'not_contains'
  | 'greater_than'
  | 'greater_or_equal'
  | 'less_than'
  | 'less_or_equal'
  | 'in'
  | 'is_empty'
  | 'is_not_empty';

export const CONDITION_OPERATORS: ConditionOperator[] = [
  'equals',
  'not_equals',
  'contains',
  'not_contains',
  'greater_than',
  'greater_or_equal',
  'less_than',
  'less_or_equal',
  'in',
  'is_empty',
  'is_not_empty',
];

/** Reads `a.b.c` from a record; arrays count as their length for numeric tests. */
export function readField(record: Record<string, any>, field: string): any {
  return field.split('.').reduce<any>((v, k) => (v == null ? undefined : v[k]), record);
}

const isEmpty = (v: unknown) =>
  v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);
const lower = (v: unknown) =>
  String(v ?? '')
    .trim()
    .toLowerCase();
const asNumber = (v: unknown) => (Array.isArray(v) ? v.length : Number(v));

export function testCondition(actual: unknown, operator: string, expected: unknown): boolean {
  switch (operator) {
    case 'is_empty':
      return isEmpty(actual);
    case 'is_not_empty':
      return !isEmpty(actual);
    case 'equals':
      if (typeof actual === 'boolean') return String(actual) === lower(expected);
      return lower(actual) === lower(expected);
    case 'not_equals':
      return lower(actual) !== lower(expected);
    case 'contains':
      return Array.isArray(actual)
        ? actual.some((a) => lower(a) === lower(expected))
        : lower(actual).includes(lower(expected));
    case 'not_contains':
      return !testCondition(actual, 'contains', expected);
    case 'in':
      return String(expected ?? '')
        .split(',')
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean)
        .includes(lower(actual));
    case 'greater_than':
    case 'greater_or_equal':
    case 'less_than':
    case 'less_or_equal': {
      if (isEmpty(actual)) return false;
      const a = asNumber(actual);
      const b = Number(expected);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
      if (operator === 'greater_than') return a > b;
      if (operator === 'greater_or_equal') return a >= b;
      if (operator === 'less_than') return a < b;
      return a <= b;
    }
    default:
      return false;
  }
}
