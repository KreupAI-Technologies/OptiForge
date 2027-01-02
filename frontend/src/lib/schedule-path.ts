/** A task of a project schedule, as far as its dates and links go. */
export interface PathTask {
  id: string;
  startDate: string;
  endDate: string;
  /** Ids of the tasks that come before this one. */
  dependencies?: string[] | null;
}

const DAY = 86_400_000;
const at = (date: string) => new Date(`${String(date).slice(0, 10)}T00:00:00Z`).getTime();

/** A date moved by a number of days, as YYYY-MM-DD. */
export const shiftDate = (date: string, days: number): string =>
  new Date(at(date) + days * DAY).toISOString().slice(0, 10);

/**
 * How many days each task can slip before it moves a task that follows it, or
 * the end of the schedule. Zero means the task is on the critical path.
 */
export function slackDays(tasks: PathTask[]): Map<string, number> {
  const dated = tasks.filter((t) => Number.isFinite(at(t.startDate)) && Number.isFinite(at(t.endDate)));
  const finish = Math.max(...dated.map((t) => at(t.endDate)));
  const slack = new Map<string, number>();
  const visit = (task: PathTask, seen: Set<string>): number => {
    const known = slack.get(task.id);
    if (known !== undefined) return known;
    const next = seen.has(task.id) ? [] : dated.filter((t) => t.dependencies?.includes(task.id));
    const path = new Set(seen).add(task.id);
    const days = next.length
      ? Math.min(
          ...next.map((t) => visit(t, path) + Math.max(0, Math.round((at(t.startDate) - at(task.endDate)) / DAY) - 1)),
        )
      : Math.round((finish - at(task.endDate)) / DAY);
    slack.set(task.id, days);
    return days;
  };
  dated.forEach((t) => visit(t, new Set()));
  return slack;
}

/** The tasks that follow the given ones, directly or through other tasks. */
export function followers(tasks: PathTask[], ids: Iterable<string>): Set<string> {
  const found = new Set<string>(ids);
  for (let grew = true; grew; ) {
    grew = false;
    for (const t of tasks) {
      if (!found.has(t.id) && t.dependencies?.some((d) => found.has(d))) {
        found.add(t.id);
        grew = true;
      }
    }
  }
  return found;
}
