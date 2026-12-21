/**
 * Leave analytics computed from leave applications, balances and
 * encashments of one financial year (April to March). Pure: the service
 * loads the rows, this turns them into the dashboard.
 */

export interface AnalyticsApplication {
  employeeId: string;
  employeeName: string;
  department: string | null;
  leaveType: string;
  fromDate: string; // YYYY-MM-DD
  toDate: string;
  totalDays: number;
  status: string; // Draft | Submitted | Approved | Rejected | Cancelled | On Hold
  applicationDate: string | null;
  decidedAt: string | null; // final approval or rejection
}

export interface AnalyticsBalance {
  employeeId: string;
  entitlement: number; // opening + allocated + earned + carried forward
  used: number;
  available: number;
}

export interface AnalyticsEncashment {
  status: string;
  encashedDays: number;
  grossAmount: number;
}

const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
const r1 = (n: number) => Math.round(n * 10) / 10;
const pct = (a: number, b: number) => (b > 0 ? r1((a / b) * 100) : null);

/** First and last day (YYYY-MM-DD) of the financial year starting April `startYear`. */
export function fyRange(startYear: number): { from: string; to: string; label: string } {
  return {
    from: `${startYear}-04-01`,
    to: `${startYear + 1}-03-31`,
    label: `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`,
  };
}

/** Start year of the financial year a date falls in. */
export function fyStartOf(date: Date): number {
  return date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
}

