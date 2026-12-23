export const RATINGS = [
  { score: 1, name: 'Unsatisfactory', fill: '#ef4444' },
  { score: 2, name: 'Needs Improvement', fill: '#f97316' },
  { score: 3, name: 'Meets Expectations', fill: '#8b5cf6' },
  { score: 4, name: 'Exceeds Expectations', fill: '#10b981' },
  { score: 5, name: 'Outstanding', fill: '#3b82f6' },
];

export interface RatedReview {
  department: string;
  role: string;
  score: number;
}

/** A review's score out of 5, or null when it has not been rated yet. */
export function reviewScore(review: any): number | null {
  const number = Number(review?.calibratedRating ?? review?.finalRating);
  if (number > 0) return number;
  return RATINGS.find((r) => r.name === review?.overallRating)?.score ?? null;
}

function groupBy(rows: RatedReview[], key: 'department' | 'role') {
  const groups = new Map<string, number[]>();
  for (const r of rows) groups.set(r[key], [...(groups.get(r[key]) ?? []), r.score]);
  return [...groups].map(([name, scores]) => ({ name, scores }));
}

export function ratingDistribution(rows: RatedReview[]) {
  const band = (score: number) => Math.min(5, Math.max(1, Math.round(score)));
  const count = (scores: number[], from: number, to: number) =>
    scores.filter((s) => band(s) >= from && band(s) <= to).length;
  return {
    curve: RATINGS.map((r) => ({
      rating: `${r.score} - ${r.name}`,
      count: rows.filter((x) => band(x.score) === r.score).length,
      fill: r.fill,
    })),
    departments: groupBy(rows, 'department').map(({ name, scores }) => ({
      name,
      low: count(scores, 1, 2),
      mid: count(scores, 3, 3),
      high: count(scores, 4, 5),
    })),
    roles: groupBy(rows, 'role').map(({ name, scores }) => ({
      role: name,
      employees: scores.length,
      avgScore: Math.round((scores.reduce((a, b) => a + b, 0) / (scores.length || 1)) * 10) / 10,
    })),
  };
}
