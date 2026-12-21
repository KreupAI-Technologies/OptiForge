/**
 * Workflow report over the project schedule (pm_schedule_tasks): how each
 * phase runs against its baseline, where work is held up, monthly throughput
 * against what was due, and the load on each assignee.
 *
 * Days are calendar days, inclusive. A task's planned span is its baseline
 * when it has one, else its current dates. Its delay is, for a done task, how
 * far its end moved past the planned end; for an open task, how far today is
 * past its end date.
 */

export interface WTask {
  id: string;
  name: string;
  phase: string | null;
  status: string | null;
  progress: number;
  assignee: string | null;
  start: string | null; // YYYY-MM-DD
  end: string | null;
  baselineStart: string | null;
  baselineEnd: string | null;
}

const DAY = 86_400_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const r1 = (n: number) => Math.round(n * 10) / 10;
const lc = (s: string | null | undefined) => String(s ?? '').toLowerCase();
const day = (s: string | null | undefined) => (s ? String(s).slice(0, 10) : null);
const span = (a: string | null, b: string | null) => {
  if (!a || !b) return null;
  const d = Math.round((Date.parse(b) - Date.parse(a)) / DAY) + 1;
  return Number.isFinite(d) && d > 0 ? d : null;
};
const after = (a: string, b: string) =>
  Math.max(0, Math.round((Date.parse(a) - Date.parse(b)) / DAY));

export const isDone = (t: Pick<WTask, 'status' | 'progress'>) =>
  ['completed', 'complete', 'done', 'closed'].includes(lc(t.status)) || Number(t.progress) >= 100;
export const isBlocked = (t: Pick<WTask, 'status'>) =>
  lc(t.status).includes('block') || lc(t.status).includes('hold');

export function taskFacts(t: WTask, today: string) {
  const start = day(t.start);
  const end = day(t.end);
  const pStart = day(t.baselineStart) ?? start;
  const pEnd = day(t.baselineEnd) ?? end;
  const done = isDone(t);
  const planned = span(pStart, pEnd);
  const actual = done ? span(start, end) : start && start <= today ? span(start, today) : null;
  const delay = done
    ? end && pEnd
      ? after(end, pEnd)
      : 0
    : end && today > end
      ? after(today, end)
      : 0;
  return { done, planned, actual, delay, overdue: !done && !!end && today > end, end, pEnd };
}

