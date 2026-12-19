/**
 * Team panel on CRM Activities: per assignee, counted from the activity
 * records themselves (the team analytics endpoint reports leads, not tasks).
 */

export interface TeamActivityInput {
  type: 'meeting' | 'call' | 'email' | 'task';
  assignedTo: string;
  status: string;
  dueDate: string;
  completedDate?: string;
}

export interface TeamActivitySummary {
  id: string;
  name: string;
  avatar: string;
  role: string;
  tasksCompleted: number;
  tasksTotal: number;
  meetingsToday: number;
  callsToday: number;
  emailsSent: number;
  /** Completed share of assigned activities, percent. */
  productivityScore: number;
}

const sameDay = (iso: string | undefined, now: Date) => {
  if (!iso) return false;
  const d = new Date(iso);
  return (
    !Number.isNaN(d.getTime()) &&
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
};

export function teamActivity(
  activities: TeamActivityInput[],
  nameOf: (key: string) => string = (k) => k,
  now: Date = new Date(),
): TeamActivitySummary[] {
  const byOwner = new Map<string, TeamActivityInput[]>();
  for (const a of activities) {
    const key = (a.assignedTo || '').trim();
    if (!key) continue;
    byOwner.set(key, [...(byOwner.get(key) ?? []), a]);
  }
  return Array.from(byOwner.entries())
    .map(([key, list]) => {
      const name = nameOf(key) || key;
      const done = list.filter((a) => a.status === 'completed').length;
      return {
        id: key,
        name,
        avatar: name
          .split(/\s+/)
          .map((p) => p.charAt(0))
          .join('')
          .slice(0, 2)
          .toUpperCase(),
        role: '',
        tasksCompleted: done,
        tasksTotal: list.length,
        meetingsToday: list.filter((a) => a.type === 'meeting' && sameDay(a.dueDate, now)).length,
        callsToday: list.filter((a) => a.type === 'call' && sameDay(a.completedDate ?? a.dueDate, now)).length,
        emailsSent: list.filter((a) => a.type === 'email' && a.status === 'completed').length,
        productivityScore: list.length ? Math.round((done / list.length) * 100) : 0,
      };
    })
    .sort((a, b) => b.tasksTotal - a.tasksTotal);
}
