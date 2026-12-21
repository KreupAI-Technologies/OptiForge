/**
 * Day and month attendance figures from hr_attendance rows. Statuses are the
 * entity's ('Present', 'Late', 'Half Day', 'On Leave', ...).
 */
export interface AttendanceRowLite {
  employeeId: string;
  status: string;
  workingHours?: number | string | null;
  overtimeHours?: number | string | null;
  lateBy?: number | null;
}

const PRESENTISH = new Set(['Present', 'Late', 'Half Day', 'On Duty', 'Work From Home']);
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Today's counts. Employees with no row today count as absent (not yet marked). */
export function dayStatistics(rows: AttendanceRowLite[], activeEmployees: number) {
  const byEmployee = new Map(rows.map((r) => [r.employeeId, r]));
  let present = 0;
  let late = 0;
  let onLeave = 0;
  let markedAbsent = 0;
  let workFromHome = 0;
  for (const r of byEmployee.values()) {
    if (PRESENTISH.has(r.status)) present += 1;
    if (r.status === 'Late' || num(r.lateBy) > 0) late += 1;
    if (r.status === 'On Leave') onLeave += 1;
    if (r.status === 'Absent') markedAbsent += 1;
    if (r.status === 'Work From Home') workFromHome += 1;
  }
  const total = Math.max(activeEmployees, byEmployee.size);
  const offToday = [...byEmployee.values()].filter(
    (r) => r.status === 'Holiday' || r.status === 'Week Off',
  ).length;
  const absent = Math.max(0, total - present - onLeave - offToday);
  return {
    total,
    totalEmployees: total,
    present,
    absent,
    late,
    onLeave,
    workFromHome,
    markedAbsent,
    notMarked: Math.max(0, total - byEmployee.size),
  };
}

/** One employee's month. */
export function monthSummary(rows: AttendanceRowLite[]) {
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const workedHours = rows.reduce((s, r) => s + num(r.workingHours), 0);
  return {
    presentDays: count('Present') + count('Late') + count('On Duty') + count('Work From Home'),
    absentDays: count('Absent'),
    halfDays: count('Half Day'),
    lateDays: rows.filter((r) => r.status === 'Late' || num(r.lateBy) > 0).length,
    leaveDays: count('On Leave'),
    holidays: count('Holiday') + count('Week Off'),
    totalWorkingHours: Math.round(workedHours * 100) / 100,
    overtimeHours: Math.round(rows.reduce((s, r) => s + num(r.overtimeHours), 0) * 100) / 100,
    recordedDays: rows.length,
  };
}
