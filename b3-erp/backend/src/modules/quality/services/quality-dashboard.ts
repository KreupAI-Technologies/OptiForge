/**
 * Quality control dashboard read model (inspections + inspection_results).
 *
 * Window = inspections finished (completedAt, else actualEndTime, else
 * createdAt) in the last N hours; the previous window of the same length
 * gives the trend arrows.
 *
 * Metrics (each null when the window has nothing to measure):
 * - inspection pass rate = Passed / decided (Passed + Failed + Conditionally Accepted)
 * - first pass yield     = accepted qty / inspected lot qty, minus rework
 * - defect rate          = defects found / sample size
 * - scrap rate           = scrap qty / lot qty
 * - Cpk                  = mean Cpk of numeric results that carry spec limits
 *                          (computed from the readings when not stored)
 * SPC = readings of one parameter (numericValue) in time order; Pareto =
 * defect types from results with a defect.
 */

export interface DashInspection {
  id: string;
  inspectionNumber?: string | null;
  itemCode?: string | null;
  itemName?: string | null;
  batchNumber?: string | null;
  lotNumber?: string | null;
  status?: string | null;
  result?: string | null;
  lotQuantity?: number | string | null;
  sampleSize?: number | string | null;
  acceptedQuantity?: number | string | null;
  reworkQuantity?: number | string | null;
  scrapQuantity?: number | string | null;
  totalDefects?: number | string | null;
  inspectedByName?: string | null;
  completedAt?: Date | string | null;
  actualEndTime?: Date | string | null;
  createdAt?: Date | string | null;
}

export interface DashResult {
  id: string;
  inspectionId: string;
  parameterCode?: string | null;
  parameterName?: string | null;
  numericValue?: number | string | null;
  lowerSpecLimit?: number | string | null;
  upperSpecLimit?: number | string | null;
  hasDefect?: boolean | null;
  defectType?: string | null;
  defectDescription?: string | null;
  defectCount?: number | string | null;
  cpk?: number | string | null;
  measurementTime?: Date | string | null;
  createdAt?: Date | string | null;
}

export interface QualityMetricCard {
  id: string;
  name: string;
  value: number | null;
  target: number;
  unit: string;
  higherIsBetter: boolean;
  previous: number | null;
  trend: 'up' | 'down' | 'stable';
  status: 'good' | 'warning' | 'critical' | 'unknown';
}

export const QUALITY_TARGETS = {
  passRate: 98,
  firstPassYield: 95,
  defectRate: 1.5,
  scrapRate: 2,
  cpk: 1.33,
};

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : null;
};
const toDate = (v: Date | string | null | undefined): Date | null => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const round = (n: number, p = 2) => Math.round(n * 10 ** p) / 10 ** p;

export const finishedAt = (i: DashInspection) =>
  toDate(i.completedAt) ?? toDate(i.actualEndTime) ?? toDate(i.createdAt);

/** Defect type, else the recorded description, else 'Unspecified'. */
const defectLabel = (r: DashResult) =>
  (r.defectType || r.defectDescription || '').trim() || 'Unspecified';

const DECIDED = new Set(['Passed', 'Failed', 'Conditionally Accepted']);

/** Cpk from readings and spec limits; null without both limits or with no spread. */
export function cpkOf(values: number[], lsl: number | null, usl: number | null): number | null {
  if (values.length < 2 || lsl === null || usl === null) return null;
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / (values.length - 1));
  if (sd === 0) return null;
  return round(Math.min(usl - mean, mean - lsl) / (3 * sd));
}

