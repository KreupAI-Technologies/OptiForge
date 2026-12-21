/**
 * Safety KPIs for the HR safety screens.
 *
 * Rates use the OSHA 200,000-hour base over the hours actually worked in the
 * window, taken from attendance (working + overtime hours). When no hours
 * are recorded for a window the rate is null: there is no honest rate to
 * show, so the screen shows "—" rather than a number built on an assumed
 * headcount.
 *
 *   recordable = medical attention or days lost > 0
 *   lost time  = days lost > 0
 *   DART       = days away / restricted / transferred cases; the incident
 *                form records days lost only, so DART equals LTIR until
 *                restricted duty is recorded
 *   severity   = days lost per 200,000 hours
 *   near miss  = type contains "near" (incident form's Near Miss type)
 *
 * Targets are the default policy targets below; trend = percent change vs
 * the previous window of the same length.
 */

export const OSHA_BASE_HOURS = 200_000;

export const SAFETY_TARGETS = {
  trir: 2.0,
  ltir: 0.5,
  dart: 0.8,
  severity: 15,
  nearMissRatio: 10,
  trainingCompletion: 100,
  auditScore: 95,
  incidentsClosed: 90,
} as const;

/** Lower is better for these; higher is better for the rest. */
const LOWER_IS_BETTER = new Set(['trir', 'ltir', 'dart', 'severity']);

export interface KpiIncident {
  incidentDate?: string | null;
  reportedDate?: string | null;
  createdAt?: Date | string | null;
  type?: string | null;
  daysLost?: number | string | null;
  medicalAttention?: boolean | null;
  status?: string | null;
}

export interface KpiTraining {
  recordType?: string | null;
  scheduledDate?: string | null;
  completedDate?: string | null;
  status?: string | null;
}

export interface KpiInspection {
  department?: string | null;
  scheduledDate?: string | null;
  completedDate?: string | null;
  score?: number | string | null;
}

export interface KpiCard {
  value: number | null;
  target: number;
  /** Percent change vs the previous window; null when either side is unknown or zero. */
  trend: number | null;
  status: 'On Track' | 'Improvement Needed' | 'No Data';
}

const toDate = (v: Date | string | null | undefined): Date | null => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const incidentDate = (i: KpiIncident) =>
  toDate(i.incidentDate) ?? toDate(i.reportedDate) ?? toDate(i.createdAt ?? null);

export const isNearMiss = (i: KpiIncident) => (i.type || '').toLowerCase().includes('near');
export const isLostTime = (i: KpiIncident) => (Number(i.daysLost) || 0) > 0;
export const isRecordable = (i: KpiIncident) =>
  !isNearMiss(i) && (isLostTime(i) || i.medicalAttention === true);

const round = (n: number, places = 2) => Math.round(n * 10 ** places) / 10 ** places;

/** Cases per 200,000 hours; null when no hours were worked. */
export function oshaRate(count: number, hours: number): number | null {
  return hours > 0 ? round((count * OSHA_BASE_HOURS) / hours) : null;
}

const within = (d: Date | null, from: Date, to: Date) => !!d && d >= from && d < to;

export interface KpiWindowInput {
  incidents: KpiIncident[];
  trainings: KpiTraining[];
  inspections: KpiInspection[];
  hours: number;
}

/** Raw KPI values for one window. */
export function kpiValues(w: KpiWindowInput): Record<keyof typeof SAFETY_TARGETS, number | null> {
  const recordable = w.incidents.filter(isRecordable).length;
  const lostTime = w.incidents.filter(isLostTime).length;
  const lostDays = w.incidents.reduce((s, i) => s + (Number(i.daysLost) || 0), 0);
  const nearMiss = w.incidents.filter(isNearMiss).length;
  const actual = w.incidents.length - nearMiss;
  const closed = w.incidents.filter((i) => (i.status || '').toLowerCase() === 'closed').length;

  const trainings = w.trainings.filter((t) => (t.recordType || 'training') === 'training');
  const trainingDone = trainings.filter(
    (t) => t.completedDate || (t.status || '').toLowerCase() === 'completed',
  ).length;
  const scored = w.inspections.filter(
    (i) => i.score !== null && i.score !== undefined && i.score !== '',
  );

  return {
    trir: oshaRate(recordable, w.hours),
    ltir: oshaRate(lostTime, w.hours),
    dart: oshaRate(lostTime, w.hours),
    severity: oshaRate(lostDays, w.hours),
    nearMissRatio: actual > 0 ? round(nearMiss / actual, 1) : nearMiss > 0 ? nearMiss : null,
    trainingCompletion: trainings.length
      ? Math.round((trainingDone / trainings.length) * 100)
      : null,
    auditScore: scored.length
      ? Math.round(scored.reduce((s, i) => s + Number(i.score), 0) / scored.length)
      : null,
    incidentsClosed: w.incidents.length ? Math.round((closed / w.incidents.length) * 100) : null,
  };
}

