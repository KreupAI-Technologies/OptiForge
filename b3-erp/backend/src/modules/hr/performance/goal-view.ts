/**
 * Goals live in hr_performance_goals as recordType my-goal / team-goal /
 * department-goal (set-goal = older individual goals) with `data` holding
 * owner, employeeId, department, dueDate, weight, target, priority, progress
 * and the progress `updates` log (see PerformanceWorkflowService.goalProgress).
 * The same table also holds feedback rows, which are not goals.
 *
 * Health is derived, never stored:
 *   completed  progress 100 or status completed
 *   draft      status draft (not submitted)
 *   cancelled  status cancelled
 *   overdue    past the due date and not complete
 *   at_risk    less progress than the share of time elapsed minus 25 points
 *   on_track   otherwise (also when no due date is set)
 */

export const GOAL_LEVELS: Record<string, 'individual' | 'team' | 'department'> = {
  'my-goal': 'individual',
  'set-goal': 'individual',
  'team-goal': 'team',
  'department-goal': 'department',
};
export const GOAL_RECORD_TYPES = Object.keys(GOAL_LEVELS);
export type GoalScope = 'mine' | 'team' | 'department' | 'all';
export type GoalHealth = 'completed' | 'draft' | 'cancelled' | 'overdue' | 'at_risk' | 'on_track';

/** How far progress may trail the elapsed share of the goal's time before it is at risk. */
export const AT_RISK_GAP = 25;

export interface GoalRow {
  id: string;
  recordType: string;
  title?: string | null;
  status?: string | null;
  data?: Record<string, any> | null;
  createdAt?: Date | string | null;
}

export interface GoalView {
  id: string;
  recordType: string;
  level: 'individual' | 'team' | 'department';
  title: string;
  description: string;
  owner: string | null;
  employeeId: string | null;
  department: string | null;
  priority: string;
  weight: number | null;
  target: string | null;
  startDate: string | null;
  dueDate: string | null;
  progress: number;
  status: string;
  health: GoalHealth;
  parentGoalId: string | null;
  updates: number;
  lastUpdate: string | null;
}

const day = (v: unknown): string | null => {
  if (!v) return null;
  const d = new Date(v as any);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

export function goalHealth(
  g: { status: string; progress: number; startDate: string | null; dueDate: string | null },
  today: string,
): GoalHealth {
  const status = g.status.toLowerCase();
  if (g.progress >= 100 || status === 'completed') return 'completed';
  if (status === 'cancelled') return 'cancelled';
  if (status === 'draft') return 'draft';
  if (!g.dueDate) return 'on_track';
  if (g.dueDate < today) return 'overdue';
  if (g.startDate && g.startDate < g.dueDate) {
    const span = Date.parse(g.dueDate) - Date.parse(g.startDate);
    const elapsed = Math.min(Math.max(Date.parse(today) - Date.parse(g.startDate), 0), span);
    const elapsedPct = (elapsed / span) * 100;
    if (elapsedPct - g.progress > AT_RISK_GAP) return 'at_risk';
  }
  return 'on_track';
}

/** set-goal rows carried their level in data.category. */
function levelOf(row: GoalRow): GoalView['level'] {
  const category = String(row.data?.category ?? '').toLowerCase();
  if (row.recordType === 'set-goal' && (category === 'team' || category === 'department'))
    return category;
  return GOAL_LEVELS[row.recordType] ?? 'individual';
}

export function goalView(row: GoalRow, today: string): GoalView {
  const d = row.data ?? {};
  const progress = Math.min(Math.max(Number(d.progress ?? 0) || 0, 0), 100);
  const startDate = day(d.startDate) ?? day(row.createdAt);
  const dueDate = day(d.dueDate ?? d.endDate);
  const status = String(row.status ?? d.status ?? 'not_started');
  const updates: any[] = Array.isArray(d.updates) ? d.updates : [];
  const weight = Number(d.weight);
  return {
    id: row.id,
    recordType: row.recordType,
    level: levelOf(row),
    title: String(row.title ?? d.title ?? 'Untitled goal'),
    description: String(d.description ?? ''),
    owner: d.owner ?? d.ownerName ?? d.employeeName ?? null,
    employeeId: d.employeeId ?? null,
    department: d.department ?? d.departmentName ?? null,
    priority: String(d.priority ?? 'medium'),
    weight: Number.isFinite(weight) ? weight : null,
    target: d.target ?? (Array.isArray(d.kpis) && d.kpis.length ? d.kpis.join('; ') : null),
    startDate,
    dueDate,
    progress,
    status,
    health: goalHealth({ status, progress, startDate, dueDate }, today),
    parentGoalId: d.parentGoalId ?? null,
    updates: updates.length,
    lastUpdate: updates.length ? String(updates[updates.length - 1]?.at ?? '') || null : null,
  };
}

/**
 * Goals in a scope: mine = owned by the signed-in employee (none without an
 * employee link), team / department = goals at that level, all = every goal.
 */
export function goalsInScope(
  rows: GoalRow[],
  scope: GoalScope,
  myEmployeeId: string | null,
  today: string,
): GoalView[] {
  const views = rows.filter((r) => GOAL_LEVELS[r.recordType]).map((r) => goalView(r, today));
  const picked =
    scope === 'mine'
      ? myEmployeeId
        ? views.filter((g) => g.employeeId === myEmployeeId)
        : []
      : scope === 'team'
        ? views.filter((g) => g.level === 'team')
        : scope === 'department'
          ? views.filter((g) => g.level === 'department')
          : views;
  return picked.sort(
    (a, b) =>
      (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || a.title.localeCompare(b.title),
  );
}
