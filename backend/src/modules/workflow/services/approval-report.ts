import { ApprovalStep } from '../entities/approval-step.entity';
import { WorkflowApproval } from '../entities/workflow-approval.entity';
import { trackStep } from './sla.service';

/**
 * The approval report behind the admin workflow screens (overview, SLA
 * analytics, delay analysis). Pure: it is worked out from recorded approvals
 * and their steps. A measure with nothing to measure is null, never a default.
 */
export type SlaPosition = 'onTime' | 'approaching' | 'breached';

export interface ApprovalReport {
  days: number;
  from: string;
  to: string;
  summary: {
    total: number;
    completed: number;
    onTime: number;
    approaching: number;
    breached: number;
    /** Approvals never past a deadline, percent of all. */
    complianceRate: number | null;
    /** Hours from request to final decision; cancelled approvals left out. */
    averageApprovalHours: number | null;
    /** Hours from a step being reached to its approver deciding. */
    averageResponseHours: number | null;
  };
  /** Approvals open now, however long ago they were raised. */
  waiting: { open: number; approaching: number; overdue: number };
  byType: Array<{
    approvalType: string;
    total: number;
    onTime: number;
    approaching: number;
    breached: number;
    averageHours: number | null;
    complianceRate: number | null;
  }>;
  trend: Array<{
    from: string;
    to: string;
    total: number;
    onTime: number;
    approaching: number;
    breached: number;
    complianceRate: number | null;
  }>;
  approvers: Array<{
    approverId: string;
    approverName: string;
    role: string | null;
    tasks: number;
    onTime: number;
    averageResponseHours: number | null;
    complianceRate: number | null;
  }>;
  delays: Array<{
    approvalType: string;
    stage: string;
    delayCount: number;
    /** Of these, steps still waiting for a decision. */
    stillWaiting: number;
    averageDelayHours: number;
    maxDelayHours: number;
    /** What approvers wrote on the late decisions, latest first. */
    comments: string[];
  }>;
  activity: Array<{
    type: 'created' | 'approved' | 'rejected' | 'cancelled' | 'breached';
    approvalId: string;
    approvalType: string;
    description: string | null;
    actor: string | null;
    at: string;
  }>;
}

interface StepRun {
  step: ApprovalStep;
  startTime: Date;
  dueTime: Date;
  endTime?: Date;
  position: SlaPosition;
  delayHours: number;
}

interface ApprovalRun {
  approval: WorkflowApproval;
  steps: StepRun[];
  open: boolean;
  position: SlaPosition;
  hours: number | null;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const ACTIVITY_LIMIT = 10;
const COMMENT_LIMIT = 3;

const round1 = (n: number) => Math.round(n * 10) / 10;
const average = (values: number[]): number | null =>
  values.length ? round1(values.reduce((sum, v) => sum + v, 0) / values.length) : null;
const share = (part: number, total: number): number | null =>
  total ? round1((part / total) * 100) : null;

function groupBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) groups.set(key(row), [...(groups.get(key(row)) ?? []), row]);
  return groups;
}

function toRun(approval: WorkflowApproval, now: Date): ApprovalRun {
  const open = approval.status === 'pending' || approval.status === 'in_review';
  const closedAt = approval.completedAt ? new Date(approval.completedAt) : undefined;
  // The clock of a step nobody decided stops when its approval is closed.
  const until = open ? now : (closedAt ?? now);
  // A rejection ends the approval: the steps after it never got their turn.
  const rejectedAt = Math.min(
    ...(approval.steps ?? []).filter((s) => s.status === 'rejected').map((s) => s.stepNumber),
  );
  const steps = (approval.steps ?? []).flatMap((step): StepRun[] => {
    if (step.stepNumber > rejectedAt) return [];
    const sla = trackStep(approval, step.stepNumber, until);
    if (!sla) return []; // not reached yet
    const decidedAt =
      step.status !== 'pending' && step.decidedAt ? new Date(step.decidedAt) : undefined;
    const late = (decidedAt ?? until).getTime() - sla.dueTime.getTime();
    return [
      {
        step,
        startTime: sla.startTime,
        dueTime: sla.dueTime,
        endTime: decidedAt ?? (open ? undefined : until),
        position:
          late >= 0
            ? 'breached'
            : open && !decidedAt && sla.status === 'warning'
              ? 'approaching'
              : 'onTime',
        delayHours: Math.max(0, late) / HOUR_MS,
      },
    ];
  });
  const has = (position: SlaPosition) => steps.some((s) => s.position === position);
  return {
    approval,
    steps,
    open,
    position: has('breached') ? 'breached' : has('approaching') ? 'approaching' : 'onTime',
    hours:
      !open && closedAt && approval.status !== 'cancelled'
        ? (closedAt.getTime() - approval.createdAt.getTime()) / HOUR_MS
        : null,
  };
}

function positions(runs: ApprovalRun[]) {
  const count = (position: SlaPosition) => runs.filter((r) => r.position === position).length;
  const breached = count('breached');
  return {
    total: runs.length,
    onTime: count('onTime'),
    approaching: count('approaching'),
    breached,
    complianceRate: share(runs.length - breached, runs.length),
  };
}

const hoursOf = (runs: ApprovalRun[]) =>
  runs.map((r) => r.hours).filter((h): h is number => h !== null);

/** Steps the approver decided themselves (a skipped step was not their decision). */
const responseHours = (steps: StepRun[]) =>
  steps
    .filter((s) => s.endTime && (s.step.status === 'approved' || s.step.status === 'rejected'))
    .map((s) => (s.endTime!.getTime() - s.startTime.getTime()) / HOUR_MS);

/**
 * Days for a week, weeks up to a quarter, 30-day spans beyond that. The last
 * one ends now; the first takes the days that do not fill a span of their own.
 */
