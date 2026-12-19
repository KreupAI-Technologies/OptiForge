import { inMonth, monthSummary } from './attendance-month';

const row = (date: string, status: string, extra: Record<string, unknown> = {}) =>
  ({ id: date, employeeId: 'e', date: new Date(`${date}T00:00:00`), status, totalHours: 0, overtimeHours: 0, checkInMethod: 'MANUAL', createdAt: new Date(), updatedAt: new Date(), ...extra }) as any;

describe('attendance month', () => {
  const rows = [
    row('2026-11-30', 'PRESENT', { totalHours: 8 }),
    row('2026-12-01', 'PRESENT', { totalHours: 9, overtimeHours: 1, location: 'Plant A' }),
    row('2026-12-02', 'LATE', { totalHours: 8, lateByMinutes: 20, location: 'Plant A' }),
    row('2026-12-03', 'PRESENT', { totalHours: 8, lateByMinutes: 5, location: 'Head office' }),
    row('2026-12-04', 'HALF_DAY', { totalHours: 4, earlyLeavingMinutes: 240, location: 'Plant A' }),
    row('2026-12-05', 'WEEKEND'),
    row('2026-12-07', 'ABSENT'),
    row('2026-12-08', 'ON_LEAVE'),
  ];
  const dec = inMonth(rows, '2026-12');

  it('keeps only the month', () => {
    expect(dec).toHaveLength(7);
  });

  it('summarises the month', () => {
    const s = monthSummary(dec);
    expect(s).toMatchObject({
      workingDays: 6,
      presentDays: 3,
      halfDays: 1,
      absentDays: 1,
      leaveDays: 1,
      holidays: 1,
      attendancePct: 58.3,
      totalHours: 29,
      overtimeHours: 1,
      avgHoursPerDay: 7.3,
      lateCount: 2,
      earlyLeaveCount: 1,
      onTimeCount: 2,
      punctualityPct: 50,
      perfectDays: 1,
    });
    expect(s.locations).toEqual([
      { location: 'Plant A', days: 3, pct: 75 },
      { location: 'Head office', days: 1, pct: 25 },
    ]);
    expect(s.lateRuns).toEqual([['2026-12-02', '2026-12-03']]);
    expect(s.earlyLeaveDates).toEqual(['2026-12-04']);
    expect(s.absentDates).toEqual(['2026-12-07']);
  });

  it('has no rates without working days', () => {
    expect(monthSummary([])).toMatchObject({ attendancePct: null, punctualityPct: null, avgHoursPerDay: null });
  });
});
