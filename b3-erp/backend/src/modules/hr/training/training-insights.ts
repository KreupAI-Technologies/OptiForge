/**
 * Training cost and impact figures, computed from recorded training costs
 * (hr_training_costs), enrollments, budgets, feedback, employees and
 * performance reviews. Nothing here is estimated: a figure with no data
 * behind it is null.
 *
 * An enrollment counts as training taken when it was approved or later
 * (approved, enrolled, upcoming, in_progress, completed); pending, rejected
 * and cancelled seats are ignored. Enrollment duration is in hours.
 */

export interface ICost {
  amount: number; // total incl. tax
  costDate: string; // YYYY-MM-DD
  vendorName: string | null;
  costType: string | null;
  programId: string | null;
  programName: string | null;
  departmentName: string | null;
  budgetId: string | null;
}

export interface IEnrollment {
  employeeId: string | null;
  department: string | null;
  programId: string | null;
  programTitle: string | null;
  startDate: string | null; // YYYY-MM-DD
  completedAt: string | null; // YYYY-MM-DD
  duration: number | null; // hours
  status: string | null;
  passed: boolean | null;
}

export interface IBudget {
  id: string;
  name: string;
  allocated: number;
  utilized: number;
}

export interface IFeedback {
  rating: number | null;
  wouldRecommend: boolean | null;
  department?: string | null;
}

export interface IEmployee {
  id: string;
  department: string | null;
  joiningDate: string | null; // YYYY-MM-DD
  relievingDate: string | null; // YYYY-MM-DD
  isExited: boolean;
}

export interface IReview {
  employeeId: string;
  score: number | null; // 1-5
  at: string | null; // YYYY-MM-DD
  isPromotionRecommended: boolean | null;
}

export interface Range {
  from: string; // inclusive YYYY-MM-DD
  to: string; // inclusive YYYY-MM-DD
}

const TAKEN = new Set([
  'approved',
  'enrolled',
  'upcoming',
  'in_progress',
  'in-progress',
  'completed',
]);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const r2 = (n: number) => Math.round(n * 100) / 100;
const r1 = (n: number) => Math.round(n * 10) / 10;
const pct = (a: number, b: number) => (b > 0 ? r1((a / b) * 100) : null);
const per = (a: number, b: number) => (b > 0 ? r2(a / b) : null);
const change = (now: number | null, before: number | null) =>
  now === null || before === null || before === 0 ? null : r1(((now - before) / before) * 100);
const inRange = (d: string | null | undefined, r: Range) => !!d && d >= r.from && d <= r.to;
const norm = (s: string | null | undefined) => (s ?? '').trim();

export const isTaken = (e: Pick<IEnrollment, 'status'>) =>
  TAKEN.has(String(e.status ?? 'upcoming').toLowerCase());
export const isCompleted = (e: Pick<IEnrollment, 'status' | 'completedAt'>) =>
  String(e.status ?? '').toLowerCase() === 'completed' || !!e.completedAt;

/** The day an enrollment counts in: completion if completed, else its start. */
const enrolDay = (e: IEnrollment) =>
  isCompleted(e) ? (e.completedAt ?? e.startDate) : e.startDate;

