import {
  employedAt,
  hiringStats,
  promotionStats,
  trainingStats,
  trendOf,
} from '../../../src/modules/hr/services/diversity-calc';

describe('diversity calc', () => {
  it('reports share trends in percentage points', () => {
    expect(trendOf(40, 35.5)).toEqual({ trend: 'up', trendValue: 4.5 });
    expect(trendOf(30, 32)).toEqual({ trend: 'down', trendValue: 2 });
    expect(trendOf(30, null)).toEqual({ trend: 'stable', trendValue: 0 });
  });

  it('finds who was employed at a date', () => {
    const at = new Date('2025-12-19');
    const people = [
      { id: 'a', joiningDate: '2020-01-01' },
      { id: 'b', joiningDate: '2026-02-01' },
      { id: 'c', joiningDate: '2019-01-01', relievingDate: '2026-03-01', isExited: true },
      { id: 'd', joiningDate: '2019-01-01', relievingDate: '2025-03-01', isExited: true },
      { id: 'e', joiningDate: '2019-01-01', isExited: true },
    ];
    expect(employedAt(people, at).map((p) => p.id)).toEqual(['a', 'c']);
  });

  it('counts approved promotions in the window by sex', () => {
    const sex = new Map([
      ['E1', 'female' as const],
      ['E2', 'male' as const],
    ]);
    const r = promotionStats(
      [
        {
          employeeCode: 'E1',
          type: 'promotion',
          status: 'implemented',
          effectiveDate: '2026-06-01',
        },
        { employeeCode: 'E2', type: 'both', status: 'approved', effectiveDate: '2026-07-01' },
        { employeeCode: 'E2', type: 'promotion', status: 'pending', effectiveDate: '2026-07-01' },
        { employeeCode: 'E2', type: 'transfer', status: 'approved', effectiveDate: '2026-07-01' },
        { employeeCode: 'E1', type: 'promotion', status: 'approved', effectiveDate: '2024-01-01' },
      ],
      sex,
      new Date('2025-12-19'),
    );
    expect(r).toEqual({
      totalPromotions: 2,
      malePromoted: 1,
      femalePromoted: 1,
      malePromotionRate: 50,
      femalePromotionRate: 50,
    });
  });

  it('sums completed training hours and diversity completions', () => {
    const sex = new Map([
      ['f', 'female' as const],
      ['m', 'male' as const],
    ]);
    const r = trainingStats(
      [
        { employeeId: 'f', status: 'completed', duration: 8, programTitle: 'POSH Awareness' },
        { employeeId: 'm', status: 'completed', duration: '4', category: 'Technical' },
        { employeeId: 'm', status: 'in-progress', duration: 10 },
        { employeeId: 'x', status: 'completed', duration: 99 },
      ],
      sex,
      1,
      1,
    );
    expect(r).toMatchObject({
      totalTrainingHours: 12,
      femaleTrainingHours: 8,
      maleTrainingHours: 4,
      diversityTrainingCompleted: 1,
      diversityTrainingTarget: 2,
    });
  });

  it('counts the year’s hires', () => {
    const r = hiringStats(
      [
        { joiningDate: '2026-02-01', gender: 'Female' },
        { joiningDate: '2026-05-01', gender: 'Male' },
        { joiningDate: '2026-05-01', gender: 'Other' },
        { joiningDate: '2025-05-01', gender: 'Male' },
      ],
      2026,
    );
    expect(r).toMatchObject({
      year: 2026,
      totalHired2025: 3,
      maleHired: 1,
      femaleHired: 1,
      diverseHires: 2,
      diverseHiresPercentage: 66.7,
    });
  });
});
