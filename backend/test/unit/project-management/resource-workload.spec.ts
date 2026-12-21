import {
  resourceWorkload,
  bandOf,
} from '../../../src/modules/project-management/services/resource-workload';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const a = (
  id: string,
  userId: string,
  projectId: string,
  pct: number,
  start: string | null,
  end: string | null,
  extra: any = {},
) => ({
  id,
  userId,
  projectId,
  projectName: `P ${projectId}`,
  projectStatus: 'active',
  role: 'Engineer',
  allocationPercentage: pct,
  startDate: start,
  endDate: end,
  ...extra,
});

describe('resourceWorkload', () => {
  const assignments = [
    a('r1', 'u1', 'p1', 60, '2026-12-01', '2027-01-31', {
      totalHoursAllocated: 100,
      totalHoursSpent: '40',
    }),
    a('r2', 'u1', 'p2', 50, '2027-01-15', null),
    a('r3', 'u2', 'p1', 40, null, '2026-12-31'),
    a('r4', 'u2', 'p3', 100, '2026-01-01', '2026-12-31', { projectStatus: 'Completed' }),
    a('r5', 'u3', 'p2', 70, '2027-03-01', null),
  ];
  const people = [
    { id: 'u1', name: 'Asha', department: 'Engineering' },
    { id: 'u2', name: 'Ben', department: 'Installation' },
  ];
  const skills = [
    { resourceId: 'u1', skills: ['Welding'] },
    { resourceId: 'r3', skills: ['AutoCAD', 'HVAC'] },
  ];

  it('sums live assignments that overlap the window per person', () => {
    const w = resourceWorkload({
      assignments,
      people,
      skills,
      from: '2026-12-19',
      to: '2027-01-18',
      monthLabels: MONTHS,
    });
    const byId = Object.fromEntries(w.people.map((p) => [p.userId, p]));
    expect(byId.u1.allocation).toBe(110);
    expect(byId.u1.band).toBe('over');
    expect(byId.u1.recommendation).toBe('Double-booked: reduce by 10%');
    expect(byId.u1.activeProjects).toBe(2);
    expect(byId.u1.hoursSpent).toBe(40);
    expect(byId.u2.allocation).toBe(40); // completed project left out
    expect(byId.u2.skills).toEqual(['AutoCAD', 'HVAC']); // skills saved on an assignment row
    expect(byId.u3.name).toBe('u3');
    expect(byId.u3.allocation).toBe(0);
    expect(w.summary).toEqual({
      people: 3,
      over: 1,
      high: 0,
      optimal: 0,
      under: 2,
      averageAllocation: 50,
    });
    expect(w.people.map((p) => p.userId)).toEqual(['u1', 'u2', 'u3']);
  });

  it('forecasts month by month in FTEs against the pool', () => {
    const w = resourceWorkload({
      assignments,
      people,
      skills,
      from: '2026-12-01',
      to: '2027-03-31',
      monthLabels: MONTHS,
    });
    expect(w.forecast.months).toEqual([
      {
        month: 'Dec 2026',
        requiredFte: 1,
        poolFte: 3,
        overbookedFte: 0,
        spareFte: 2,
        peopleBooked: 2,
      },
      {
        month: 'Jan 2027',
        requiredFte: 1.1,
        poolFte: 3,
        overbookedFte: 0.1,
        spareFte: 2,
        peopleBooked: 1,
      },
      {
        month: 'Feb 2027',
        requiredFte: 0.5,
        poolFte: 3,
        overbookedFte: 0,
        spareFte: 2.5,
        peopleBooked: 1,
      },
      {
        month: 'Mar 2027',
        requiredFte: 1.2,
        poolFte: 3,
        overbookedFte: 0,
        spareFte: 1.8,
        peopleBooked: 2,
      },
    ]);
    expect(w.forecast.byDepartment).toEqual([
      { department: 'Engineering', people: 1, firstMonthFte: 0.6, peakFte: 1.1, lastMonthFte: 0.5 },
      { department: 'Unassigned', people: 1, firstMonthFte: 0, peakFte: 0.7, lastMonthFte: 0.7 },
      { department: 'Installation', people: 1, firstMonthFte: 0.4, peakFte: 0.4, lastMonthFte: 0 },
    ]);
  });

  it('accepts Date columns as local days', () => {
    const w = resourceWorkload({
      assignments: [
        a('r1', 'u1', 'p1', 50, new Date(2027, 0, 1) as any, new Date(2027, 0, 31) as any),
      ],
      people,
      skills: [],
      from: '2026-12-01',
      to: '2026-12-31',
      monthLabels: MONTHS,
    });
    expect(w.people[0].allocation).toBe(0);
    expect(w.people[0].assignments[0]).toMatchObject({
      startDate: '2027-01-01',
      endDate: '2027-01-31',
      inWindow: false,
    });
  });

  it('bands utilisation', () => {
    expect([bandOf(101), bandOf(100), bandOf(85), bandOf(60), bandOf(59)]).toEqual([
      'over',
      'high',
      'optimal',
      'optimal',
      'under',
    ]);
  });
});