const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** Ranges for the cost page selector; `prev` is the same length just before. */
export function costRange(kind: string, today: Date): { range: Range; prev: Range; label: string } {
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  if (kind === 'last-quarter') {
    const q = Math.floor(m / 3);
    const start = new Date(Date.UTC(y, (q - 1) * 3, 1));
    const end = new Date(Date.UTC(y, q * 3, 0));
    const pStart = new Date(Date.UTC(y, (q - 2) * 3, 1));
    const pEnd = new Date(Date.UTC(y, (q - 1) * 3, 0));
    return {
      range: { from: ymd(start), to: ymd(end) },
      prev: { from: ymd(pStart), to: ymd(pEnd) },
      label: 'Last quarter',
    };
  }
  if (kind === 'last-year') {
    return {
      range: { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` },
      prev: { from: `${y - 2}-01-01`, to: `${y - 2}-12-31` },
      label: String(y - 1),
    };
  }
  const t = ymd(today);
  const prevTo = `${y - 1}${t.slice(4)}`;
  return {
    range: { from: `${y}-01-01`, to: t },
    prev: { from: `${y - 1}-01-01`, to: prevTo === `${y - 1}-02-29` ? `${y - 1}-02-28` : prevTo },
    label: 'Year to date',
  };
}

function monthsOf(r: Range): string[] {
  const out: string[] = [];
  let y = Number(r.from.slice(0, 4));
  let m = Number(r.from.slice(5, 7));
  const endKey = r.to.slice(0, 7);
  for (let i = 0; i < 60; i++) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    out.push(key);
    if (key >= endKey) break;
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

const monthLabel = (key: string, multiYear: boolean) =>
  `${MONTHS[Number(key.slice(5, 7)) - 1]}${multiYear ? ` ${key.slice(2, 4)}` : ''}`;

function periodFigures(costs: ICost[], enrollments: IEnrollment[], r: Range) {
  const spend = r2(costs.filter((c) => inRange(c.costDate, r)).reduce((s, c) => s + c.amount, 0));
  const taken = enrollments.filter((e) => isTaken(e) && inRange(enrolDay(e), r));
  const participants = new Set(taken.map((e) => e.employeeId).filter(Boolean)).size;
  const hours = r1(taken.reduce((s, e) => s + (Number(e.duration) || 0), 0));
  return {
    spend,
    participants,
    hours,
    costPerEmployee: per(spend, participants),
    costPerHour: per(spend, hours),
  };
}

function topN<T extends { value: number }>(rows: T[], n: number, other: (value: number) => T): T[] {
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  if (sorted.length <= n) return sorted;
  const rest = sorted.slice(n).reduce((s, x) => s + x.value, 0);
  return [...sorted.slice(0, n), other(r2(rest))];
}

export function trainingCostAnalytics(
  costs: ICost[],
  enrollments: IEnrollment[],
  budgets: IBudget[],
  range: Range,
  prev: Range,
) {
  const now = periodFigures(costs, enrollments, range);
  const before = periodFigures(costs, enrollments, prev);
  const inR = costs.filter((c) => inRange(c.costDate, range));
  const taken = enrollments.filter((e) => isTaken(e) && inRange(enrolDay(e), range));

  const months = monthsOf(range);
  const multiYear = months[0].slice(0, 4) !== months[months.length - 1].slice(0, 4);
  const trend = months.map((key) => {
    const spend = r2(
      inR.filter((c) => c.costDate.startsWith(key)).reduce((s, c) => s + c.amount, 0),
    );
    const people = new Set(
      taken
        .filter((e) => (enrolDay(e) ?? '').startsWith(key))
        .map((e) => e.employeeId)
        .filter(Boolean),
    ).size;
    return {
      month: monthLabel(key, multiYear),
      spend,
      participants: people,
      costPerEmployee: per(spend, people),
    };
  });

  const group = (key: (c: ICost) => string) => {
    const m = new Map<string, number>();
    for (const c of inR) m.set(key(c), (m.get(key(c)) ?? 0) + c.amount);
    return [...m.entries()].map(([name, value]) => ({ name, value: r2(value) }));
  };
  const byVendor = topN(
    group((c) => norm(c.vendorName) || 'Internal / no vendor'),
    5,
    (value) => ({ name: 'Other vendors', value }),
  );
  const byType = group((c) => norm(c.costType) || 'other').sort((a, b) => b.value - a.value);

  const programs = new Map<string, { program: string; spend: number; people: Set<string> }>();
  const progKey = (id: string | null, name: string | null) => id || norm(name) || '';
  for (const c of inR) {
    const k = progKey(c.programId, c.programName);
    if (!k) continue;
    const p = programs.get(k) ?? {
      program: norm(c.programName) || k,
      spend: 0,
      people: new Set<string>(),
    };
    p.spend += c.amount;
    programs.set(k, p);
  }
  for (const e of taken) {
    const k = progKey(e.programId, e.programTitle);
    const p = programs.get(k);
    if (p && e.employeeId) p.people.add(e.employeeId);
  }
  const byProgram = [...programs.values()]
    .map((p) => ({
      program: p.program,
      spend: r2(p.spend),
      participants: p.people.size,
      costPerParticipant: per(p.spend, p.people.size),
    }))
    .sort((a, b) => b.spend - a.spend)
    .slice(0, 10);

  const budgetWatch = budgets
    .filter((b) => b.allocated > 0)
    .map((b) => ({
      id: b.id,
      name: b.name,
      allocated: r2(b.allocated),
      utilized: r2(b.utilized),
      utilization: pct(b.utilized, b.allocated) ?? 0,
    }))
    .filter((b) => b.utilization >= 80)
    .sort((a, b) => b.utilization - a.utilization);
  const unbudgeted = r2(inR.filter((c) => !c.budgetId).reduce((s, c) => s + c.amount, 0));
  const vendorTop = byVendor[0];

  return {
    range,
    prev,
    totalSpend: now.spend,
    prevSpend: before.spend,
    spendChange: change(now.spend, before.spend),
    participants: now.participants,
    trainingHours: now.hours,
    costPerEmployee: now.costPerEmployee,
    prevCostPerEmployee: before.costPerEmployee,
    costPerEmployeeChange: change(now.costPerEmployee, before.costPerEmployee),
    costPerHour: now.costPerHour,
    prevCostPerHour: before.costPerHour,
    costPerHourChange: change(now.costPerHour, before.costPerHour),
    entries: inR.length,
    trend,
    byVendor,
    byType,
    byProgram,
    budgetWatch,
    unbudgetedSpend: unbudgeted,
    topVendorShare:
      vendorTop && now.spend > 0 && vendorTop.name !== 'Other vendors'
        ? pct(vendorTop.value, now.spend)
        : null,
  };
}

const BUCKETS = [
  { label: 'No training', min: 0, max: 0 },
  { label: '1-8 h', min: 0.01, max: 8 },
  { label: '9-24 h', min: 8.01, max: 24 },
  { label: '25+ h', min: 24.01, max: Infinity },
];

/**
 * Impact over a window (normally the last 12 months): completion and pass
 * rates, feedback, and how employees who completed training compare with
 * those who did not on retention, review score and promotion recommendation.
 * These are comparisons, not proof that training caused the difference.
 */
export function trainingImpact(
  input: {
    costs: ICost[];
    enrollments: IEnrollment[];
    employees: IEmployee[];
    reviews: IReview[];
    feedback: IFeedback[];
  },
  window: Range,
  department?: string | null,
) {
  const dept = norm(department);
  const employees = dept
    ? input.employees.filter((e) => norm(e.department) === dept)
    : input.employees;
  const empIds = new Set(employees.map((e) => e.id));
  const enrollments = (
    dept
      ? input.enrollments.filter(
          (e) => norm(e.department) === dept || (e.employeeId && empIds.has(e.employeeId)),
        )
      : input.enrollments
  ).filter(isTaken);
  const costs = (
    dept ? input.costs.filter((c) => norm(c.departmentName) === dept) : input.costs
  ).filter((c) => inRange(c.costDate, window));
  const feedback = dept
    ? input.feedback.filter((f) => norm(f.department) === dept)
    : input.feedback;

  const started = enrollments.filter(
    (e) => inRange(e.startDate, window) || inRange(e.completedAt, window),
  );
  const completed = enrollments.filter(
    (e) => isCompleted(e) && inRange(e.completedAt ?? e.startDate, window),
  );
  const graded = completed.filter((e) => e.passed !== null && e.passed !== undefined);
  const hoursBy = new Map<string, number>();
  for (const e of completed) {
    if (!e.employeeId) continue;
    hoursBy.set(e.employeeId, (hoursBy.get(e.employeeId) ?? 0) + (Number(e.duration) || 0));
  }
  const spend = r2(costs.reduce((s, c) => s + c.amount, 0));
  const ratings = feedback.map((f) => Number(f.rating)).filter((n) => Number.isFinite(n) && n > 0);
  const recommendAnswers = feedback.filter(
    (f) => f.wouldRecommend !== null && f.wouldRecommend !== undefined,
  );

  // Retention: employees on the books at the window start.
  const onBooks = employees.filter(
    (e) =>
      (!e.joiningDate || e.joiningDate <= window.from) &&
      !(e.relievingDate && e.relievingDate < window.from),
  );
  const left = (e: IEmployee) => (e.relievingDate ? inRange(e.relievingDate, window) : false);
  const retention = (group: IEmployee[]) => ({
    employees: group.length,
    left: group.filter(left).length,
    retention: group.length ? pct(group.length - group.filter(left).length, group.length) : null,
  });
  const trainedOnBooks = onBooks.filter((e) => hoursBy.has(e.id));
  const untrainedOnBooks = onBooks.filter((e) => !hoursBy.has(e.id));

  // Latest review in the window per employee.
  const latest = new Map<string, IReview>();
  for (const r of input.reviews) {
    if (!empIds.has(r.employeeId) || !inRange(r.at, window) || r.score === null) continue;
    const cur = latest.get(r.employeeId);
    if (!cur || (r.at ?? '') > (cur.at ?? '')) latest.set(r.employeeId, r);
  }
  const reviewed = [...latest.values()];
  const reviewGroup = (trained: boolean) => {
    const g = reviewed.filter((r) => hoursBy.has(r.employeeId) === trained);
    const scores = g.map((r) => Number(r.score));
    return {
      reviewed: g.length,
      avgScore: scores.length ? r2(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
      promotionRecommended: pct(g.filter((r) => r.isPromotionRecommended).length, g.length),
    };
  };
  const scatter = reviewed
    .map((r) => ({
      employeeId: r.employeeId,
      trainingHours: r1(hoursBy.get(r.employeeId) ?? 0),
      score: Number(r.score),
    }))
    .slice(0, 500);
  const buckets = BUCKETS.map((b) => {
    const g = scatter.filter((s) => s.trainingHours >= b.min && s.trainingHours <= b.max);
    return {
      bucket: b.label,
      employees: g.length,
      avgScore: g.length ? r2(g.reduce((s, x) => s + x.score, 0) / g.length) : null,
    };
  });

  const months = monthsOf(window);
  const multiYear = months[0].slice(0, 4) !== months[months.length - 1].slice(0, 4);
  const trend = months.map((key) => ({
    month: monthLabel(key, multiYear),
    spend: r2(costs.filter((c) => c.costDate.startsWith(key)).reduce((s, c) => s + c.amount, 0)),
    completions: completed.filter((e) => (e.completedAt ?? e.startDate ?? '').startsWith(key))
      .length,
  }));

  const departments = [
    ...new Set(input.employees.map((e) => norm(e.department)).filter(Boolean)),
  ].sort();

  return {
    window,
    department: dept || null,
    departments,
    enrollments: started.length,
    completions: completed.length,
    completionRate: pct(completed.length, started.length),
    passRate: pct(graded.filter((e) => e.passed).length, graded.length),
    trainedEmployees: hoursBy.size,
    trainingHours: r1([...hoursBy.values()].reduce((a, b) => a + b, 0)),
    spend,
    costPerCompletion: per(spend, completed.length),
    feedback: {
      responses: feedback.length,
      avgRating: ratings.length ? r2(ratings.reduce((a, b) => a + b, 0) / ratings.length) : null,
      recommendRate: pct(
        recommendAnswers.filter((f) => f.wouldRecommend).length,
        recommendAnswers.length,
      ),
    },
    retention: { trained: retention(trainedOnBooks), untrained: retention(untrainedOnBooks) },
    reviews: { trained: reviewGroup(true), untrained: reviewGroup(false) },
    scatter,
    buckets,
    trend,
  };
}
