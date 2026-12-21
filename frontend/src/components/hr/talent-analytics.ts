/** Workforce metrics derived from HR employee and performance review records. */

export interface TalentEmployee {
  status?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  joiningDate?: string | null;
  relievingDate?: string | null;
  departmentId?: string | null;
}

export interface TalentReview {
  status?: string | null;
  overallRating?: string | null;
}

const EXITED = new Set(['Resigned', 'Terminated', 'Retired']);
const RATINGS = ['Outstanding', 'Exceeds Expectations', 'Meets Expectations', 'Needs Improvement', 'Unsatisfactory'];
const YEAR_MS = 365.25 * 86_400_000;

const time = (v: string | null | undefined) => {
  if (!v) return null;
  const t = new Date(v).getTime();
  return Number.isFinite(t) ? t : null;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/** On the payroll at time `at`: joined by then and not yet relieved (or exited with no relieving date only counts as gone now). */
function employedAt(e: TalentEmployee, at: number, now: number) {
  const joined = time(e.joiningDate);
  if (joined != null && joined > at) return false;
  const left = time(e.relievingDate);
  if (left != null) return left > at;
  return at >= now ? !EXITED.has(e.status ?? '') : true;
}

export function talentMetrics(
  employees: TalentEmployee[],
  reviews: TalentReview[],
  departments: Array<{ id: string; name?: string; departmentName?: string }>,
  now: Date = new Date(),
) {
  const t = now.getTime();
  const yearAgo = t - YEAR_MS;
  const current = employees.filter((e) => employedAt(e, t, t));
  const before = employees.filter((e) => employedAt(e, yearAgo, t)).length;
  const joiners = employees.filter((e) => {
    const j = time(e.joiningDate);
    return j != null && j > yearAgo && j <= t;
  }).length;
  const leavers = employees.filter((e) => {
    const l = time(e.relievingDate);
    return l != null && l > yearAgo && l <= t;
  }).length;
  const avgHeadcount = (current.length + before) / 2;

  const tenures = current.map((e) => time(e.joiningDate)).filter((j): j is number => j != null).map((j) => (t - j) / YEAR_MS);
  const ages = current.map((e) => time(e.dateOfBirth)).filter((d): d is number => d != null).map((d) => (t - d) / YEAR_MS);

  const gender = new Map<string, number>();
  for (const e of current) gender.set(e.gender || 'Not stated', (gender.get(e.gender || 'Not stated') ?? 0) + 1);

  const deptName = new Map(departments.map((d) => [d.id, d.name ?? d.departmentName ?? d.id]));
  const byDept = new Map<string, number>();
  for (const e of current) {
    const name = e.departmentId ? deptName.get(e.departmentId) ?? 'Unknown' : 'No department';
    byDept.set(name, (byDept.get(name) ?? 0) + 1);
  }

  const rated = reviews.filter((r) => r.status === 'Completed' && r.overallRating);
  const ratings = RATINGS.map((label) => ({ label, count: rated.filter((r) => r.overallRating === label).length }));

  return {
    headcount: current.length,
    probation: current.filter((e) => e.status === 'On Probation').length,
    joiners,
    leavers,
    netGrowth: before ? round1(((current.length - before) / before) * 100) : null,
    attrition: avgHeadcount ? round1((leavers / avgHeadcount) * 100) : 0,
    avgTenure: tenures.length ? round1(tenures.reduce((a, b) => a + b, 0) / tenures.length) : null,
    avgAge: ages.length ? round1(ages.reduce((a, b) => a + b, 0) / ages.length) : null,
    gender: [...gender.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
    departments: [...byDept.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
    reviewed: rated.length,
    ratings,
  };
}
