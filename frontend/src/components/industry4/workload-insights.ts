/**
 * Builds the workload balance view from shop-floor operations
 * (production/shop-floor-control) and work centres.
 *
 * - A team is a work centre; its members are the work centre's assigned
 *   operators plus anyone who logged an operation there.
 * - Capacity = work centre hours per day x working days in the timeframe.
 * - Allocated = standard minutes of open operations plus operations completed
 *   in the timeframe (actual minutes when no standard was set).
 * - Completed = actual minutes of operations completed in the timeframe.
 * - Efficiency = average recorded efficiency of those completed operations.
 */
import type {
  TeamMember,
  TeamWorkload,
  TimeframeType,
  WorkloadTask,
} from './WorkloadBalanceCharts';

export interface ShopFloorEntryLike {
  id: string;
  status?: string | null;
  workOrderId?: string | null;
  workOrderNumber?: string | null;
  operationName?: string | null;
  itemName?: string | null;
  workCenterId?: string | null;
  workCenterName?: string | null;
  operatorId?: string | null;
  operatorName?: string | null;
  startTime?: string | Date | null;
  endTime?: string | Date | null;
  createdAt?: string | Date | null;
  durationMinutes?: number | string | null;
  standardTimeMinutes?: number | string | null;
  efficiencyPercentage?: number | string | null;
}

export interface WorkCenterLike {
  id: string;
  workCenterName?: string | null;
  workCenterCode?: string | null;
  workingHoursPerDay?: number | string | null;
  workingDaysPerWeek?: number | string | null;
  assignedOperators?: { operatorId?: string; operatorName?: string; isPrimary?: boolean }[] | null;
}

export interface WorkOrderLike {
  id: string;
  priority?: string | null;
  plannedEndDate?: string | Date | null;
}

export const DEFAULT_HOURS_PER_DAY = 8;
export const DEFAULT_DAYS_PER_WEEK = 5;
const UNASSIGNED_TEAM = 'unassigned';

const OPEN = new Set(['pending', 'in progress', 'in_progress', 'paused']);
const DONE = new Set(['completed']);

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const status = (e: ShopFloorEntryLike) => String(e.status ?? '').trim().toLowerCase();
const time = (v: unknown): number | null => {
  if (!v) return null;
  const t = new Date(v as string).getTime();
  return Number.isFinite(t) ? t : null;
};
const hours = (minutes: number) => Math.round((minutes / 60) * 10) / 10;

export function timeframeDays(timeframe: TimeframeType): number {
  return timeframe === 'day' ? 1 : timeframe === 'week' ? 7 : 30;
}

/** Working days a work centre has inside the timeframe. */
export function workingDays(timeframe: TimeframeType, daysPerWeek: number): number {
  const perWeek = daysPerWeek > 0 ? Math.min(7, daysPerWeek) : DEFAULT_DAYS_PER_WEEK;
  if (timeframe === 'day') return 1;
  if (timeframe === 'week') return perWeek;
  return Math.round((perWeek * 30) / 7);
}

const memberKey = (e: { operatorId?: string | null; operatorName?: string | null }) =>
  (e.operatorId || '').trim() || (e.operatorName || '').trim().toLowerCase();

function normalisePriority(p?: string | null): WorkloadTask['priority'] {
  const v = String(p ?? '').toLowerCase();
  if (v === 'urgent' || v === 'critical') return 'urgent';
  if (v === 'high') return 'high';
  if (v === 'low') return 'low';
  return 'medium';
}

export interface WorkloadView {
  teams: TeamWorkload[];
  tasks: WorkloadTask[];
  /** Open operations nobody is assigned to (not on any member's load). */
  unassignedTasks: number;
}

