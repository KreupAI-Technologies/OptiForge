/**
 * Performance analytics for a calendar year from performance reviews and
 * PIPs. A review's score is its calibrated rating, else final, else manager
 * rating (1-5); it counts in the month it was completed (else reviewed). Its
 * band is its overall rating, else derived from the score.
 */
export interface AReview {
  department: string | null;
  status: string;
  score: number | null;
  overallRating: string | null;
  at: string | null; // completed date, else review date (YYYY-MM-DD)
  isPromotionRecommended?: boolean | null;
  competencies?: Array<{ name?: string; rating?: number | string | null }> | null;
}

export interface APip {
  department: string | null;
  status: string | null;
}

export const RATING_BANDS = [
  'Unsatisfactory',
  'Needs Improvement',
  'Meets Expectations',
  'Exceeds Expectations',
  'Outstanding',
] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const r2 = (n: number) => Math.round(n * 100) / 100;
const r1 = (n: number) => Math.round(n * 10) / 10;
const avg = (xs: number[]) => (xs.length ? r2(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

export function bandOf(r: Pick<AReview, 'overallRating' | 'score'>): string | null {
  if (r.overallRating && (RATING_BANDS as readonly string[]).includes(r.overallRating))
    return r.overallRating;
  if (r.score === null) return null;
  if (r.score >= 4.5) return 'Outstanding';
  if (r.score >= 3.5) return 'Exceeds Expectations';
  if (r.score >= 2.5) return 'Meets Expectations';
  if (r.score >= 1.5) return 'Needs Improvement';
  return 'Unsatisfactory';
}

const isActivePip = (p: APip) =>
  !['completed', 'closed', 'cancelled', 'successful', 'unsuccessful', 'terminated'].includes(
    String(p.status ?? 'active').toLowerCase(),
  );

export function performanceAnalytics(
  all: AReview[],
  pips: APip[],
  year: number,
  department?: string | null,
) {
  const inDept = (d: string | null) => !department || (d ?? 'Unassigned') === department;
  const live = all.filter((r) => r.status !== 'Cancelled');
  const ofYear = (y: number) => live.filter((r) => r.at && Number(r.at.slice(0, 4)) === y);
  const done = (rows: AReview[]) =>
    rows.filter((r) => r.status === 'Completed' && r.score !== null);

  const year0 = ofYear(year);
  const prev = ofYear(year - 1);
  const mine = year0.filter((r) => inDept(r.department));
  const scored = done(mine);
  const bands = scored.map(bandOf);
  const high = bands.filter((b) => b === 'Exceeds Expectations' || b === 'Outstanding').length;

  const trend = MONTHS.map((month, i) => {
    const m = scored.filter((r) => Number(r.at!.slice(5, 7)) === i + 1);
    const org = done(year0).filter((r) => Number(r.at!.slice(5, 7)) === i + 1);
    return {
      month,
      score: avg(m.map((r) => r.score!)),
      organisation: avg(org.map((r) => r.score!)),
      reviews: m.length,
    };
  });

  const distribution = RATING_BANDS.map((rating) => ({
    rating,
    count: bands.filter((b) => b === rating).length,
  }));

  const deptNames = [...new Set(live.map((r) => r.department ?? 'Unassigned'))].sort();
  const departments = deptNames.map((name) => {
    const cur = year0.filter((r) => (r.department ?? 'Unassigned') === name);
    const before = done(prev.filter((r) => (r.department ?? 'Unassigned') === name));
    const curDone = done(cur);
    const deptPips = pips.filter(
      (p) => (p.department ?? 'Unassigned') === name && isActivePip(p),
    ).length;
    const people = cur.length;
    const monthly = MONTHS.map((month, i) => ({
      month,
      score: avg(curDone.filter((r) => Number(r.at!.slice(5, 7)) === i + 1).map((r) => r.score!)),
    }));
    return {
      name,
      reviews: people,
      completed: curDone.length,
      avgScore: avg(curDone.map((r) => r.score!)),
      prevScore: avg(before.map((r) => r.score!)),
      completionRate: people
        ? r1((cur.filter((r) => r.status === 'Completed').length / people) * 100)
        : null,
      promotionReady: curDone.filter((r) => r.isPromotionRecommended).length,
      activePips: deptPips,
      monthly,
    };
  });

  const comp = (rows: AReview[]) => {
    const m = new Map<string, number[]>();
    for (const r of rows)
      for (const c of r.competencies ?? []) {
        const v = Number(c.rating);
        if (!c.name || !Number.isFinite(v) || v <= 0) continue;
        m.set(c.name, [...(m.get(c.name) ?? []), v]);
      }
    return m;
  };
  const selected = comp(scored);
  const org = comp(done(year0));
  const competencies = [...new Set([...selected.keys(), ...org.keys()])].sort().map((name) => ({
    competency: name,
    selected: avg(selected.get(name) ?? []),
    organisation: avg(org.get(name) ?? []),
  }));

  return {
    year,
    department: department ?? null,
    departments: deptNames,
    kpis: {
      reviews: mine.length,
      completed: mine.filter((r) => r.status === 'Completed').length,
      completionRate: mine.length
        ? r1((mine.filter((r) => r.status === 'Completed').length / mine.length) * 100)
        : null,
      avgScore: avg(scored.map((r) => r.score!)),
      prevAvgScore: avg(done(prev.filter((r) => inDept(r.department))).map((r) => r.score!)),
      highPerformerShare: scored.length ? r1((high / scored.length) * 100) : null,
      promotionRecommended: scored.filter((r) => r.isPromotionRecommended).length,
      activePips: pips.filter((p) => inDept(p.department) && isActivePip(p)).length,
    },
    trend,
    distribution,
    departmentScores: departments,
    competencies,
  };
}
