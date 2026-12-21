/**
 * Resource workload from project assignments (project_resources): who is booked
 * on which live project, how much of their time that adds up to in a window,
 * and how demand for people runs month by month. People come from the user
 * master; skills from pm_resource_skills. No targets or benchmarks are assumed
 * beyond the utilisation bands below.
 */

export interface AssignmentInput {
  id: string;
  projectId: string;
  projectName?: string | null;
  projectStatus?: string | null;
  userId: string;
  role?: string | null;
  allocationPercentage: number | string | null;
  startDate?: Date | string | null;
  endDate?: Date | string | null;
  totalHoursAllocated?: number | string | null;
  totalHoursSpent?: number | string | null;
}

export interface PersonInput {
  id: string;
  name: string;
  department?: string | null;
  designation?: string | null;
}

/** Utilisation bands: above 100% is double-booked; 85-100 high; 60-85 optimal; below 60 has room. */
export const BAND_HIGH = 85;
export const BAND_LOW = 60;

const CLOSED_PROJECT = /^(completed|closed|cancelled|canceled)$/i;

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Local calendar day as yyyy-mm-dd (date columns arrive as strings or local-midnight Dates). */
const dayKey = (d: Date | string | null | undefined): string | null => {
  if (!d) return null;
  if (typeof d === 'string')
    return /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : dayKey(new Date(d));
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const overlaps = (a: AssignmentInput, from: string, to: string) => {
  const s = dayKey(a.startDate);
  const e = dayKey(a.endDate);
  return (!s || s <= to) && (!e || e >= from);
};

export function bandOf(allocation: number): 'over' | 'high' | 'optimal' | 'under' {
  if (allocation > 100) return 'over';
  if (allocation > BAND_HIGH) return 'high';
  if (allocation >= BAND_LOW) return 'optimal';
  return 'under';
}

function recommendation(allocation: number) {
  if (allocation > 100) return `Double-booked: reduce by ${r2(allocation - 100)}%`;
  if (allocation < BAND_LOW) return `Can take ${r2(100 - allocation)}% more`;
  return 'No change needed';
}

export function resourceWorkload(input: {
  assignments: AssignmentInput[];
  people: PersonInput[];
  skills: { resourceId: string; skills: string[] }[];
  from: string;
  to: string;
  monthLabels: string[];
}) {
  const { from, to, monthLabels } = input;
  const live = input.assignments.filter((a) => !CLOSED_PROJECT.test(a.projectStatus ?? ''));
  const personOf = new Map(input.people.map((p) => [p.id, p]));

  // Skills are saved against a person or (older screens) an assignment row.
  const assignmentOwner = new Map(input.assignments.map((a) => [a.id, a.userId]));
  const skillsOf = new Map<string, Set<string>>();
  for (const s of input.skills) {
    const owner = assignmentOwner.get(s.resourceId) ?? s.resourceId;
    const set = skillsOf.get(owner) ?? new Set<string>();
    (s.skills ?? []).forEach((k) => set.add(k));
    skillsOf.set(owner, set);
  }

  const userIds = [...new Set(input.assignments.map((a) => a.userId))];
  const people = userIds.map((userId) => {
    const p = personOf.get(userId);
    const mine = live.filter((a) => a.userId === userId);
    const inWindow = mine.filter((a) => overlaps(a, from, to));
    const allocation = r2(inWindow.reduce((s, a) => s + num(a.allocationPercentage), 0));
    return {
      userId,
      name: p?.name || userId,
      department: p?.department || null,
      designation: p?.designation || null,
      roles: [...new Set(inWindow.map((a) => a.role).filter((r): r is string => !!r))],
      allocation,
      available: r2(Math.max(0, 100 - allocation)),
      band: bandOf(allocation),
      recommendation: recommendation(allocation),
      activeProjects: new Set(inWindow.map((a) => a.projectId)).size,
      hoursAllocated: r2(mine.reduce((s, a) => s + num(a.totalHoursAllocated), 0)),
      hoursSpent: r2(mine.reduce((s, a) => s + num(a.totalHoursSpent), 0)),
      skills: [...(skillsOf.get(userId) ?? [])].sort(),
      assignments: mine
        .map((a) => ({
          id: a.id,
          projectId: a.projectId,
          projectName: a.projectName || a.projectId,
          role: a.role ?? null,
          allocation: num(a.allocationPercentage),
          startDate: dayKey(a.startDate),
          endDate: dayKey(a.endDate),
          inWindow: overlaps(a, from, to),
        }))
        .sort((x, y) => (x.startDate ?? '').localeCompare(y.startDate ?? '')),
    };
  });
  people.sort((a, b) => b.allocation - a.allocation || a.name.localeCompare(b.name));

  const summary = {
    people: people.length,
    over: people.filter((p) => p.band === 'over').length,
    high: people.filter((p) => p.band === 'high').length,
    optimal: people.filter((p) => p.band === 'optimal').length,
    under: people.filter((p) => p.band === 'under').length,
    averageAllocation: people.length
      ? r2(people.reduce((s, p) => s + p.allocation, 0) / people.length)
      : 0,
  };

  // Month by month across the window: demand in full-time equivalents against
  // the pool (everyone who has an assignment), with double-booked and spare time.
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  const months: {
    month: string;
    requiredFte: number;
    poolFte: number;
    overbookedFte: number;
    spareFte: number;
    peopleBooked: number;
  }[] = [];
  const deptMonths = new Map<string, number[]>();
  for (let y = fy, m = fm; y < ty || (y === ty && m <= tm); m === 12 ? (y++, (m = 1)) : m++) {
    const ms = `${y}-${String(m).padStart(2, '0')}-01`;
    const me = `${y}-${String(m).padStart(2, '0')}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
    const perPerson = new Map<string, number>();
    for (const a of live) {
      if (overlaps(a, ms, me))
        perPerson.set(a.userId, (perPerson.get(a.userId) ?? 0) + num(a.allocationPercentage));
    }
    let required = 0;
    let over = 0;
    let spare = 0;
    for (const id of userIds) {
      const alloc = perPerson.get(id) ?? 0;
      required += alloc;
      over += Math.max(0, alloc - 100);
      spare += Math.max(0, 100 - alloc);
      const dept = personOf.get(id)?.department || 'Unassigned';
      const series = deptMonths.get(dept) ?? [];
      series[months.length] = (series[months.length] ?? 0) + alloc / 100;
      deptMonths.set(dept, series);
    }
    months.push({
      month: `${monthLabels[m - 1]} ${y}`,
      requiredFte: r2(required / 100),
      poolFte: userIds.length,
      overbookedFte: r2(over / 100),
      spareFte: r2(spare / 100),
      peopleBooked: [...perPerson.values()].filter((v) => v > 0).length,
    });
  }

  const byDepartment = [...deptMonths.entries()]
    .map(([department, series]) => {
      const filled = months.map((_, i) => r2(series[i] ?? 0));
      return {
        department,
        people: userIds.filter(
          (id) => (personOf.get(id)?.department || 'Unassigned') === department,
        ).length,
        firstMonthFte: filled[0] ?? 0,
        peakFte: filled.length ? Math.max(...filled) : 0,
        lastMonthFte: filled[filled.length - 1] ?? 0,
      };
    })
    .sort((a, b) => b.peakFte - a.peakFte || a.department.localeCompare(b.department));

  return { from, to, summary, people, forecast: { months, byDepartment } };
}