export function windowMetrics(inspections: DashInspection[], results: DashResult[]) {
  const decided = inspections.filter((i) => DECIDED.has(i.result ?? ''));
  const passed = decided.filter((i) => i.result === 'Passed').length;

  let lot = 0;
  let accepted = 0;
  let rework = 0;
  let scrap = 0;
  let sample = 0;
  let defects = 0;
  for (const i of inspections) {
    const l = num(i.lotQuantity) ?? 0;
    lot += l;
    accepted += num(i.acceptedQuantity) ?? 0;
    rework += num(i.reworkQuantity) ?? 0;
    scrap += num(i.scrapQuantity) ?? 0;
    sample += num(i.sampleSize) ?? 0;
    defects += num(i.totalDefects) ?? 0;
  }

  // Cpk per parameter, from stored values or from the readings.
  const byParam = new Map<string, DashResult[]>();
  for (const r of results) {
    const key = r.parameterCode || r.parameterName || '';
    if (!key) continue;
    byParam.set(key, [...(byParam.get(key) ?? []), r]);
  }
  const cpks: number[] = [];
  for (const rows of byParam.values()) {
    const stored = rows.map((r) => num(r.cpk)).filter((v): v is number => v !== null);
    if (stored.length) {
      cpks.push(stored.reduce((s, v) => s + v, 0) / stored.length);
      continue;
    }
    const values = rows.map((r) => num(r.numericValue)).filter((v): v is number => v !== null);
    const lsl = rows.map((r) => num(r.lowerSpecLimit)).find((v) => v !== null) ?? null;
    const usl = rows.map((r) => num(r.upperSpecLimit)).find((v) => v !== null) ?? null;
    const c = cpkOf(values, lsl, usl);
    if (c !== null) cpks.push(c);
  }

  return {
    inspections: inspections.length,
    passRate: decided.length ? round((passed / decided.length) * 100, 1) : null,
    firstPassYield: lot > 0 ? round((Math.max(0, accepted - rework) / lot) * 100, 1) : null,
    defectRate: sample > 0 ? round((defects / sample) * 100, 2) : null,
    scrapRate: lot > 0 ? round((scrap / lot) * 100, 2) : null,
    cpk: cpks.length ? round(cpks.reduce((s, v) => s + v, 0) / cpks.length) : null,
  };
}

function card(
  id: keyof typeof QUALITY_TARGETS,
  name: string,
  unit: string,
  higherIsBetter: boolean,
  value: number | null,
  previous: number | null,
): QualityMetricCard {
  const target = QUALITY_TARGETS[id];
  let status: QualityMetricCard['status'] = 'unknown';
  if (value !== null) {
    const meets = higherIsBetter ? value >= target : value <= target;
    const near = higherIsBetter ? value >= target * 0.95 : value <= target * 1.25;
    status = meets ? 'good' : near ? 'warning' : 'critical';
  }
  const trend: QualityMetricCard['trend'] =
    value === null || previous === null || Math.abs(value - previous) < 1e-9
      ? 'stable'
      : value > previous
        ? 'up'
        : 'down';
  return { id, name, value, target, unit, higherIsBetter, previous, trend, status };
}

