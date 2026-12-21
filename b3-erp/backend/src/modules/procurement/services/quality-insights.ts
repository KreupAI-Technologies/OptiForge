/**
 * Incoming-quality figures from procurement inspections and supplier NCRs.
 * An inspection counts once it has a result (pass/fail); its completion time
 * is the row's last update.
 */

const DAY = 86_400_000;

export interface InspectionRow {
  supplierId?: string | null;
  supplier?: string | null;
  quantity?: number | null;
  status?: string | null;
  inspector?: string | null;
  result?: string | null;
  defectsFound?: number | null;
  dueDate?: Date | string | null;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
}

export interface NcrRow {
  supplierId?: string | null;
  supplier?: string | null;
  severity?: string | null;
  status?: string | null;
  quantityAffected?: number | null;
  createdAt?: Date | string | null;
  closedAt?: Date | string | null;
}

const t = (v: Date | string | null | undefined) => (v ? new Date(v).getTime() : NaN);
const r1 = (x: number) => Math.round(x * 10) / 10;
const done = (i: InspectionRow) => i.result === 'pass' || i.result === 'fail';
const openNcr = (n: NcrRow) =>
  !['closed', 'cancelled', 'void'].includes(String(n.status ?? '').toLowerCase());

function rates(rows: InspectionRow[]) {
  const d = rows.filter(done);
  const passed = d.filter((i) => i.result === 'pass').length;
  const qty = d.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
  const defects = d.reduce((s, i) => s + (Number(i.defectsFound) || 0), 0);
  return {
    inspections: d.length,
    passed,
    passRate: d.length ? r1((passed / d.length) * 100) : null,
    defectRate: qty ? r1((defects / qty) * 100) : null,
  };
}

export function qualityKpis(inspections: InspectionRow[], ncrs: NcrRow[], now: Date) {
  const end = now.getTime();
  const cur = inspections.filter((i) => done(i) && t(i.updatedAt) >= end - 90 * DAY);
  const prev = inspections.filter(
    (i) => done(i) && t(i.updatedAt) < end - 90 * DAY && t(i.updatedAt) >= end - 180 * DAY,
  );
  const today = now.toISOString().slice(0, 10);
  const durations = cur
    .map((i) => (t(i.updatedAt) - t(i.createdAt)) / DAY)
    .filter((x) => Number.isFinite(x) && x >= 0);
  const closed = ncrs.filter((n) => n.closedAt && n.createdAt);
  return {
    current: rates(cur),
    previous: rates(prev),
    completedToday: inspections.filter(
      (i) => done(i) && String(new Date(i.updatedAt ?? 0).toISOString()).slice(0, 10) === today,
    ).length,
    pending: inspections.filter(
      (i) => !done(i) && !['rejected'].includes(String(i.status ?? '').toLowerCase()),
    ).length,
    overdue: inspections.filter(
      (i) => !done(i) && i.dueDate && String(i.dueDate).slice(0, 10) < today,
    ).length,
    avgDaysToInspect: durations.length
      ? r1(durations.reduce((a, b) => a + b, 0) / durations.length)
      : null,
    openNcrs: ncrs.filter(openNcr).length,
    openNcrQuantity: ncrs
      .filter(openNcr)
      .reduce((s, n) => s + (Number(n.quantityAffected) || 0), 0),
    avgNcrCloseDays: closed.length
      ? r1(closed.reduce((s, n) => s + (t(n.closedAt) - t(n.createdAt)) / DAY, 0) / closed.length)
      : null,
  };
}

export function qualityTrend(
  inspections: InspectionRow[],
  now: Date,
  labels: string[],
  months = 6,
) {
  const out: Array<{ key: string; month: string; rows: InspectionRow[] }> = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push({
      key: `${d.getUTCFullYear()}-${d.getUTCMonth()}`,
      month: labels[d.getUTCMonth()],
      rows: [],
    });
  }
  for (const i of inspections) {
    if (!done(i)) continue;
    const d = new Date(i.updatedAt ?? 0);
    out.find((b) => b.key === `${d.getUTCFullYear()}-${d.getUTCMonth()}`)?.rows.push(i);
  }
  return out.map((b) => {
    const r = rates(b.rows);
    return {
      month: b.month,
      passRate: r.passRate ?? 0,
      defectRate: r.defectRate ?? 0,
      inspections: r.inspections,
    };
  });
}

export function ncrBySeverity(ncrs: NcrRow[]) {
  const palette: Record<string, string> = {
    critical: '#dc2626',
    major: '#f97316',
    minor: '#eab308',
  };
  const m = new Map<string, number>();
  for (const n of ncrs) {
    const k = String(n.severity ?? 'unspecified').toLowerCase();
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return Array.from(m.entries()).map(([name, value]) => ({
    name,
    value,
    color: palette[name] ?? '#6b7280',
  }));
}

export function supplierQuality(inspections: InspectionRow[], ncrs: NcrRow[]) {
  const key = (r: { supplierId?: string | null; supplier?: string | null }) =>
    r.supplierId || r.supplier || '';
  const names = new Map<string, string>();
  const by = new Map<string, InspectionRow[]>();
  for (const i of inspections) {
    const k = key(i);
    if (!k) continue;
    names.set(k, i.supplier || names.get(k) || k);
    by.set(k, [...(by.get(k) ?? []), i]);
  }
  const ncrCount = new Map<string, number>();
  for (const n of ncrs) {
    const k = key(n);
    if (!k || !openNcr(n)) continue;
    if (!names.has(k)) names.set(k, n.supplier || k);
    ncrCount.set(k, (ncrCount.get(k) ?? 0) + 1);
  }
  return Array.from(names.keys())
    .map((k) => {
      const rows = (by.get(k) ?? []).sort((a, b) => t(a.updatedAt) - t(b.updatedAt));
      const all = rates(rows);
      const doneRows = rows.filter(done);
      const half = Math.floor(doneRows.length / 2);
      const early = rates(doneRows.slice(0, half)).passRate;
      const late = rates(doneRows.slice(half)).passRate;
      const trend =
        doneRows.length < 4 || early === null || late === null
          ? 'stable'
          : late > early
            ? 'up'
            : late < early
              ? 'down'
              : 'stable';
      return {
        supplierId: k,
        supplier: names.get(k) ?? k,
        inspections: all.inspections,
        passRate: all.passRate,
        defectRate: all.defectRate,
        openNcrs: ncrCount.get(k) ?? 0,
        trend,
      };
    })
    .sort((a, b) => (a.passRate ?? 101) - (b.passRate ?? 101));
}

export function inspectorPerformance(inspections: InspectionRow[]) {
  const by = new Map<string, InspectionRow[]>();
  for (const i of inspections) {
    if (!done(i) || !i.inspector) continue;
    by.set(i.inspector, [...(by.get(i.inspector) ?? []), i]);
  }
  return Array.from(by.entries())
    .map(([inspector, rows]) => {
      const withDue = rows.filter((i) => i.dueDate);
      const onTime = withDue.filter(
        (i) =>
          String(new Date(i.updatedAt ?? 0).toISOString()).slice(0, 10) <=
          String(i.dueDate).slice(0, 10),
      ).length;
      return {
        inspector,
        completed: rows.length,
        onTimeRate: withDue.length ? Math.round((onTime / withDue.length) * 100) : null,
        failRate: Math.round((rows.filter((i) => i.result === 'fail').length / rows.length) * 100),
      };
    })
    .sort((a, b) => b.completed - a.completed);
}
