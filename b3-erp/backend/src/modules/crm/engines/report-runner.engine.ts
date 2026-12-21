import { readField, testCondition } from './rule-conditions';

/**
 * Saved CRM reports: a definition (data source, filters, dimensions, metrics,
 * date range) evaluated over the company's records. Pure functions; the
 * service loads the rows.
 */
export const REPORT_DATA_SOURCES = [
  'leads',
  'opportunities',
  'customers',
  'contacts',
  'activities',
  'contracts',
  'tickets',
] as const;
export type ReportDataSource = (typeof REPORT_DATA_SOURCES)[number];

export const REPORT_DATE_RANGES = [
  'last_7_days',
  'last_30_days',
  'last_quarter',
  'last_year',
  'all_time',
  'custom',
] as const;
export type ReportDateRange = (typeof REPORT_DATE_RANGES)[number];

export interface ReportFilter {
  field: string;
  operator: string;
  value?: string;
}

export interface ReportDefinition {
  dataSource: ReportDataSource;
  /** `count`, or `sum:<field>`, `avg:<field>`, `min:<field>`, `max:<field>`. */
  metrics: string[];
  /** Fields to group by; `<dateField>:month` groups a date by calendar month. */
  dimensions: string[];
  filters: ReportFilter[];
  dateRange: ReportDateRange;
  /** Field the date range applies to (default createdAt). */
  dateField?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface ReportResult {
  dataSource: ReportDataSource;
  columns: string[];
  rows: Record<string, string | number | null>[];
  totalRecords: number;
  generatedAt: string;
  from: string | null;
  to: string | null;
}

const DAY = 24 * 60 * 60 * 1000;

export function dateWindow(
  def: Pick<ReportDefinition, 'dateRange' | 'dateFrom' | 'dateTo'>,
  now = new Date(),
): { from: Date | null; to: Date | null } {
  const back = (days: number) => ({ from: new Date(now.getTime() - days * DAY), to: now });
  switch (def.dateRange) {
    case 'last_7_days':
      return back(7);
    case 'last_30_days':
      return back(30);
    case 'last_quarter':
      return back(90);
    case 'last_year':
      return back(365);
    case 'custom': {
      const from = def.dateFrom ? new Date(def.dateFrom) : null;
      let to = def.dateTo ? new Date(def.dateTo) : null;
      if (to && /^\d{4}-\d{2}-\d{2}$/.test(def.dateTo ?? '')) to = new Date(to.getTime() + DAY - 1);
      return {
        from: from && !isNaN(from.getTime()) ? from : null,
        to: to && !isNaN(to.getTime()) ? to : null,
      };
    }
    default:
      return { from: null, to: null };
  }
}

export function parseMetric(metric: string): {
  fn: 'count' | 'sum' | 'avg' | 'min' | 'max';
  field?: string;
} {
  const [fn, field] = metric.split(':');
  if (fn === 'count') return { fn: 'count' };
  if ((fn === 'sum' || fn === 'avg' || fn === 'min' || fn === 'max') && field) return { fn, field };
  throw new Error(
    `Unsupported metric "${metric}". Use count, sum:<field>, avg:<field>, min:<field> or max:<field>.`,
  );
}

function toDate(v: unknown): Date | null {
  if (v === null || v === undefined || v === '') return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return isNaN(d.getTime()) ? null : d;
}

function dimensionValue(row: Record<string, any>, dimension: string): string {
  const [field, grain] = dimension.split(':');
  const raw = readField(row, field);
  if (grain === 'month') {
    const d = toDate(raw);
    return d ? `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}` : '(none)';
  }
  if (raw === null || raw === undefined || raw === '') return '(none)';
  if (raw instanceof Date) return raw.toISOString().slice(0, 10);
  if (Array.isArray(raw)) return raw.join(', ') || '(none)';
  return String(raw);
}

const round = (n: number) => Math.round(n * 100) / 100;

export function runReport(
  def: ReportDefinition,
  records: Record<string, any>[],
  now = new Date(),
): ReportResult {
  const metrics = (def.metrics?.length ? def.metrics : ['count']).map((m) => ({
    key: m,
    ...parseMetric(m),
  }));
  const dimensions = def.dimensions ?? [];
  const { from, to } = dateWindow(def, now);
  const dateField = def.dateField || 'createdAt';

  const matching = records.filter((r) => {
    if (from || to) {
      const d = toDate(readField(r, dateField));
      if (!d) return false;
      if (from && d < from) return false;
      if (to && d > to) return false;
    }
    return (def.filters ?? []).every((f) =>
      f.field ? testCondition(readField(r, f.field), f.operator, f.value) : true,
    );
  });

  const groups = new Map<string, { keys: string[]; rows: Record<string, any>[] }>();
  for (const r of matching) {
    const keys = dimensions.map((d) => dimensionValue(r, d));
    const id = JSON.stringify(keys);
    const g = groups.get(id) ?? { keys, rows: [] };
    g.rows.push(r);
    groups.set(id, g);
  }
  if (!dimensions.length && !groups.size) groups.set('[]', { keys: [], rows: [] });

  const rows = Array.from(groups.values()).map((g) => {
    const out: Record<string, string | number | null> = {};
    dimensions.forEach((d, i) => (out[d] = g.keys[i]));
    for (const m of metrics) {
      if (m.fn === 'count') {
        out[m.key] = g.rows.length;
        continue;
      }
      const values = g.rows
        .map((r) => Number(readField(r, m.field!)))
        .filter((n) => Number.isFinite(n));
      if (!values.length) {
        out[m.key] = m.fn === 'sum' ? 0 : null;
        continue;
      }
      const sum = values.reduce((a, b) => a + b, 0);
      out[m.key] =
        m.fn === 'sum'
          ? round(sum)
          : m.fn === 'avg'
            ? round(sum / values.length)
            : m.fn === 'min'
              ? Math.min(...values)
              : Math.max(...values);
    }
    return out;
  });

  const firstMetric = metrics[0].key;
  rows.sort((a, b) => Number(b[firstMetric] ?? 0) - Number(a[firstMetric] ?? 0));

  return {
    dataSource: def.dataSource,
    columns: [...dimensions, ...metrics.map((m) => m.key)],
    rows,
    totalRecords: matching.length,
    generatedAt: now.toISOString(),
    from: from ? from.toISOString() : null,
    to: to ? to.toISOString() : null,
  };
}

/** Reads a saved report's definition (stored as JSON text) into a checked shape. */
export function normalizeDefinition(
  raw: unknown,
  fallbackSource?: string | null,
): ReportDefinition {
  let d: any = raw;
  if (typeof d === 'string') {
    try {
      d = JSON.parse(d);
    } catch {
      d = {};
    }
  }
  d = d && typeof d === 'object' ? d : {};
  const dataSource = (d.dataSource ?? fallbackSource ?? 'leads') as ReportDataSource;
  if (!REPORT_DATA_SOURCES.includes(dataSource)) {
    throw new Error(`Unsupported data source "${dataSource}"`);
  }
  const dateRange = (REPORT_DATE_RANGES as readonly string[]).includes(d.dateRange)
    ? d.dateRange
    : 'all_time';
  const strings = (v: unknown) =>
    Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()) : [];
  const metrics = strings(d.metrics);
  metrics.forEach((m) => parseMetric(m));
  return {
    dataSource,
    metrics: metrics.length ? metrics : ['count'],
    dimensions: strings(d.dimensions),
    filters: Array.isArray(d.filters)
      ? d.filters
          .filter(
            (f: any) =>
              f && typeof f.field === 'string' && f.field && typeof f.operator === 'string',
          )
          .map((f: any) => ({
            field: f.field,
            operator: f.operator,
            value: f.value == null ? '' : String(f.value),
          }))
      : [],
    dateRange,
    dateField: typeof d.dateField === 'string' && d.dateField ? d.dateField : undefined,
    dateFrom: typeof d.dateFrom === 'string' ? d.dateFrom : undefined,
    dateTo: typeof d.dateTo === 'string' ? d.dateTo : undefined,
  };
}
