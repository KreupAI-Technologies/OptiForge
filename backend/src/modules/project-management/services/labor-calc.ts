/**
 * Project labour entry arithmetic and CSV-row checks. Totals are always
 * computed here, never taken from the client.
 */

export const LABOR_CATEGORIES = [
  'Skilled',
  'Semi-Skilled',
  'Unskilled',
  'Supervisor',
  'Engineer',
] as const;
export const LABOR_SHIFTS = ['Day', 'Night', 'General'] as const;

export interface LaborInputs {
  workersDeployed: number;
  hoursWorked: number;
  overtimeHours: number;
  plannedManhours: number;
  hourlyRate: number;
  overtimeRate: number;
}

export interface LaborTotals {
  totalManhours: number;
  variance: number;
  totalCost: number;
  efficiency: number;
}

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const round = (n: number, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp;

/**
 * hoursWorked / overtimeHours are per worker for the day:
 *   manhours = workers x (regular + overtime)
 *   cost     = workers x (regular x rate + overtime x OT rate)
 *   variance = manhours - planned (positive = over plan)
 *   efficiency = planned / actual x 100 (0 when either is missing)
 */
export function laborTotals(input: Partial<LaborInputs>): LaborTotals {
  const workers = num(input.workersDeployed);
  const regular = num(input.hoursWorked);
  const overtime = num(input.overtimeHours);
  const planned = num(input.plannedManhours);
  const totalManhours = round(workers * (regular + overtime));
  const totalCost = round(
    workers * (regular * num(input.hourlyRate) + overtime * num(input.overtimeRate)),
  );
  return {
    totalManhours,
    variance: round(totalManhours - planned),
    totalCost,
    efficiency: planned > 0 && totalManhours > 0 ? round((planned / totalManhours) * 100, 1) : 0,
  };
}

/** Problems with one entry; empty when it can be saved. */
export function laborEntryProblems(e: Record<string, unknown>): string[] {
  const problems: string[] = [];
  const date = String(e.date ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T00:00:00Z`).getTime())) {
    problems.push('date must be YYYY-MM-DD');
  }
  if (!String(e.projectId ?? '').trim()) problems.push('project is required');
  if (!String(e.workPackage ?? '').trim()) problems.push('work package is required');
  const workers = Number(e.workersDeployed);
  if (!Number.isInteger(workers) || workers <= 0)
    problems.push('workers must be a whole number above 0');
  const hours = Number(e.hoursWorked);
  if (!Number.isFinite(hours) || hours < 0 || hours > 24)
    problems.push('hours worked must be 0-24');
  const ot = Number(e.overtimeHours ?? 0);
  if (!Number.isFinite(ot) || ot < 0 || hours + ot > 24)
    problems.push('overtime must be 0 or more, and hours + overtime at most 24');
  for (const k of ['plannedManhours', 'hourlyRate', 'overtimeRate'] as const) {
    const v = Number(e[k] ?? 0);
    if (!Number.isFinite(v) || v < 0) problems.push(`${k} must be 0 or more`);
  }
  if (
    e.laborCategory &&
    !(LABOR_CATEGORIES as readonly string[]).includes(String(e.laborCategory))
  ) {
    problems.push(`category must be one of ${LABOR_CATEGORIES.join(', ')}`);
  }
  if (e.shift && !(LABOR_SHIFTS as readonly string[]).includes(String(e.shift))) {
    problems.push(`shift must be one of ${LABOR_SHIFTS.join(', ')}`);
  }
  return problems;
}

/** Spreadsheet header (any case, spaces/underscores ignored) -> entry field. */
const HEADER_FIELDS: Record<string, string> = {
  date: 'date',
  project: 'project',
  projectcode: 'project',
  projectid: 'project',
  workpackage: 'workPackage',
  category: 'laborCategory',
  laborcategory: 'laborCategory',
  labourcategory: 'laborCategory',
  workers: 'workersDeployed',
  workersdeployed: 'workersDeployed',
  hours: 'hoursWorked',
  hoursworked: 'hoursWorked',
  overtime: 'overtimeHours',
  overtimehours: 'overtimeHours',
  plannedmanhours: 'plannedManhours',
  planned: 'plannedManhours',
  hourlyrate: 'hourlyRate',
  rate: 'hourlyRate',
  overtimerate: 'overtimeRate',
  otrate: 'overtimeRate',
  shift: 'shift',
  supervisor: 'supervisor',
  description: 'workDescription',
  workdescription: 'workDescription',
  remarks: 'remarks',
};

/** Maps a CSV row (header -> text) to entry fields; unknown columns are ignored. */
export function laborRowFields(row: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [header, value] of Object.entries(row)) {
    const field = HEADER_FIELDS[header.toLowerCase().replace(/[\s_\-()]/g, '')];
    if (field && value !== undefined && value !== null && String(value).trim() !== '') {
      out[field] = String(value).trim();
    }
  }
  return out;
}
