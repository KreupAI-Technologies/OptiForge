/**
 * KPI achievement. Target is the assignment's target (a number, possibly
 * written with a unit or %), else the KPI master's default target.
 * - higher_better: actual / target
 * - lower_better:  target / actual (at or under target = 100%)
 * - target_range:  100% inside [min, max], else how close it is
 * Status: completed at 100%+, missed when the due date passed below 100%,
 * at-risk below 50%, otherwise on-track; not-started without a value.
 */
export type KpiStatus = 'not-started' | 'on-track' | 'at-risk' | 'completed' | 'missed';

const r1 = (n: number) => Math.round(n * 10) / 10;

export function parseTarget(target: unknown): number | null {
  if (typeof target === 'number') return Number.isFinite(target) ? target : null;
  const m = String(target ?? '')
    .replace(/,/g, '')
    .match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

export function kpiProgress(
  actual: number | null,
  target: number | null,
  targetType = 'higher_better',
  range?: { min?: number | null; max?: number | null },
): number | null {
  if (actual === null || !Number.isFinite(actual)) return null;
  if (targetType === 'target_range' && range && (range.min != null || range.max != null)) {
    const lo = range.min ?? -Infinity;
    const hi = range.max ?? Infinity;
    if (actual >= lo && actual <= hi) return 100;
    const edge = actual < lo ? lo : hi;
    return edge ? r1(Math.max(0, 100 - (Math.abs(actual - edge) / Math.abs(edge)) * 100)) : 0;
  }
  if (target === null || target === 0) return null;
  if (targetType === 'lower_better') return actual <= 0 ? 100 : r1((target / actual) * 100);
  return r1((actual / target) * 100);
}

export function kpiStatus(
  progress: number | null,
  dueDate?: string | null,
  today = new Date().toISOString().slice(0, 10),
): KpiStatus {
  if (progress === null) return dueDate && dueDate < today ? 'missed' : 'not-started';
  if (progress >= 100) return 'completed';
  if (dueDate && dueDate < today) return 'missed';
  return progress < 50 ? 'at-risk' : 'on-track';
}

export interface SummaryRow {
  employeeId: string;
  employeeName: string | null;
  department: string | null;
  period: string | null;
  weightage: number | null;
  progress: number | null;
  status: KpiStatus;
}

/** Dashboard over assignments: counts by status, weighted averages per employee, department and period. */
export function kpiSummary(rows: SummaryRow[]) {
  const measured = rows.filter((r) => r.progress !== null);
  const capped = (r: SummaryRow) => Math.min(r.progress ?? 0, 100);
  const wavg = (xs: SummaryRow[]) => {
    const m = xs.filter((r) => r.progress !== null);
    const w = m.reduce((s, r) => s + (r.weightage || 1), 0);
    return w ? r1(m.reduce((s, r) => s + capped(r) * (r.weightage || 1), 0) / w) : null;
  };
  const count = (s: KpiStatus) => rows.filter((r) => r.status === s).length;
  const group = (key: (r: SummaryRow) => string) => {
    const m = new Map<string, SummaryRow[]>();
    for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
    return m;
  };
  const people = [...group((r) => r.employeeId).values()].map((xs) => ({
    employeeId: xs[0].employeeId,
    employeeName: xs[0].employeeName ?? '',
    department: xs[0].department ?? '',
    kpis: xs.length,
    score: wavg(xs),
  }));
  return {
    total: rows.length,
    measured: measured.length,
    avgProgress: wavg(rows),
    completed: count('completed'),
    onTrack: count('on-track'),
    atRisk: count('at-risk'),
    missed: count('missed'),
    notStarted: count('not-started'),
    topPerformers: people
      .filter((p) => p.score !== null)
      .sort((a, b) => b.score! - a.score! || a.employeeName.localeCompare(b.employeeName))
      .slice(0, 5),
    departments: [...group((r) => r.department ?? 'Unassigned').entries()]
      .map(([name, xs]) => ({
        name,
        kpis: xs.length,
        score: wavg(xs),
        atRisk: xs.filter((r) => r.status === 'at-risk' || r.status === 'missed').length,
      }))
      .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.name.localeCompare(b.name)),
    periods: [...group((r) => r.period ?? 'No period').entries()]
      .map(([period, xs]) => ({ period, kpis: xs.length, score: wavg(xs) }))
      .sort((a, b) => a.period.localeCompare(b.period)),
  };
}
