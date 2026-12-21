import { dayStatistics, monthSummary } from '../../../src/modules/hr/services/attendance-stats';

describe('attendance stats', () => {
  it('counts today, treating unmarked active employees as absent', () => {
    const s = dayStatistics(
      [
        { employeeId: 'a', status: 'Present' },
        { employeeId: 'b', status: 'Late', lateBy: 12 },
        { employeeId: 'c', status: 'On Leave' },
        { employeeId: 'd', status: 'Absent' },
      ],
      6,
    );
    expect(s).toEqual({
      total: 6,
      totalEmployees: 6,
      present: 2,
      absent: 3,
      late: 1,
      onLeave: 1,
      workFromHome: 0,
      markedAbsent: 1,
      notMarked: 2,
    });
  });

  it('summarises a month', () => {
    const m = monthSummary([
      { employeeId: 'a', status: 'Present', workingHours: '8.5', overtimeHours: 1 },
      { employeeId: 'a', status: 'Late', workingHours: 7, lateBy: 20 },
      { employeeId: 'a', status: 'Half Day', workingHours: 4 },
      { employeeId: 'a', status: 'On Leave' },
      { employeeId: 'a', status: 'Week Off' },
    ]);
    expect(m).toMatchObject({
      presentDays: 2,
      halfDays: 1,
      lateDays: 1,
      leaveDays: 1,
      holidays: 1,
      absentDays: 0,
      totalWorkingHours: 19.5,
      overtimeHours: 1,
      recordedDays: 5,
    });
  });
});