function trendOf(runs: ApprovalRun[], days: number, now: Date): ApprovalReport['trend'] {
  const span = (days <= 7 ? 1 : days <= 92 ? 7 : 30) * DAY_MS;
  const first = now.getTime() - days * DAY_MS;
  const buckets: ApprovalReport['trend'] = [];
  for (let end = now.getTime(), start = first; end > first; end = start) {
    start = end - span - first < span ? first : end - span;
    const inside = runs.filter((r) => {
      const at = r.approval.createdAt.getTime();
      return (at > start || (at === start && start === first)) && at <= end;
    });
    buckets.unshift({
      from: new Date(start).toISOString(),
      to: new Date(end).toISOString(),
      ...positions(inside),
    });
  }
  return buckets;
}

function delaysOf(runs: ApprovalRun[]): ApprovalReport['delays'] {
  const late = runs.flatMap((run) =>
    run.steps
      .filter((s) => s.position === 'breached')
      .map((s) => ({
        ...s,
        approvalType: run.approval.approvalType,
        stage: s.step.approverRole || `Step ${s.step.stepNumber}`,
      })),
  );
  return [...groupBy(late, (s) => JSON.stringify([s.approvalType, s.stage])).values()]
    .map((list) => {
      const hours = list.map((s) => s.delayHours);
      const comments = list
        .filter((s) => s.step.comments?.trim())
        .sort((a, b) => (b.endTime?.getTime() ?? 0) - (a.endTime?.getTime() ?? 0))
        .map((s) => s.step.comments.trim());
      return {
        approvalType: list[0].approvalType,
        stage: list[0].stage,
        delayCount: list.length,
        stillWaiting: list.filter((s) => !s.endTime).length,
        averageDelayHours: average(hours) ?? 0,
        maxDelayHours: round1(Math.max(...hours)),
        comments: [...new Set(comments)].slice(0, COMMENT_LIMIT),
      };
    })
    .sort((a, b) => b.delayCount - a.delayCount || b.averageDelayHours - a.averageDelayHours);
}

function approversOf(
  runs: ApprovalRun[],
  names: ReadonlyMap<string, string>,
): ApprovalReport['approvers'] {
  const tasks = runs.flatMap((r) => r.steps).filter((s) => s.step.status !== 'skipped');
  return [...groupBy(tasks, (s) => s.step.approverId).entries()]
    .map(([approverId, list]) => {
      const onTime = list.filter((s) => s.position !== 'breached').length;
      return {
        approverId,
        approverName: names.get(approverId) ?? approverId,
        role: list.find((s) => s.step.approverRole)?.step.approverRole ?? null,
        tasks: list.length,
        onTime,
        averageResponseHours: average(responseHours(list)),
        complianceRate: share(onTime, list.length),
      };
    })
    .sort((a, b) => b.tasks - a.tasks || a.approverName.localeCompare(b.approverName));
}

function activityOf(
  runs: ApprovalRun[],
  names: ReadonlyMap<string, string>,
  now: Date,
): ApprovalReport['activity'] {
  const nameOf = (id?: string | null) => (id ? (names.get(id) ?? id) : null);
  return runs
    .flatMap(({ approval, steps }) => {
      const entry = (
        type: ApprovalReport['activity'][number]['type'],
        at: Date,
        actor: string | null,
      ) => ({
        type,
        approvalId: approval.id,
        approvalType: approval.approvalType,
        description: approval.description ?? null,
        actor,
        at,
      });
      const entries = [entry('created', approval.createdAt, nameOf(approval.createdBy))];
      for (const s of steps) {
        const { status, approverId } = s.step;
        if (s.position === 'breached')
          entries.push(entry('breached', s.dueTime, nameOf(approverId)));
        if (s.endTime && (status === 'approved' || status === 'rejected')) {
          entries.push(entry(status, s.endTime, nameOf(approverId)));
        }
      }
      if (approval.status === 'cancelled' && approval.completedAt) {
        entries.push(entry('cancelled', new Date(approval.completedAt), null));
      }
      return entries;
    })
    .filter((e) => e.at <= now)
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, ACTIVITY_LIMIT)
    .map((e) => ({ ...e, at: e.at.toISOString() }));
}

/** @param approvals those raised in the last `days` days and any older ones still open, with their steps */
export function approvalReport(
  approvals: WorkflowApproval[],
  days: number,
  names: ReadonlyMap<string, string>,
  now: Date,
): ApprovalReport {
  const from = new Date(now.getTime() - days * DAY_MS);
  const all = approvals.map((a) => toRun(a, now));
  const runs = all.filter((r) => r.approval.createdAt >= from);
  const open = all.filter((r) => r.open);
  const waitingAt = (position: SlaPosition) =>
    open.filter((r) => r.steps.some((s) => !s.endTime && s.position === position)).length;
  return {
    days,
    from: from.toISOString(),
    to: now.toISOString(),
    summary: {
      ...positions(runs),
      completed: runs.filter((r) => !r.open).length,
      averageApprovalHours: average(hoursOf(runs)),
      averageResponseHours: average(responseHours(runs.flatMap((r) => r.steps))),
    },
    waiting: {
      open: open.length,
      approaching: waitingAt('approaching'),
      overdue: waitingAt('breached'),
    },
    byType: [...groupBy(runs, (r) => r.approval.approvalType || 'Unspecified').entries()]
      .map(([approvalType, list]) => ({
        approvalType,
        ...positions(list),
        averageHours: average(hoursOf(list)),
      }))
      .sort((a, b) => b.total - a.total || a.approvalType.localeCompare(b.approvalType)),
    trend: trendOf(runs, days, now),
    approvers: approversOf(runs, names),
    delays: delaysOf(runs),
    activity: activityOf(runs, names, now),
  };
}
