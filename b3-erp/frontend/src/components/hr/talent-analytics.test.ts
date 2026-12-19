import { talentMetrics } from './talent-analytics';

describe('talentMetrics', () => {
  const now = new Date('2026-12-19T00:00:00Z');
  it('derives headcount, movement, attrition and mixes', () => {
    const m = talentMetrics(
      [
        { status: 'Active', gender: 'Female', joiningDate: '2020-12-19', dateOfBirth: '1990-12-19', departmentId: 'd1' },
        { status: 'Active', gender: 'Male', joiningDate: '2026-06-01', dateOfBirth: '2000-12-19', departmentId: 'd1' },
        { status: 'On Probation', gender: 'Male', joiningDate: '2026-11-01', departmentId: 'd2' },
        { status: 'Resigned', gender: 'Male', joiningDate: '2019-01-01', relievingDate: '2026-03-31', departmentId: 'd2' },
        { status: 'Terminated', joiningDate: '2018-01-01', relievingDate: '2024-01-01' },
      ],
      [
        { status: 'Completed', overallRating: 'Outstanding' },
        { status: 'Manager Review', overallRating: 'Outstanding' },
        { status: 'Completed', overallRating: 'Meets Expectations' },
      ],
      [{ id: 'd1', name: 'Production' }, { id: 'd2', name: 'Stores' }],
      now,
    );
    expect(m.headcount).toBe(3);
    expect(m.probation).toBe(1);
    expect(m.joiners).toBe(2);
    expect(m.leavers).toBe(1);
    // a year ago: the first employee and the one who resigned in March
    expect(m.netGrowth).toBe(50);
    expect(m.attrition).toBe(40);
    expect(m.avgAge).toBe(31);
    expect(m.gender).toEqual([{ label: 'Male', count: 2 }, { label: 'Female', count: 1 }]);
    expect(m.departments).toEqual([{ label: 'Production', count: 2 }, { label: 'Stores', count: 1 }]);
    expect(m.reviewed).toBe(2);
    expect(m.ratings.find((r) => r.label === 'Outstanding')?.count).toBe(1);
  });

  it('handles an empty company', () => {
    const m = talentMetrics([], [], [], now);
    expect(m).toMatchObject({ headcount: 0, attrition: 0, netGrowth: null, avgTenure: null });
  });
});
