import { ratingDistribution, reviewScore } from './rating-distribution';

describe('rating distribution', () => {
  it('reads the calibrated, final or named rating', () => {
    expect(reviewScore({ calibratedRating: '3.5', finalRating: '4.2' })).toBe(3.5);
    expect(reviewScore({ finalRating: '4.20' })).toBe(4.2);
    expect(reviewScore({ overallRating: 'Outstanding' })).toBe(5);
    expect(reviewScore({ status: 'Scheduled' })).toBeNull();
  });

  it('counts each review once', () => {
    const d = ratingDistribution([
      { department: 'Sales', role: 'Lead', score: 4.2 },
      { department: 'Sales', role: 'Lead', score: 2 },
    ]);
    expect(d.curve.map((c) => c.count)).toEqual([0, 1, 0, 1, 0]);
    expect(d.departments).toEqual([{ name: 'Sales', low: 1, mid: 0, high: 1 }]);
    expect(d.roles).toEqual([{ role: 'Lead', employees: 2, avgScore: 3.1 }]);
  });
});
