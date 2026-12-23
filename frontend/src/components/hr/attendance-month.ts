import type { Attendance } from '@/services/attendance.service';

/**
 * One employee's attendance for a month, from their attendance rows.
 * Holidays and weekly offs are not working days. Attended = present, late,
 * work from home or half day (half counts 0.5 toward the attendance rate).
 */
export type DayStatus = 'present' | 'absent' | 'half_day' | 'leave' | 'holiday';

export function dayStatus(status: string | undefined): DayStatus {
  switch (String(status ?? '').toUpperCase()) {
    case 'ABSENT':
      return 'absent';
    case 'HALF_DAY':
      return 'half_day';
    case 'ON_LEAVE':
      return 'leave';
    case 'HOLIDAY':
    case 'WEEKEND':
      return 'holiday';
    default:
      return 'present';
  }
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function inMonth(rows: Attendance[], month: string): Attendance[] {
  return rows.filter((r) => ymd(new Date(r.date)).startsWith(month)).sort((a, b) => +new Date(a.date) - +new Date(b.date));
}

const isLate = (r: Attendance) => (r.lateByMinutes ?? 0) > 0 || String(r.status).toUpperCase() === 'LATE';
const r1 = (n: number) => Math.round(n * 10) / 10;

export function monthSummary(rows: Attendance[]) {
  const count = (s: DayStatus) => rows.filter((r) => dayStatus(r.status) === s).length;
  const present = count('present');
  const half = count('half_day');
  const workingDays = rows.length - count('holiday');
  const attended = rows.filter((r) => ['present', 'half_day'].includes(dayStatus(r.status)));
  const late = attended.filter(isLate);
  const early = attended.filter((r) => (r.earlyLeavingMinutes ?? 0) > 0);
  const totalHours = rows.reduce((s, r) => s + (r.totalHours ?? 0), 0);
  const perfect = attended.filter((r) => dayStatus(r.status) === 'present' && !isLate(r) && !(r.earlyLeavingMinutes ?? 0));

  const locations = new Map<string, number>();
  for (const r of attended) {
    const loc = r.location?.trim() || 'Not recorded';
    locations.set(loc, (locations.get(loc) ?? 0) + 1);
  }

  // Runs of consecutive late attended days (2 or more).
  const lateRuns: string[][] = [];
  let run: string[] = [];
  for (const r of attended) {
    if (isLate(r)) run.push(ymd(new Date(r.date)));
    else {
      if (run.length > 1) lateRuns.push(run);
      run = [];
    }
  }
  if (run.length > 1) lateRuns.push(run);

  return {
    workingDays,
    presentDays: present,
    halfDays: half,
    absentDays: count('absent'),
    leaveDays: count('leave'),
    holidays: count('holiday'),
    attendancePct: workingDays ? r1(((present + half * 0.5) / workingDays) * 100) : null,
    totalHours: r1(totalHours),
    overtimeHours: r1(rows.reduce((s, r) => s + (r.overtimeHours ?? 0), 0)),
    avgHoursPerDay: attended.length ? r1(totalHours / attended.length) : null,
    lateCount: late.length,
    earlyLeaveCount: early.length,
    onTimeCount: attended.length - late.length,
    punctualityPct: attended.length ? r1(((attended.length - late.length) / attended.length) * 100) : null,
    perfectDays: perfect.length,
    locations: [...locations.entries()]
      .map(([location, days]) => ({ location, days, pct: r1((days / (attended.length || 1)) * 100) }))
      .sort((a, b) => b.days - a.days || (a.location ?? '').localeCompare(b.location ?? '')),
    lateRuns,
    earlyLeaveDates: early.map((r) => ymd(new Date(r.date))),
    absentDates: rows.filter((r) => dayStatus(r.status) === 'absent').map((r) => ymd(new Date(r.date))),
  };
}
