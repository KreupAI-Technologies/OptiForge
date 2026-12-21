import { readField, testCondition } from './rule-conditions';

/**
 * Dynamic contact lists: the criteria saved on the list, as either
 * `{ conditions: [{ field, operator, value }] }` or a plain `{ field: value }`
 * map (arrays mean "one of"). All must match.
 */
export interface ListCondition {
  field: string;
  operator: string;
  value?: unknown;
}

export function criteriaConditions(criteria: unknown): ListCondition[] {
  if (!criteria || typeof criteria !== 'object' || Array.isArray(criteria)) return [];
  const c = criteria as Record<string, any>;
  if (Array.isArray(c.conditions)) {
    return c.conditions.filter(
      (x: any) => x && typeof x.field === 'string' && x.field && typeof x.operator === 'string',
    );
  }
  return Object.entries(c)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([field, v]) =>
      Array.isArray(v)
        ? { field, operator: 'in', value: v.join(',') }
        : { field, operator: 'equals', value: v },
    );
}

export function contactMatches(contact: Record<string, any>, conditions: ListCondition[]): boolean {
  return conditions.every((c) => testCondition(readField(contact, c.field), c.operator, c.value));
}

/** Fills {{field}} placeholders from a contact. */
export function fillContactTemplate(text: string, contact: Record<string, any>): string {
  return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, f) => {
    const v = readField(contact, f);
    return v === null || v === undefined ? '' : String(v);
  });
}
