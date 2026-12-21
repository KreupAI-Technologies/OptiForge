import {
  latestRatings,
  performanceBand,
  successorFor,
  talentRows,
} from '../../../src/modules/hr/services/talent-insights';

const NOW = new Date('2026-12-20T00:00:00Z');
const asha = {
  id: 'e1',
  employeeCode: 'E1',
  firstName: 'Asha',
  lastName: 'Rao',
  joiningDate: '2020-06-01',
  department: { name: 'Ops' },
  designation: { title: 'Engineer' },
};
const ravi = { id: 'e2', employeeCode: 'E2', fullName: 'Ravi Kumar', joiningDate: null };

describe('talent insights', () => {
  it('bands performance ratings', () => {
    expect(performanceBand(4.2)).toBe('high');
    expect(performanceBand(3)).toBe('medium');
    expect(performanceBand(2.5)).toBe('low');
    expect(performanceBand(null)).toBeNull();
    expect(performanceBand(0)).toBeNull();
  });

  it('keeps the latest completed review rating per employee', () => {
    const m = latestRatings([
      { employeeId: 'e1', status: 'Completed', finalRating: 3, reviewPeriodTo: '2025-03-31' },
      { employeeId: 'e1', status: 'Completed', finalRating: 4.5, reviewPeriodTo: '2026-03-31' },
      { employeeId: 'e1', status: 'Manager Review', finalRating: 1, reviewPeriodTo: '2026-09-30' },
      {
        employeeId: 'e2',
        status: 'Completed',
        finalRating: null,
        managerRating: 2,
        reviewPeriodTo: '2026-03-31',
      },
    ]);
    expect(m.get('e1')).toEqual({ rating: 4.5, period: '2026-03-31' });
    expect(m.get('e2')?.rating).toBe(2);
  });

  it('finds plans naming the employee as successor', () => {
    const plans = [
      {
        id: 'p1',
        recordType: 'plan',
        data: {
          positionTitle: 'Plant Head',
          successors: [{ employeeCode: 'E1', readiness: '1_year' }],
        },
      },
      {
        id: 'p2',
        recordType: 'plan',
        data: {
          positionTitle: 'Ops Lead',
          successors: [{ employeeName: 'asha rao', readiness: 'ready_now' }],
        },
      },
      { id: 't', recordType: 'talent', data: { successors: [{ employeeCode: 'E1' }] } },
    ];
    expect(successorFor(asha, plans)).toEqual([
      { planId: 'p1', position: 'Plant Head', readiness: '1_year' },
      { planId: 'p2', position: 'Ops Lead', readiness: 'ready_now' },
    ]);
  });

  it('places assessed employees on the 9-box', () => {
    const rows = talentRows(
      [asha, ravi],
      [
        {
          id: 'a1',
          recordType: 'talent',
          data: { employeeId: 'e1', potential: 'high', strengths: ['Lean'] },
        },
        { id: 'a2', recordType: 'talent', data: { employeeId: 'e2', potential: 'low' } },
        { id: 'a3', recordType: 'talent', data: { employeeId: 'gone', potential: 'high' } },
      ],
      new Map([['e1', { rating: 4.5, period: '2026-03-31' }]]),
      [],
      NOW,
    );
    expect(rows.map((r) => [r.name, r.performance, r.potential, r.box, r.classification])).toEqual([
      ['Asha Rao', 'high', 'high', 'Star', 'star'],
      ['Ravi Kumar', null, 'low', 'Not reviewed', 'not_reviewed'],
    ]);
    expect(rows[0]).toMatchObject({ yearsInCompany: 6, department: 'Ops', strengths: ['Lean'] });
  });
});