export function workflowReport(tasks: WTask[], today: string, months = 6) {
  const facts = tasks.map((t) => ({ t, f: taskFacts(t, today) }));
  const phaseOf = (t: WTask) => (t.phase && t.phase.trim()) || 'Unassigned';
  const phases = new Map<string, typeof facts>();
  for (const x of facts) phases.set(phaseOf(x.t), [...(phases.get(phaseOf(x.t)) ?? []), x]);

  const avg = (xs: Array<number | null>) => {
    const v = xs.filter((n): n is number => n !== null);
    return v.length ? r1(v.reduce((a, b) => a + b, 0) / v.length) : null;
  };

  const firstStart =
    facts
      .map((x) => day(x.t.start))
      .filter((d): d is string => !!d)
      .sort()[0] ?? today;
  const stages = [...phases.entries()]
    .map(([phase, xs]) => {
      const starts = xs
        .map((x) => day(x.t.start))
        .filter((d): d is string => !!d)
        .sort();
      const ends = xs
        .map((x) => day(x.t.end))
        .filter((d): d is string => !!d)
        .sort();
      const planned = avg(xs.map((x) => x.f.planned));
      const actual = avg(xs.map((x) => x.f.actual));
      return {
        stage: phase,
        tasks: xs.length,
        done: xs.filter((x) => x.f.done).length,
        blocked: xs.filter((x) => isBlocked(x.t)).length,
        overdue: xs.filter((x) => x.f.overdue).length,
        progress: r1(
          xs.reduce((s, x) => s + Math.min(100, Number(x.t.progress) || (x.f.done ? 100 : 0)), 0) /
            xs.length,
        ),
        planned,
        actual,
        variance: planned !== null && actual !== null ? r1(actual - planned) : null,
        delayDays: xs.reduce((s, x) => s + x.f.delay, 0),
        start: starts[0] ?? null,
        end: ends[ends.length - 1] ?? null,
        offset: starts[0] ? after(starts[0], firstStart) : null,
        duration: span(starts[0] ?? null, ends[ends.length - 1] ?? null),
        items: xs
          .map((x) => ({
            id: x.t.id,
            name: x.t.name,
            status: x.t.status ?? '',
            assignee: x.t.assignee,
            due: x.f.end,
            delay: x.f.delay,
            blocked: isBlocked(x.t),
          }))
          .sort((a, b) => b.delay - a.delay || String(a.due).localeCompare(String(b.due))),
      };
    })
    .sort(
      (a, b) =>
        String(a.start ?? '9999').localeCompare(String(b.start ?? '9999')) ||
        a.stage.localeCompare(b.stage),
    );

  const totalDelay = stages.reduce((s, x) => s + x.delayDays, 0);
  const bottlenecks = stages
    .filter((s) => s.delayDays > 0 || s.blocked > 0)
    .map((s) => {
      const share = totalDelay ? s.delayDays / totalDelay : 0;
      return {
        stage: s.stage,
        delayDays: s.delayDays,
        overdue: s.overdue,
        blocked: s.blocked,
        impact:
          share >= 0.4 || s.blocked >= 2
            ? 'High'
            : share >= 0.15 || s.blocked === 1
              ? 'Medium'
              : 'Low',
        worst: s.items.filter((i) => i.delay > 0 || i.blocked).slice(0, 5),
      };
    })
    .sort((a, b) => b.delayDays - a.delayDays || b.blocked - a.blocked);

  const t = new Date(`${today}T00:00:00Z`);
  const throughput = Array.from({ length: months }, (_, i) => {
    const m = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - (months - 1) + i, 1));
    const key = m.toISOString().slice(0, 7);
    return {
      month: `${MONTHS[m.getUTCMonth()]}${m.getUTCFullYear() !== t.getUTCFullYear() ? ` ${String(m.getUTCFullYear()).slice(2)}` : ''}`,
      completed: facts.filter((x) => x.f.done && (x.f.end ?? '').startsWith(key)).length,
      due: facts.filter((x) => (x.f.pEnd ?? '').startsWith(key)).length,
    };
  });

  const people = new Map<string, typeof facts>();
  for (const x of facts) {
    const k = (x.t.assignee && x.t.assignee.trim()) || 'Unassigned';
    people.set(k, [...(people.get(k) ?? []), x]);
  }
  const assignees = [...people.entries()]
    .map(([assignee, xs]) => ({
      assignee,
      open: xs.filter((x) => !x.f.done).length,
      overdue: xs.filter((x) => x.f.overdue).length,
      done: xs.filter((x) => x.f.done).length,
      onTime: (() => {
        const d = xs.filter((x) => x.f.done && x.f.end && x.f.pEnd);
        return d.length ? r1((d.filter((x) => x.f.delay === 0).length / d.length) * 100) : null;
      })(),
    }))
    .sort((a, b) => b.open - a.open || b.overdue - a.overdue);

  const done = facts.filter((x) => x.f.done);
  const judged = done.filter((x) => x.f.end && x.f.pEnd);
  return {
    asOf: today,
    summary: {
      tasks: facts.length,
      done: done.length,
      open: facts.length - done.length,
      overdue: facts.filter((x) => x.f.overdue).length,
      blocked: facts.filter((x) => isBlocked(x.t)).length,
      onTimeRate: judged.length
        ? r1((judged.filter((x) => x.f.delay === 0).length / judged.length) * 100)
        : null,
      avgDelayDays: avg(facts.filter((x) => x.f.delay > 0).map((x) => x.f.delay)),
      baselined: tasks.filter((x) => x.baselineEnd).length,
    },
    stages,
    bottlenecks,
    throughput,
    assignees,
  };
}
