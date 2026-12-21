import {
  hoursBetween,
  kpiCard,
  kpiValues,
  oshaRate,
  safetyKpiReport,
} from '../../../src/modules/hr/services/safety-kpi';

describe('safety KPIs', () => {
  it('uses real hours for OSHA rates and refuses a rate without hours', () => {
    expect(oshaRate(2, 100_000)).toBe(4);
    expect(oshaRate(2, 0)).toBeNull();
  });

  it('computes values for a window', () => {
    const v = kpiValues({
      incidents: [
        { type: 'Injury', daysLost: 3, status: 'Closed' },
        { type: 'Injury', medicalAttention: true, status: 'Open' },
        { type: 'Near Miss', status: 'Closed' },
      ],
      trainings: [{ completedDate: '2026-12-01' }, { status: 'Scheduled' }],
      inspections: [{ score: 90 }, { score: 80 }, { score: null }],
      hours: 200_000,
    });
    expect(v).toMatchObject({
      trir: 2,
      ltir: 1,
      dart: 1,
      severity: 3,
      nearMissRatio: 0.5,
      trainingCompletion: 50,
      auditScore: 85,
      incidentsClosed: 67,
    });
  });

  it('marks status against targets in the right direction and handles missing data', () => {
    expect(kpiCard('trir', 1.5, 2).status).toBe('On Track');
    expect(kpiCard('trir', 1.5, 2).trend).toBe(-25);
    expect(kpiCard('auditScore', 80, null)).toMatchObject({
      status: 'Improvement Needed',
      trend: null,
    });
    expect(kpiCard('ltir', null, 1)).toMatchObject({ status: 'No Data', value: null });
  });

  it('sums hours by month across a window', () => {
    const m = new Map([
      ['2026-11', 1000],
      ['2026-12', 500],
      ['2026-10', 7],
    ]);
    expect(hoursBetween(m, new Date(2026, 10, 1), new Date(2027, 0, 1))).toBe(1500);
  });

  it('compares the window with the one before and groups department scores', () => {
    const now = new Date(2026, 11, 19);
    const r = safetyKpiReport(
      {
        incidents: [
          { incidentDate: '2026-12-05', type: 'Injury', daysLost: 1 },
          { incidentDate: '2026-11-05', type: 'Injury', daysLost: 1 },
          { incidentDate: '2026-10-05', type: 'Injury', daysLost: 1 },
        ],
        trainings: [],
        inspections: [{ department: 'Welding', completedDate: '2026-12-02', score: 90 }],
        hoursByMonth: new Map([
          ['2026-12', 100_000],
          ['2026-11', 100_000],
          ['2026-10', 100_000],
          ['2026-09', 100_000],
        ]),
      },
      2,
      now,
    );
    expect(r.hoursWorked).toBe(200_000);
    expect(r.kpiData.ltir).toMatchObject({ value: 2, trend: 100 });
    expect(r.kpiData.trainingCompletion.status).toBe('No Data');
    expect(r.departmentScores).toEqual([{ dept: 'Welding', score: 90, target: 95 }]);
  });
});