export function toWorkload(
  entries: ShopFloorEntryLike[],
  workCenters: WorkCenterLike[],
  timeframe: TimeframeType,
  now: Date = new Date(),
  workOrders: WorkOrderLike[] = [],
): WorkloadView {
  const since = now.getTime() - timeframeDays(timeframe) * 86_400_000;
  const centres = new Map(workCenters.map((w) => [w.id, w]));
  const orders = new Map(workOrders.map((w) => [w.id, w]));

  type Acc = {
    member: TeamMember;
    allocatedMin: number;
    completedMin: number;
    efficiencies: number[];
  };
  const teams = new Map<string, { name: string; members: Map<string, Acc>; centre?: WorkCenterLike }>();

  const capacityFor = (centre?: WorkCenterLike) => {
    const perDay = num(centre?.workingHoursPerDay) || DEFAULT_HOURS_PER_DAY;
    return perDay * workingDays(timeframe, num(centre?.workingDaysPerWeek));
  };

  const team = (id: string, name: string, centre?: WorkCenterLike) => {
    let t = teams.get(id);
    if (!t) {
      t = { name, members: new Map(), centre };
      teams.set(id, t);
    }
    return t;
  };

  const member = (
    teamId: string,
    t: { name: string; members: Map<string, Acc>; centre?: WorkCenterLike },
    key: string,
    name: string,
    role: string,
  ) => {
    let m = t.members.get(key);
    if (!m) {
      m = {
        member: {
          id: `${teamId}:${key}`,
          name: name || 'Unnamed operator',
          role,
          department: t.name,
          capacity: capacityFor(t.centre),
          allocated: 0,
          completed: 0,
          efficiency: 0,
        },
        allocatedMin: 0,
        completedMin: 0,
        efficiencies: [],
      };
      t.members.set(key, m);
    }
    return m;
  };

  for (const wc of workCenters) {
    const t = team(wc.id, wc.workCenterName || wc.workCenterCode || 'Work centre', wc);
    for (const op of wc.assignedOperators ?? []) {
      const key = memberKey(op);
      if (!key) continue;
      member(wc.id, t, key, op.operatorName || '', op.isPrimary ? 'Primary operator' : 'Operator');
    }
  }

  const tasks: WorkloadTask[] = [];
  let unassignedTasks = 0;

  for (const e of entries) {
    const s = status(e);
    const open = OPEN.has(s);
    const done = DONE.has(s);
    if (!open && !done) continue;
    const finishedAt = time(e.endTime) ?? time(e.startTime) ?? time(e.createdAt);
    if (done && (finishedAt === null || finishedAt < since || finishedAt > now.getTime())) continue;

    const key = memberKey(e);
    if (!key) {
      if (open) unassignedTasks += 1;
      continue;
    }
    const centre = e.workCenterId ? centres.get(e.workCenterId) : undefined;
    const teamId = centre?.id ?? (e.workCenterId || UNASSIGNED_TEAM);
    const t = team(teamId, centre?.workCenterName || e.workCenterName || 'No work centre', centre);
    const m = member(teamId, t, key, e.operatorName || '', 'Operator');

    const standard = num(e.standardTimeMinutes);
    const actual = num(e.durationMinutes);
    m.allocatedMin += standard > 0 ? standard : done ? actual : 0;
    if (done) {
      m.completedMin += actual;
      const eff = num(e.efficiencyPercentage);
      if (eff > 0) m.efficiencies.push(eff);
    }

    if (open) {
      const wo = e.workOrderId ? orders.get(e.workOrderId) : undefined;
      const due = time(wo?.plannedEndDate);
      tasks.push({
        id: e.id,
        name: [e.workOrderNumber, e.operationName || e.itemName].filter(Boolean).join(' · ') || 'Operation',
        assignedTo: m.member.id,
        estimatedHours: hours(standard),
        completedHours: hours(actual),
        priority: normalisePriority(wo?.priority),
        dueDate: due === null ? null : new Date(due),
        status: s === 'pending' ? 'pending' : 'in_progress',
      });
    }
  }

  const result: TeamWorkload[] = [];
  for (const [teamId, t] of teams) {
    const members = [...t.members.values()].map((a) => ({
      ...a.member,
      allocated: hours(a.allocatedMin),
      completed: hours(a.completedMin),
      efficiency: a.efficiencies.length
        ? Math.round(a.efficiencies.reduce((x, y) => x + y, 0) / a.efficiencies.length)
        : 0,
    }));
    if (members.length === 0) continue;
    const measured = members.filter((m) => m.efficiency > 0);
    result.push({
      teamId,
      teamName: t.name,
      members: members.sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '')),
      totalCapacity: members.reduce((x, m) => x + m.capacity, 0),
      totalAllocated: Math.round(members.reduce((x, m) => x + m.allocated, 0) * 10) / 10,
      avgEfficiency: measured.length
        ? Math.round(measured.reduce((x, m) => x + m.efficiency, 0) / measured.length)
        : 0,
    });
  }
  result.sort((a, b) => (a.teamName ?? '').localeCompare(b.teamName ?? ''));
  return { teams: result, tasks, unassignedTasks };
}

/** Operator id/name to write back on a shop-floor entry when work moves. */
export function operatorFromMemberId(member: TeamMember): { operatorId?: string; operatorName: string } {
  const key = member.id.slice(member.id.indexOf(':') + 1);
  // Members keyed by name (no operator id on record) use the lower-cased name.
  const isName = key === member.name.trim().toLowerCase();
  return isName ? { operatorName: member.name } : { operatorId: key, operatorName: member.name };
}