export function kpiCard(
  key: keyof typeof SAFETY_TARGETS,
  value: number | null,
  previous: number | null,
): KpiCard {
  const target = SAFETY_TARGETS[key];
  const trend =
    value !== null && previous !== null && previous !== 0
      ? round(((value - previous) / previous) * 100, 1)
      : null;
  let status: KpiCard['status'] = 'No Data';
  if (value !== null) {
    const ok = LOWER_IS_BETTER.has(key) ? value <= target : value >= target;
    status = ok ? 'On Track' : 'Improvement Needed';
  }
  return { value, target, trend, status };
}

export interface KpiReportInput {
  incidents: KpiIncident[];
  trainings: KpiTraining[];
  inspections: KpiInspection[];
  /** Hours worked per calendar month, keyed YYYY-MM. */
  hoursByMonth: Map<string, number>;
}

export const monthKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/** Hours worked between from (inclusive) and to (exclusive), by whole months touched. */
export function hoursBetween(hoursByMonth: Map<string, number>, from: Date, to: Date): number {
  let total = 0;
  const cursor = new Date(from.getFullYear(), from.getMonth(), 1);
  while (cursor < to) {
    total += hoursByMonth.get(monthKey(cursor)) ?? 0;
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return total;
}

/** KPI cards for the last `months` calendar months (current month included) vs the window before. */
export function safetyKpiReport(input: KpiReportInput, months: number, now: Date = new Date()) {
  const span = Math.max(1, Math.min(months, 60));
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const from = new Date(now.getFullYear(), now.getMonth() - span + 1, 1);
  const prevFrom = new Date(from.getFullYear(), from.getMonth() - span, 1);

  const slice = (a: Date, b: Date): KpiWindowInput => ({
    incidents: input.incidents.filter((i) => within(incidentDate(i), a, b)),
    trainings: input.trainings.filter((t) =>
      within(toDate(t.completedDate) ?? toDate(t.scheduledDate), a, b),
    ),
    inspections: input.inspections.filter((i) =>
      within(toDate(i.completedDate) ?? toDate(i.scheduledDate), a, b),
    ),
    hours: hoursBetween(input.hoursByMonth, a, b),
  });
  const cur = slice(from, to);
  const prev = slice(prevFrom, from);
  const curV = kpiValues(cur);
  const prevV = kpiValues(prev);

  const kpiData = Object.fromEntries(
    (Object.keys(SAFETY_TARGETS) as Array<keyof typeof SAFETY_TARGETS>).map((k) => [
      k,
      kpiCard(k, curV[k], prevV[k]),
    ]),
  ) as Record<keyof typeof SAFETY_TARGETS, KpiCard>;

  const byDept = new Map<string, number[]>();
  for (const ins of cur.inspections) {
    const dept = (ins.department || '').trim();
    if (!dept || ins.score === null || ins.score === undefined || ins.score === '') continue;
    byDept.set(dept, [...(byDept.get(dept) ?? []), Number(ins.score)]);
  }
  const departmentScores = Array.from(byDept.entries())
    .map(([dept, scores]) => ({
      dept,
      score: Math.round(scores.reduce((s, n) => s + n, 0) / scores.length),
      target: SAFETY_TARGETS.auditScore,
    }))
    .sort((a, b) => a.dept.localeCompare(b.dept));

  return {
    months: span,
    from: from.toISOString(),
    to: to.toISOString(),
    hoursWorked: cur.hours,
    kpiData,
    departmentScores,
  };
}

/** Hours worked per month (working + overtime) from attendance rows. */
export async function attendanceHoursByMonth(
  repo: { createQueryBuilder: (alias: string) => any },
  companyId: string,
  from: Date,
): Promise<Map<string, number>> {
  const rows: Array<{ month: string; hours: string | number | null }> = await repo
    .createQueryBuilder('a')
    .select("to_char(a.date, 'YYYY-MM')", 'month')
    .addSelect(
      'COALESCE(SUM(COALESCE(a.workingHours, 0) + COALESCE(a.overtimeHours, 0)), 0)',
      'hours',
    )
    .where('a.companyId = :companyId', { companyId })
    .andWhere('a.date >= :from', { from })
    .groupBy("to_char(a.date, 'YYYY-MM')")
    .getRawMany();
  return new Map(rows.map((r) => [r.month, Number(r.hours) || 0]));
}
