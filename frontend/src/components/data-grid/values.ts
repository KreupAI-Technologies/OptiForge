/** Reading numbers and dates back out of formatted cell text, and comparing them. */

export type ColumnKind = 'number' | 'date' | 'choice' | 'text';

const EMPTY = /^(|[-–—]+|n\/?a|null)$/i;
const NUMBER =
  /^([-–(+]?)\s*(?:₹|\$|€|£|¥|Rs\.?|INR|USD|EUR|GBP|AED|SAR)?\s*([-–]?)\s*(\d[\d,]*(?:\.\d+)?|\.\d+)\s*(%|K|L|Lakhs?|M|Cr|Crores?|B)?\)?(\s*\/?\s*[A-Za-z]{1,10}\.?)?$/;
const SUFFIX: Record<string, number> = { k: 1e3, l: 1e5, lakh: 1e5, lakhs: 1e5, m: 1e6, cr: 1e7, crore: 1e7, crores: 1e7, b: 1e9 };

export function isEmptyText(text: string): boolean {
  return EMPTY.test(text.trim());
}

/** "₹2,40,000" -> 240000, "(1,200.50)" -> -1200.5, "3.4M" -> 3400000, "28 PCS" -> 28; else null. */
export function parseNumber(text: string): number | null {
  const m = NUMBER.exec(text.trim());
  if (!m) return null;
  const digits = m[3].replace(/,/g, '');
  // A code such as 000123 is a name, not an amount.
  if (/^0\d/.test(digits) && !digits.includes('.')) return null;
  const n = Number(digits) * (SUFFIX[(m[4] ?? '').toLowerCase()] ?? 1);
  const negative = m[1] === '-' || m[1] === '–' || m[1] === '(' || m[2] !== '';
  return negative ? -n : n;
}

/** True when the text is only an amount, so a spreadsheet can hold it as a number. */
export function isPlainAmount(text: string): boolean {
  const m = NUMBER.exec(text.trim());
  return !!m && !m[4] && !m[5] && parseNumber(text) !== null;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** A date as yyyy-mm-dd[Thh:mm], which sorts as text. Day comes before month in 05/12/2026. */
export function parseDate(text: string): string | null {
  const t = text.trim();
  const time = /[T, ]\s*(\d{1,2}):(\d{2})(?::\d{2})?(?:\.\d+)?\s*(am|pm)?/i.exec(t);
  let clock = '';
  if (time) {
    let h = Number(time[1]);
    if (/pm/i.test(time[3] ?? '') && h < 12) h += 12;
    if (/am/i.test(time[3] ?? '') && h === 12) h = 0;
    clock = `T${String(h).padStart(2, '0')}:${time[2]}`;
  }
  const iso = (y: string, m: number, d: number) =>
    m >= 1 && m <= 12 && d >= 1 && d <= 31
      ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}${clock}`
      : null;

  let m = /^(\d{4})-(\d{2})-(\d{2})(?=$|[T ])/.exec(t);
  if (m) return iso(m[1], Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?=$|[, ])/.exec(t);
  if (m) return iso(m[3], Number(m[2]), Number(m[1]));
  m = /^(\d{1,2})[ -]([A-Za-z]{3})[a-z]*\.?[ ,-]+(\d{4})(?=$|[, ])/.exec(t);
  if (m) return iso(m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, Number(m[1]));
  m = /^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})(?=$|[, ])/.exec(t);
  if (m) return iso(m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, Number(m[2]));
  return null;
}

/** What a column holds, judged from its values. */
export function inferKind(values: string[]): ColumnKind {
  const filled = values.filter((v) => !isEmptyText(v));
  if (filled.length === 0) return 'text';
  if (filled.every((v) => parseDate(v) !== null)) return 'date';
  if (filled.every((v) => parseNumber(v) !== null)) return 'number';
  const distinct = new Set(filled).size;
  if (distinct <= 8 || (distinct <= 30 && distinct <= filled.length / 2)) return 'choice';
  return 'text';
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Ascending order for two cells of one column. Callers keep empty cells last. */
export function compareValues(a: string, b: string, kind: ColumnKind): number {
  if (kind === 'number') return (parseNumber(a) ?? 0) - (parseNumber(b) ?? 0);
  if (kind === 'date') {
    const x = parseDate(a) ?? '';
    const y = parseDate(b) ?? '';
    return x < y ? -1 : x > y ? 1 : 0;
  }
  return collator.compare(a, b);
}

export type ColumnFilter =
  | { kind: 'text'; text: string }
  | { kind: 'choice'; values: string[] }
  | { kind: 'number'; min?: number; max?: number }
  | { kind: 'date'; from?: string; to?: string };

export function isFilterEmpty(f: ColumnFilter | undefined): boolean {
  if (!f) return true;
  if (f.kind === 'text') return f.text.trim() === '';
  if (f.kind === 'choice') return f.values.length === 0;
  if (f.kind === 'number') return f.min === undefined && f.max === undefined;
  return !f.from && !f.to;
}

/** `value` is the cell's first line; `full` is everything it shows. */
export function matchesFilter(value: string, full: string, f: ColumnFilter): boolean {
  if (isFilterEmpty(f)) return true;
  switch (f.kind) {
    case 'text':
      return full.toLowerCase().includes(f.text.trim().toLowerCase());
    case 'choice':
      return f.values.includes(isEmptyText(value) ? '' : value);
    case 'number': {
      const n = parseNumber(value);
      return n !== null && (f.min === undefined || n >= f.min) && (f.max === undefined || n <= f.max);
    }
    case 'date': {
      const d = parseDate(value)?.slice(0, 10);
      return !!d && (!f.from || d >= f.from) && (!f.to || d <= f.to);
    }
  }
}

export function describeFilter(f: ColumnFilter): string {
  switch (f.kind) {
    case 'text':
      return `contains "${f.text.trim()}"`;
    case 'choice':
      return f.values.map((v) => v || '(empty)').join(', ');
    case 'number':
      if (f.min !== undefined && f.max !== undefined) return `${f.min} to ${f.max}`;
      return f.min !== undefined ? `${f.min} or more` : `${f.max} or less`;
    case 'date':
      if (f.from && f.to) return `${f.from} to ${f.to}`;
      return f.from ? `from ${f.from}` : `up to ${f.to}`;
  }
}
