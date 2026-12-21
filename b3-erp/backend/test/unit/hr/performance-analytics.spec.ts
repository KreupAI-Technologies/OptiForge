import {
  bandOf,
  performanceAnalytics,
} from '../../../src/modules/hr/performance/performance-analytics';

const rv = (
  department: string | null,
  status: string,
  score: number | null,
  at: string,
  extra: Record<string, unknown> = {},
) => ({ department, status, score, overallRating: null, at, ...extra }) as any;

describe('performanceAnalytics', () => {
  const reviews = [
    rv('Eng', 'Completed', 4.6, '2026-03-10', {
      isPromotionRecommended: true,
      competencies: [
        { name: 'Technical', rating: 5 },
        { name: 'Teamwork', rating: 4 },
      ],
    }),
    rv('Eng', 'Completed', 3.0, '2026-03-20', { competencies: [{ name: 'Technical', rating: 3 }] }),
    rv('Eng', 'Manager Review', null, '2026-06-01'),
    rv('Sales', 'Completed', 4.0, '2026-06-15', {
      overallRating: 'Meets Expectations',
      competencies: [{ name: 'Teamwork', rating: 2 }],
    }),
    rv('Sales', 'Cancelled', 1.0, '2026-06-15'),
    rv('Eng', 'Completed', 3.4, '2025-11-01'),
    rv(null, 'Completed', 2.0, '2026-01-05'),
  ];
  const pips = [
    { department: 'Eng', status: 'active' },
    { department: 'Eng', status: 'completed' },
    { department: 'Sales', status: null },
  ];

  it('bands by overall rating, else by score', () => {
    expect(bandOf({ overallRating: 'Outstanding', score: 1 })).toBe('Outstanding');
    expect(bandOf({ overallRating: null, score: 3.5 })).toBe('Exceeds Expectations');
    expect(bandOf({ overallRating: null, score: null })).toBeNull();
  });

  it('summarises the whole organisation', () => {
    const a = performanceAnalytics(reviews, pips, 2026);
    expect(a.departments).toEqual(['Eng', 'Sales', 'Unassigned']);
    expect(a.kpis).toEqual({
      reviews: 5,
      completed: 4,
      completionRate: 80,
      avgScore: 3.4,
      prevAvgScore: 3.4,
      highPerformerShare: 25,
      promotionRecommended: 1,
      activePips: 2,
    });
    expect(a.distribution.map((d) => d.count)).toEqual([0, 1, 2, 0, 1]);
    expect(a.trend[2]).toEqual({ month: 'Mar', score: 3.8, organisation: 3.8, reviews: 2 });
    expect(a.trend[1].score).toBeNull();
  });

  it('compares departments year on year and filters by department', () => {
    const a = performanceAnalytics(reviews, pips, 2026, 'Eng');
    const eng = a.departmentScores.find((d) => d.name === 'Eng')!;
    expect(eng).toMatchObject({
      reviews: 3,
      completed: 2,
      avgScore: 3.8,
      prevScore: 3.4,
      completionRate: 66.7,
      promotionReady: 1,
      activePips: 1,
    });
    expect(a.kpis).toMatchObject({ reviews: 3, avgScore: 3.8, activePips: 1 });
    expect(a.competencies).toEqual([
      { competency: 'Teamwork', selected: 4, organisation: 3 },
      { competency: 'Technical', selected: 4, organisation: 4 },
    ]);
  });
});
