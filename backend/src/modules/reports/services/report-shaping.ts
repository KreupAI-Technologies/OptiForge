/** Filters and totals a saved report applies to the rows of its dataset. */

export interface ReportFilterConfig {
  field?: string;
  operator?: string;
  value?: string;
}

export interface ReportColumnConfig {
  field?: string;
  label?: string;
  type?: string;
  aggregation?: string;
  visible?: boolean;
}

type Row = Record<string, unknown>;

const text = (v: unknown): string =>
  String(v ?? '')
    .trim()
    .toLowerCase();

/** Numbers compare as numbers, everything else (ISO dates included) as text. */
function compare(a: unknown, b: string): number {
  const left = text(a);
  const right = text(b);
  const [x, y] = [Number(left), Number(right)];
  if (left !== '' && right !== '' && !Number.isNaN(x) && !Number.isNaN(y)) return x - y;
  return left < right ? -1 : left > right ? 1 : 0;
}

function matches(value: unknown, operator: string, wanted: string): boolean {
  const list = wanted
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean);
  const empty = text(value) === '';
  switch (operator) {
    case 'not_equals':
      return compare(value, wanted) !== 0;
    case 'contains':
      return text(value).includes(text(wanted));
    case 'greater_than':
      return !empty && compare(value, wanted) > 0;
    case 'less_than':
      return !empty && compare(value, wanted) < 0;
    case 'between':
      return (
        !empty && list.length === 2 && compare(value, list[0]) >= 0 && compare(value, list[1]) <= 0
      );
    case 'in':
      return list.some((w) => compare(value, w) === 0);
    case 'not_in':
      return !list.some((w) => compare(value, w) === 0);
    default:
      return compare(value, wanted) === 0;
  }
}

/** Rows that meet every filter; a filter without a field or a value is unfinished and skipped. */
export function filterRows(rows: Row[], filters: ReportFilterConfig[]): Row[] {
  const complete = filters.filter((f) => f?.field && text(f.value) !== '');
  return rows.filter((row) =>
    complete.every((f) => matches(row[String(f.field)], f.operator ?? 'equals', String(f.value))),
  );
}

function aggregate(values: unknown[], how: string): unknown {
  const present = values.filter((v) => text(v) !== '');
  if (how === 'count') return present.length;
  const numbers = present.map(Number).filter((n) => !Number.isNaN(n));
  if (numbers.length === 0) return '';
  const sum = numbers.reduce((a, b) => a + b, 0);
  if (how === 'avg') return Math.round((sum / numbers.length) * 100) / 100;
  if (how === 'min') return numbers.reduce((a, b) => Math.min(a, b));
  if (how === 'max') return numbers.reduce((a, b) => Math.max(a, b));
  return Math.round(sum * 100) / 100;
}

/** With a total on any shown column, one row for each combination of the other shown columns. */
export function totalRows(rows: Row[], columns: ReportColumnConfig[]): Row[] {
  const shown = columns.filter((c) => c?.field && c.visible !== false);
  const totals = shown.filter((c) => c.aggregation && c.aggregation !== 'none');
  if (totals.length === 0) return rows;
  const keys = shown.filter((c) => !totals.includes(c)).map((c) => String(c.field));
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const id = JSON.stringify(keys.map((k) => row[k] ?? ''));
    groups.set(id, [...(groups.get(id) ?? []), row]);
  }
  return [...groups.values()].map((group) => ({
    ...Object.fromEntries(keys.map((k) => [k, group[0][k]])),
    ...Object.fromEntries(
      totals.map((c) => [
        String(c.field),
        aggregate(
          group.map((r) => r[String(c.field)]),
          String(c.aggregation),
        ),
      ]),
    ),
  }));
}
