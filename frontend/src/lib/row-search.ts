const HIDDEN_KEY = /(^id$|Id$|Ids$|Url$|^avatar$|^color$|^icon$)/;

function text(value: unknown, depth: number): string {
  if (value === null || value === undefined || typeof value === 'boolean') return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  if (typeof value !== 'object' || depth === 0) return '';
  return Object.entries(value)
    .filter(([key]) => !HIDDEN_KEY.test(key))
    .map(([, v]) => text(v, depth - 1))
    .join(' ');
}

/**
 * Whether a list row matches what was typed in the list's search box: every
 * word must occur somewhere in the row. Internal ids are left out, so a
 * search never hits something the user can't see.
 */
export function rowMatches(row: unknown, term: string): boolean {
  const words = term.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = text(row, 3).toLowerCase();
  return words.every((word) => haystack.includes(word));
}
