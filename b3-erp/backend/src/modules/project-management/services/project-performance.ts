/**
 * Project performance indicators from the project register, milestones,
 * tasks, quality inspections and the issue log. Earned value follows the
 * usual simplification for projects without a cost-loaded schedule:
 *
 *   planned %  = share of the planned start..end window elapsed (0-100)
 *   EV         = progress % x budget,  PV = planned % x budget
 *   SPI        = EV / PV = progress % / planned %
 *   CPI        = EV / actual cost
 *
 * A figure with nothing behind it (no dates, no budget, no cost, no
 * inspections) is null rather than a default.
 */

export interface PProject {
  id: string;
  code: string | null;
  name: string;
  status: string | null;
  start: string | null; // YYYY-MM-DD (planned, else actual)
  end: string | null;
  progress: number; // 0-100
  budget: number;
  actualCost: number;
  client?: string | null;
  manager?: string | null;
}

export interface PMilestone {
  projectId: string;
  name?: string | null;
  dueDate: string | null;
  completedDate: string | null;
  status: string | null;
}

export interface PTask {
  projectId: string;
  status: string | null;
  closedOn: string | null; // day the task was last updated while completed
}

export interface PInspection {
  projectId: string | null;
  projectName: string | null;
  date: string | null;
  passed: number;
  failed: number;
  defects: number;
  criticalDefects: number;
}

export interface PIssue {
  projectRef: string | null; // project number or name as logged
  status: string | null;
  priority: string | null;
}

export type HealthStatus = 'on-track' | 'at-risk' | 'critical' | 'not-started' | 'closed';

const DAY = 86_400_000;
const r2 = (n: number) => Math.round(n * 100) / 100;
const r1 = (n: number) => Math.round(n * 10) / 10;
const lc = (s: string | null | undefined) =>
  String(s ?? '')
    .trim()
    .toLowerCase();
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const avg = (xs: Array<number | null>) => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? r2(v.reduce((a, b) => a + b, 0) / v.length) : null;
};

const CLOSED_ISSUE = new Set(['resolved', 'closed', 'cancelled', 'rejected']);
const HIGH = new Set(['high', 'critical', 'urgent']);
const DONE_PROJECT = new Set(['completed', 'complete', 'closed', 'cancelled']);
export const isCompletedStatus = (s: string | null | undefined) =>
  ['completed', 'complete', 'done', 'closed'].includes(lc(s));

export function plannedPercent(
  start: string | null,
  end: string | null,
  today: string,
): number | null {
  if (!start || !end) return null;
  const s = Date.parse(start);
  const e = Date.parse(end);
  const t = Date.parse(today);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return null;
  return r1(Math.min(100, Math.max(0, ((t - s) / (e - s)) * 100)));
}

