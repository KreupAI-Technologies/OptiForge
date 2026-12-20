import { currentLoad, mondayOf, weekStarts, weeklyLoad } from './capacity-timeline';

describe('capacity timeline', () => {
  it('starts weeks on Monday', () => {
    expect(mondayOf('2026-12-20')).toBe('2026-12-14'); // a Sunday
    expect(weekStarts('2026-12-21', 3)).toEqual(['2026-12-21', '2026-12-28', '2027-01-04']);
  });

  it('adds allocations per week they touch, open-ended when undated', () => {
    const weeks = weekStarts('2026-12-21', 3);
    const allocs = [
      { allocationPercentage: 50, startDate: '2026-12-27', endDate: '2026-12-28' }, // Sun wk1 .. Mon wk2
      { allocationPercentage: 60, startDate: '2027-01-05' },
      { allocationPercentage: 10 },
    ];
    expect(weeklyLoad(allocs, weeks)).toEqual([60, 60, 70]);
    expect(currentLoad(allocs, '2026-12-28')).toBe(60);
    expect(currentLoad(allocs, '2026-12-29')).toBe(10);
  });
});
