/**
 * Training hours from enrollments (GET /hr/training-enrollments). An
 * enrollment's hours are its program duration when completed, the share of
 * it done (progress %) while ongoing, and nothing when upcoming, rejected or
 * cancelled. Hours count in the month they were completed, else the month
 * the training started.
 */
export interface EnrollmentRow {
  employeeId?: string | null;
  category?: string | null;
  mode?: string | null;
  duration?: number | string | null;
  progress?: number | null;
  status?: string | null;
  startDate?: string | null;
  completedAt?: string | null;
}

export type TrainingRange = 'Last 6 Months' | 'Year to Date';

export interface MonthHours {
  month: string;
  technical: number;
  softSkills: number;
  compliance: number;
  other: number;
}

export interface TrainingHoursReport {
  months: MonthHours[];
  byMode: { name: string; value: number }[];
  totalHours: number;
  previousTotalHours: number;
  employees: number;
  avgPerEmployee: number;
  peakMonth: { month: string; hours: number } | null;
  topMode: { name: string; share: number } | null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function enrollmentHours(r: EnrollmentRow): number {
  const duration = Number(r.duration) || 0;
  const status = (r.status || '').toLowerCase();
  if (status === 'completed') return duration;
  if (status === 'ongoing' || status === 'in_progress' || status === 'in progress') {
    return (duration * Math.min(100, Math.max(0, Number(r.progress) || 0))) / 100;
  }
  return 0;
}

export function categoryBucket(category?: string | null): keyof Omit<MonthHours, 'month'> {
  const c = (category || '').toLowerCase();
  if (/complian|safety|regulat|statutory|posh/.test(c)) return 'compliance';
  if (/soft|leader|communicat|behaviou?r|management/.test(c)) return 'softSkills';
  if (/tech|engineer|it\b|software|machine|production|quality|skill/.test(c)) return 'technical';
  return 'other';
}

function monthStart(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

/** First month of the range and the number of months in it. */
export function rangeMonths(range: TrainingRange, today: Date): { start: Date; count: number } {
  if (range === 'Year to Date') return { start: new Date(today.getFullYear(), 0, 1), count: today.getMonth() + 1 };
  return { start: new Date(today.getFullYear(), today.getMonth() - 5, 1), count: 6 };
}

export function trainingHoursReport(rows: EnrollmentRow[], range: TrainingRange, today = new Date()): TrainingHoursReport {
  const { start, count } = rangeMonths(range, today);
  const end = new Date(start.getFullYear(), start.getMonth() + count, 1);
  const prevStart = new Date(start.getFullYear(), start.getMonth() - count, 1);
  const months: MonthHours[] = Array.from({ length: count }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
    return { month: `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`, technical: 0, softSkills: 0, compliance: 0, other: 0 };
  });
  const byMode = new Map<string, number>();
  const people = new Set<string>();
  let total = 0;
  let previous = 0;
  for (const r of rows) {
    const hours = enrollmentHours(r);
    const when = r.completedAt || r.startDate;
    if (!hours || !when) continue;
    const at = monthStart(new Date(when));
    if (Number.isNaN(at.getTime())) continue;
    if (at >= prevStart && at < start) {
      previous += hours;
      continue;
    }
    if (at < start || at >= end) continue;
    const idx = (at.getFullYear() - start.getFullYear()) * 12 + at.getMonth() - start.getMonth();
    months[idx][categoryBucket(r.category)] += hours;
    const mode = (r.mode || 'Unspecified').trim() || 'Unspecified';
    byMode.set(mode, (byMode.get(mode) ?? 0) + hours);
    if (r.employeeId) people.add(r.employeeId);
    total += hours;
  }
  const round = (n: number) => Math.round(n * 10) / 10;
  for (const m of months) {
    m.technical = round(m.technical);
    m.softSkills = round(m.softSkills);
    m.compliance = round(m.compliance);
    m.other = round(m.other);
  }
  const monthTotals = months.map((m) => ({ month: m.month, hours: round(m.technical + m.softSkills + m.compliance + m.other) }));
  const peak = monthTotals.reduce<{ month: string; hours: number } | null>((best, m) => (m.hours > (best?.hours ?? 0) ? m : best), null);
  const modes = [...byMode.entries()].map(([name, value]) => ({ name, value: round(value) })).sort((a, b) => b.value - a.value);
  return {
    months,
    byMode: modes,
    totalHours: round(total),
    previousTotalHours: round(previous),
    employees: people.size,
    avgPerEmployee: people.size ? round(total / people.size) : 0,
    peakMonth: peak,
    topMode: modes.length && total ? { name: modes[0].name, share: Math.round((modes[0].value / total) * 100) } : null,
  };
}