export function qualityDashboard(
  inspections: DashInspection[],
  results: DashResult[],
  hours: number,
  parameter: string | undefined,
  now: Date = new Date(),
) {
  const span = Math.max(1, hours) * 3_600_000;
  const from = new Date(now.getTime() - span);
  const prevFrom = new Date(from.getTime() - span);
  const inRange = (d: Date | null, a: Date, b: Date) => !!d && d >= a && d <= b;
  const cur = inspections.filter((i) => inRange(finishedAt(i), from, now));
  const prev = inspections.filter((i) => inRange(finishedAt(i), prevFrom, from));
  const curIds = new Set(cur.map((i) => i.id));
  const prevIds = new Set(prev.map((i) => i.id));
  const curResults = results.filter((r) => curIds.has(r.inspectionId));
  const prevResults = results.filter((r) => prevIds.has(r.inspectionId));
  const m = windowMetrics(cur, curResults);
  const p = windowMetrics(prev, prevResults);

  const metrics = [
    card('passRate', 'Inspection Pass Rate', '%', true, m.passRate, p.passRate),
    card('firstPassYield', 'First Pass Yield', '%', true, m.firstPassYield, p.firstPassYield),
    card('defectRate', 'Defect Rate', '%', false, m.defectRate, p.defectRate),
    card('scrapRate', 'Scrap Rate', '%', false, m.scrapRate, p.scrapRate),
    card('cpk', 'Cpk Index', '', true, m.cpk, p.cpk),
  ];

  // SPC: parameters with numeric readings in the window.
  const numeric = curResults.filter(
    (r) => num(r.numericValue) !== null && (r.parameterCode || r.parameterName),
  );
  const paramCounts = new Map<string, { code: string; name: string; readings: number }>();
  for (const r of numeric) {
    const code = (r.parameterCode || r.parameterName) as string;
    const entry = paramCounts.get(code) ?? { code, name: r.parameterName || code, readings: 0 };
    entry.readings += 1;
    paramCounts.set(code, entry);
  }
  const parameters = Array.from(paramCounts.values()).sort((a, b) => b.readings - a.readings);
  const selected = parameter && paramCounts.has(parameter) ? parameter : parameters[0]?.code;
  const series = numeric
    .filter((r) => (r.parameterCode || r.parameterName) === selected)
    .map((r) => ({ r, at: toDate(r.measurementTime) ?? toDate(r.createdAt) ?? now }))
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const spc = series.map(({ r, at }, i) => ({
    id: r.id,
    timestamp: at.toISOString(),
    value: num(r.numericValue) as number,
    sampleNumber: i + 1,
  }));
  const specLimits = {
    lsl: series.map(({ r }) => num(r.lowerSpecLimit)).find((v) => v !== null) ?? null,
    usl: series.map(({ r }) => num(r.upperSpecLimit)).find((v) => v !== null) ?? null,
  };

  // Pareto of defect types.
  const defectCounts = new Map<string, number>();
  for (const r of curResults) {
    if (!r.hasDefect && !r.defectType) continue;
    const key = defectLabel(r);
    defectCounts.set(key, (defectCounts.get(key) ?? 0) + Math.max(1, num(r.defectCount) ?? 1));
  }
  const defectTotal = Array.from(defectCounts.values()).reduce((s, v) => s + v, 0);
  let cumulative = 0;
  const pareto = Array.from(defectCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([category, count]) => {
      cumulative += (count / defectTotal) * 100;
      return {
        category,
        count,
        percentage: round((count / defectTotal) * 100, 1),
        cumulative: round(cumulative, 1),
      };
    });

  // Latest inspections with their numeric readings.
  const resultsBy = new Map<string, DashResult[]>();
  for (const r of curResults)
    resultsBy.set(r.inspectionId, [...(resultsBy.get(r.inspectionId) ?? []), r]);
  const recent = cur
    .slice()
    .sort((a, b) => (finishedAt(b)?.getTime() ?? 0) - (finishedAt(a)?.getTime() ?? 0))
    .slice(0, 25)
    .map((i) => {
      const rows = resultsBy.get(i.id) ?? [];
      const status: 'pass' | 'fail' | 'hold' =
        i.result === 'Passed' ? 'pass' : i.result === 'Failed' ? 'fail' : 'hold';
      return {
        id: i.id,
        inspectionNumber: i.inspectionNumber ?? '',
        partNumber: i.itemCode || i.itemName || '—',
        batchId: i.batchNumber || i.lotNumber || '—',
        inspector: i.inspectedByName || '—',
        timestamp: (finishedAt(i) ?? now).toISOString(),
        status,
        defects: [...new Set(rows.filter((r) => r.hasDefect || r.defectType).map(defectLabel))],
        measurements: rows
          .filter(
            (r) =>
              num(r.numericValue) !== null &&
              num(r.lowerSpecLimit) !== null &&
              num(r.upperSpecLimit) !== null,
          )
          .map((r) => ({
            name: r.parameterName || r.parameterCode || '',
            value: num(r.numericValue) as number,
            spec: { min: num(r.lowerSpecLimit) as number, max: num(r.upperSpecLimit) as number },
          })),
      };
    });

  return {
    hours,
    from: from.toISOString(),
    to: now.toISOString(),
    inspectionCount: m.inspections,
    metrics,
    spc: { parameters, parameter: selected ?? null, points: spc, specLimits },
    pareto,
    inspections: recent,
  };
}
