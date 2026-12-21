/** Project numbers are PREFIX-YYYY-NNNN; the prefix is a company setting. */
export const DEFAULT_PROJECT_PREFIX = 'PRJ';
export const PROJECT_PREFIX_PATTERN = /^[A-Z0-9]{1,10}$/;

/** Upper-cased prefix, or a reason it can't be used. */
export function normalisePrefix(value: unknown): { prefix?: string; problem?: string } {
  const prefix = String(value ?? '')
    .trim()
    .toUpperCase();
  if (!PROJECT_PREFIX_PATTERN.test(prefix)) {
    return { problem: 'The prefix must be 1 to 10 letters or digits (no dashes or spaces)' };
  }
  return { prefix };
}

/** The number after `last` (the highest code this year with the same prefix), or the first one. */
export function nextProjectNumber(prefix: string, year: number, last?: string | null): string {
  const head = `${prefix}-${year}-`;
  let sequence = 1;
  if (last && last.startsWith(head)) {
    const n = parseInt(last.slice(head.length), 10);
    if (!isNaN(n)) sequence = n + 1;
  }
  return `${head}${sequence.toString().padStart(4, '0')}`;
}