/** Index 0..11 (April..March) of a YYYY-MM-DD date in its financial year. */
const fyMonth = (d: string) => (Number(d.slice(5, 7)) + 8) % 12;
const days = (a: string, b: string) =>
  (Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 86_400_000;

/**
 * Bradford factor S^2 x D: S = separate absences, D = total days, over the
 * rows given. Frequent short absences score far higher than one long one.
 */
export function bradford(spells: number, totalDays: number): number {
  return Math.round(spells * spells * totalDays * 10) / 10;
}

export function leaveAnalytics(input: {
  fyStart: number;
  applications: AnalyticsApplication[];
  previousYears: { fyStart: number; applications: AnalyticsApplication[] }[];
  balances: AnalyticsBalance[];
  encashments: AnalyticsEncashment[];
  headcount: number;
  today: string;
}) {
  const fy = fyRange(input.fyStart);
  const inFy = (a: AnalyticsApplication) => a.fromDate >= fy.from && a.fromDate <= fy.to;
  const apps = input.applications.filter(inFy);
  const approved = apps.filter((a) => a.status === 'Approved');
  const rejected = apps.filter((a) => a.status === 'Rejected');
  const pending = apps.filter((a) => a.status === 'Submitted' || a.status === 'On Hold');
  const daysTaken = approved.reduce((t, a) => t + Number(a.totalDays), 0);

  const decided = [...approved, ...rejected].filter((a) => a.applicationDate && a.decidedAt);
  const decisionDays = decided.map((a) => Math.max(0, days(a.applicationDate!, a.decidedAt!)));
  const avgDecisionDays = decisionDays.length
    ? r1(decisionDays.reduce((t, d) => t + d, 0) / decisionDays.length)
    : null;
  const within2 = decisionDays.filter((d) => d <= 2).length;

  const monthly = MONTHS.map((m) => ({ month: m, days: 0, applications: 0 }));
  for (const a of approved) {
    const i = fyMonth(a.fromDate);
    monthly[i].days += Number(a.totalDays);
    monthly[i].applications += 1;
  }
  const withData = monthly.filter((m) => m.days > 0);
  const sorted = [...withData].sort((a, b) => b.days - a.days);
  const avgMonth = withData.length ? withData.reduce((t, m) => t + m.days, 0) / 12 : 0;

  const group = (key: (a: AnalyticsApplication) => string) => {
    const map = new Map<
      string,
      { name: string; days: number; applications: number; employees: Set<string> }
    >();
    for (const a of approved) {
      const k = key(a);
      const g = map.get(k) ?? { name: k, days: 0, applications: 0, employees: new Set<string>() };
      g.days += Number(a.totalDays);
      g.applications += 1;
      g.employees.add(a.employeeId);
      map.set(k, g);
    }
    return [...map.values()]
      .map((g) => ({
        name: g.name,
        days: r1(g.days),
        applications: g.applications,
        employees: g.employees.size,
      }))
      .sort((a, b) => b.days - a.days);
  };

  const entitlement = input.balances.reduce((t, b) => t + b.entitlement, 0);
  const used = input.balances.reduce((t, b) => t + b.used, 0);
  const perEmployee = new Map<string, { entitlement: number; available: number }>();
  for (const b of input.balances) {
    const e = perEmployee.get(b.employeeId) ?? { entitlement: 0, available: 0 };
    e.entitlement += b.entitlement;
    e.available += b.available;
    perEmployee.set(b.employeeId, e);
  }
  let hoarding = 0;
  let exhausted = 0;
  let healthy = 0;
  for (const e of perEmployee.values()) {
    if (e.entitlement <= 0) continue;
    const left = e.available / e.entitlement;
    if (left > 0.75) hoarding += 1;
    else if (left < 0.1) exhausted += 1;
    else healthy += 1;
  }
  const rated = hoarding + exhausted + healthy;

  const byEmployee = new Map<
    string,
    { name: string; department: string | null; spells: number; days: number }
  >();
  for (const a of approved) {
    const e = byEmployee.get(a.employeeId) ?? {
      name: a.employeeName,
      department: a.department,
      spells: 0,
      days: 0,
    };
    e.spells += 1;
    e.days += Number(a.totalDays);
    byEmployee.set(a.employeeId, e);
  }
  const bradfordTop = [...byEmployee.entries()]
    .map(([employeeId, e]) => ({
      employeeId,
      ...e,
      days: r1(e.days),
      score: bradford(e.spells, e.days),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  const horizon = new Date(Date.parse(input.today) + 30 * 86_400_000).toISOString().slice(0, 10);
  const upcoming = input.applications.filter(
    (a) => a.status === 'Approved' && a.toDate >= input.today && a.fromDate <= horizon,
  );
  const upcomingByDept = new Map<string, Set<string>>();
  for (const a of upcoming) {
    const k = a.department ?? 'Unassigned';
    upcomingByDept.set(k, (upcomingByDept.get(k) ?? new Set()).add(a.employeeId));
  }

  const enc = input.encashments.filter((e) => e.status === 'approved' || e.status === 'processed');

  const years = [
    { fyStart: input.fyStart, applications: apps },
    ...input.previousYears.map((p) => {
      const r = fyRange(p.fyStart);
      return {
        fyStart: p.fyStart,
        applications: p.applications.filter((a) => a.fromDate >= r.from && a.fromDate <= r.to),
      };
    }),
  ].map((y) => {
    const ok = y.applications.filter((a) => a.status === 'Approved');
    return {
      label: fyRange(y.fyStart).label,
      applications: y.applications.filter((a) => a.status !== 'Draft').length,
      daysTaken: r1(ok.reduce((t, a) => t + Number(a.totalDays), 0)),
    };
  });

  return {
    financialYear: fy.label,
    period: { from: fy.from, to: fy.to },
    kpis: {
      applications: apps.filter((a) => a.status !== 'Draft').length,
      daysTaken: r1(daysTaken),
      pending: pending.length,
      approvalRate: pct(approved.length, approved.length + rejected.length),
      utilisation: pct(used, entitlement),
      avgDecisionDays,
      decidedWithin2DaysPct: pct(within2, decisionDays.length),
      avgDaysPerEmployee: input.headcount > 0 ? r1(daysTaken / input.headcount) : null,
      headcount: input.headcount,
    },
    years,
    monthly: monthly.map((m) => ({ ...m, days: r1(m.days) })),
    peakMonths: sorted
      .slice(0, 3)
      .filter((m) => m.days > avgMonth)
      .map((m) => m.month),
    quietMonths: [...monthly]
      .sort((a, b) => a.days - b.days)
      .slice(0, 3)
      .filter((m) => m.days < avgMonth)
      .map((m) => m.month),
    byType: group((a) => a.leaveType || 'Unknown'),
    byDepartment: group((a) => a.department || 'Unassigned'),
    balanceHealth: {
      employees: rated,
      hoarding: { count: hoarding, pct: pct(hoarding, rated) },
      healthy: { count: healthy, pct: pct(healthy, rated) },
      exhausted: { count: exhausted, pct: pct(exhausted, rated) },
    },
    bradford: bradfordTop,
    upcoming: {
      employees: new Set(upcoming.map((a) => a.employeeId)).size,
      byDepartment: [...upcomingByDept.entries()]
        .map(([name, s]) => ({ name, employees: s.size }))
        .sort((a, b) => b.employees - a.employees),
    },
    encashment: {
      requests: enc.length,
      days: r1(enc.reduce((t, e) => t + Number(e.encashedDays), 0)),
      amount: Math.round(enc.reduce((t, e) => t + Number(e.grossAmount), 0) * 100) / 100,
    },
  };
}
