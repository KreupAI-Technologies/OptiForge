/**
 * CSV export of a report page's figures: the headline KPIs first (one row
 * each), then every table in the report (an array of records) under its own
 * heading. Used by the Export button of the /reports detail pages, which
 * render a KPI payload or a list of rows.
 */
import { toCsv } from './csv';

const label = (key: string): string =>
  key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());

/** Build the CSV text for a report payload or list of rows. */
export function reportToCsv(title: string, data: unknown): string {
  const out: unknown[][] = [[title], [`Exported ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`]];
  const table = (name: string | null, rows: Record<string, unknown>[]) => {
    const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r ?? {})))).filter(
      (k) => !rows.every((r) => r?.[k] !== null && typeof r?.[k] === 'object'),
    );
    out.push([]);
    if (name) out.push([label(name)]);
    out.push(cols.map(label));
    for (const r of rows) out.push(cols.map((c) => r?.[c]));
  };

  if (Array.isArray(data)) {
    table(null, data as Record<string, unknown>[]);
  } else if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    const scalars = Object.entries(obj).filter(([, v]) => v === null || typeof v !== 'object');
    const nested = Object.entries(obj).filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v));
    if (scalars.length || nested.length) {
      out.push([], ['Metric', 'Value']);
      for (const [k, v] of scalars) out.push([label(k), v]);
      // Nested figures at any depth (e.g. dataSubjectRequests.byStatus.pending) become "A: B: C" rows.
      const walk = (prefix: string, o: Record<string, unknown>) => {
        for (const [k2, v2] of Object.entries(o)) {
          if (v2 === null || typeof v2 !== 'object') out.push([`${prefix}: ${label(k2)}`, v2]);
          else if (!Array.isArray(v2)) walk(`${prefix}: ${label(k2)}`, v2 as Record<string, unknown>);
        }
      };
      for (const [k, v] of nested) walk(label(k), v as Record<string, unknown>);
    }
    for (const [k, v] of Object.entries(obj))
      if (Array.isArray(v) && v.length && typeof v[0] === 'object') table(k, v as Record<string, unknown>[]);
  }
  return toCsv(out);
}

/** Download a report payload or list of rows as `<title>.csv`. */
export function exportReport(title: string, data: unknown): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([reportToCsv(title, data)], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