export function projectPerformance(
  input: {
    projects: PProject[];
    milestones: PMilestone[];
    tasks: PTask[];
    inspections: PInspection[];
    issues: PIssue[];
  },
  today: string,
) {
  const byName = new Map<string, string>();
  for (const p of input.projects) {
    byName.set(lc(p.name), p.id);
    if (p.code) byName.set(lc(p.code), p.id);
  }
  const inspOf = (i: PInspection) => i.projectId || byName.get(lc(i.projectName)) || null;

  const rows = input.projects.map((p) => {
    const planned = plannedPercent(p.start, p.end, today);
    const ev = p.budget > 0 ? (p.progress / 100) * p.budget : null;
    const spi = planned !== null && planned > 0 ? r2(p.progress / planned) : null;
    const cpi = ev !== null && p.actualCost > 0 ? r2(ev / p.actualCost) : null;

    const ms = input.milestones.filter((m) => m.projectId === p.id);
    const done = ms.filter((m) => m.completedDate || isCompletedStatus(m.status));
    const judged = done.filter((m) => m.dueDate && m.completedDate);
    const onTime = judged.filter(
      (m) => (m.completedDate as string) <= (m.dueDate as string),
    ).length;
    const overdue = ms.filter(
      (m) => !(m.completedDate || isCompletedStatus(m.status)) && m.dueDate && m.dueDate < today,
    ).length;

    const insp = input.inspections.filter((i) => inspOf(i) === p.id);
    const checked = insp.reduce((s, i) => s + i.passed + i.failed, 0);
    const passRate =
      checked > 0 ? r1((insp.reduce((s, i) => s + i.passed, 0) / checked) * 100) : null;
    const defects = insp.reduce((s, i) => s + i.defects, 0);

    const issues = input.issues.filter((i) => {
      const ref = lc(i.projectRef);
      return !!ref && (ref === lc(p.code) || ref === lc(p.name));
    });
    const open = issues.filter((i) => !CLOSED_ISSUE.has(lc(i.status)));
    const openHigh = open.filter((i) => HIGH.has(lc(i.priority))).length;

    const tasks = input.tasks.filter((t) => t.projectId === p.id);
    const tasksDone = tasks.filter((t) => isCompletedStatus(t.status)).length;

    let status: HealthStatus;
    const reasons: string[] = [];
    if (DONE_PROJECT.has(lc(p.status))) status = 'closed';
    else if (planned === null && p.progress === 0 && !ms.length) status = 'not-started';
    else {
      if (spi !== null && spi < 0.8) reasons.push(`SPI ${spi}`);
      if (cpi !== null && cpi < 0.8) reasons.push(`CPI ${cpi}`);
      if (overdue >= 2) reasons.push(`${overdue} milestones overdue`);
      const critical = reasons.length > 0;
      if (!critical) {
        if (spi !== null && spi < 0.95) reasons.push(`SPI ${spi}`);
        if (cpi !== null && cpi < 0.95) reasons.push(`CPI ${cpi}`);
        if (overdue === 1) reasons.push('1 milestone overdue');
        if (openHigh > 0)
          reasons.push(`${openHigh} high-priority issue${openHigh > 1 ? 's' : ''} open`);
      }
      status = critical ? 'critical' : reasons.length ? 'at-risk' : 'on-track';
    }

    return {
      id: p.id,
      projectCode: p.code ?? '',
      projectName: p.name,
      projectStatus: p.status ?? '',
      client: p.client ?? null,
      manager: p.manager ?? null,
      start: p.start,
      end: p.end,
      progress: r1(p.progress),
      plannedProgress: planned,
      budget: r2(p.budget),
      earnedValue: ev === null ? null : r2(ev),
      actualCost: r2(p.actualCost),
      budgetUsedPct: p.budget > 0 ? r1((p.actualCost / p.budget) * 100) : null,
      spi,
      cpi,
      milestones: ms.length,
      milestonesDone: done.length,
      milestonesOnTime: judged.length ? r1((onTime / judged.length) * 100) : null,
      milestonesOverdue: overdue,
      inspections: insp.length,
      qualityPassRate: passRate,
      defects,
      openIssues: open.length,
      openHighIssues: openHigh,
      tasks: tasks.length,
      tasksDone,
      status,
      reasons,
    };
  });

  const live = rows.filter((r) => r.status !== 'closed');

  // Tasks closed per ISO-ish week (Monday start), last 8 weeks.
  const monday = (d: Date) =>
    new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)),
    );
  const thisWeek = monday(new Date(`${today}T00:00:00Z`));
  const weeks = Array.from(
    { length: 8 },
    (_, i) => new Date(thisWeek.getTime() - (7 - i) * 7 * DAY),
  );
  const velocity = weeks.map((w) => {
    const from = w.toISOString().slice(0, 10);
    const to = new Date(w.getTime() + 6 * DAY).toISOString().slice(0, 10);
    return {
      week: `${MONTHS[w.getUTCMonth()]} ${w.getUTCDate()}`,
      tasksClosed: input.tasks.filter(
        (t) => isCompletedStatus(t.status) && t.closedOn && t.closedOn >= from && t.closedOn <= to,
      ).length,
    };
  });

  // Quality by month, last 6 months.
  const t = new Date(`${today}T00:00:00Z`);
  const months = Array.from(
    { length: 6 },
    (_, i) => new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 5 + i, 1)),
  );
  const quality = months.map((m) => {
    const key = m.toISOString().slice(0, 7);
    const insp = input.inspections.filter((i) => (i.date ?? '').startsWith(key));
    const checked = insp.reduce((s, i) => s + i.passed + i.failed, 0);
    return {
      month: MONTHS[m.getUTCMonth()],
      inspections: insp.length,
      passRate: checked ? r1((insp.reduce((s, i) => s + i.passed, 0) / checked) * 100) : null,
      defects: insp.reduce((s, i) => s + i.defects, 0),
    };
  });

  const statusGroups = new Map<string, typeof rows>();
  for (const r of rows) {
    const k = r.projectStatus || 'unspecified';
    statusGroups.set(k, [...(statusGroups.get(k) ?? []), r]);
  }
  const byStage = [...statusGroups.entries()].map(([stage, g]) => ({
    stage,
    projects: g.length,
    avgSPI: avg(g.map((x) => x.spi)),
    avgCPI: avg(g.map((x) => x.cpi)),
  }));

  const evSum = live.reduce((s, r) => s + (r.earnedValue ?? 0), 0);
  const acSum = live.filter((r) => r.earnedValue !== null).reduce((s, r) => s + r.actualCost, 0);
  const msJudged = input.milestones.filter((m) => m.dueDate && m.completedDate);
  const insChecked = input.inspections.reduce((s, i) => s + i.passed + i.failed, 0);

  const summary = {
    projects: rows.length,
    live: live.length,
    onTrack: live.filter((r) => r.status === 'on-track').length,
    atRisk: live.filter((r) => r.status === 'at-risk').length,
    critical: live.filter((r) => r.status === 'critical').length,
    avgProgress: live.length ? r1(live.reduce((a, r) => a + r.progress, 0) / live.length) : null,
    tasksDone: rows.reduce((a, r) => a + r.tasksDone, 0),
    tasks: rows.reduce((a, r) => a + r.tasks, 0),
    avgSPI: avg(live.map((r) => r.spi)),
    avgCPI: avg(live.map((r) => r.cpi)),
    costVariance: acSum > 0 ? r2(evSum - acSum) : null,
    costVariancePct: acSum > 0 && evSum > 0 ? r1(((evSum - acSum) / evSum) * 100) : null,
    milestoneOnTime: msJudged.length
      ? r1(
          (msJudged.filter((m) => (m.completedDate as string) <= (m.dueDate as string)).length /
            msJudged.length) *
            100,
        )
      : null,
    milestonesJudged: msJudged.length,
    milestonesOverdue: rows.reduce((s, r) => s + r.milestonesOverdue, 0),
    qualityPassRate: insChecked
      ? r1((input.inspections.reduce((s, i) => s + i.passed, 0) / insChecked) * 100)
      : null,
    defectsPerInspection: input.inspections.length
      ? r2(input.inspections.reduce((s, i) => s + i.defects, 0) / input.inspections.length)
      : null,
    criticalDefects: input.inspections.reduce((s, i) => s + i.criticalDefects, 0),
    openIssues: rows.reduce((s, r) => s + r.openIssues, 0),
    openHighIssues: rows.reduce((s, r) => s + r.openHighIssues, 0),
    tasksClosedPerWeek: r1(velocity.reduce((s, v) => s + v.tasksClosed, 0) / velocity.length),
  };

  // Open milestones overdue or due in the next 30 days, soonest first.
  const nameOf = new Map(input.projects.map((p) => [p.id, p.name]));
  const horizon = new Date(Date.parse(today) + 30 * DAY).toISOString().slice(0, 10);
  const upcomingMilestones = input.milestones
    .filter(
      (m) => m.dueDate && m.dueDate <= horizon && !(m.completedDate || isCompletedStatus(m.status)),
    )
    .filter((m) => !DONE_PROJECT.has(lc(input.projects.find((p) => p.id === m.projectId)?.status)))
    .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
    .slice(0, 10)
    .map((m) => ({
      projectId: m.projectId,
      project: nameOf.get(m.projectId) ?? '',
      milestone: m.name ?? 'Milestone',
      date: m.dueDate as string,
      days: Math.round((Date.parse(m.dueDate as string) - Date.parse(today)) / DAY),
    }));

  return { asOf: today, summary, projects: rows, velocity, quality, byStage, upcomingMilestones };
}
