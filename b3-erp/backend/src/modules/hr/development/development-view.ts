/**
 * Individual development plans (IDPs) stored as `talent-development` rows in
 * hr_succession_plans. `data` holds the employee, target role, dates, mentor,
 * budget, skill gaps and a list of activities; everything shown on screen
 * (progress, status, spend, overdue items) is derived here from those facts.
 */

export const ACTIVITY_TYPES = [
  'training',
  'course',
  'mentoring',
  'project',
  'certification',
  'job_rotation',
  'workshop',
  'leadership_program',
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];
export const ACTIVITY_STATUSES = ['planned', 'in_progress', 'completed', 'cancelled'] as const;
export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number];
export const PLAN_STATES = ['active', 'completed', 'cancelled'] as const;

export interface Activity {
  id: string;
  title: string;
  type: ActivityType;
  status: ActivityStatus;
  startDate: string | null;
  endDate: string | null;
  cost: number;
  mentorName?: string;
  /** Mentor, host department/role (rotation) or provider (programs). */
  host?: string;
  notes?: string;
  completedAt?: string | null;
}

export interface SkillGap {
  skill: string;
  currentLevel: number;
  requiredLevel: number;
}

export interface PlanRecord {
  id: string;
  status?: string | null;
  data?: Record<string, any> | null;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
}

const day = (v: unknown): string | null => (v ? String(v).slice(0, 10) : null);
const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function activitiesOf(d: Record<string, any>): Activity[] {
  return (Array.isArray(d.activities) ? d.activities : []).map((a: any) => ({
    id: String(a?.id ?? ''),
    title: String(a?.title ?? ''),
    type: (ACTIVITY_TYPES as readonly string[]).includes(a?.type) ? a.type : 'training',
    status: (ACTIVITY_STATUSES as readonly string[]).includes(a?.status) ? a.status : 'planned',
    startDate: day(a?.startDate),
    endDate: day(a?.endDate),
    cost: num(a?.cost),
    mentorName: a?.mentorName ? String(a.mentorName) : undefined,
    host: a?.host ? String(a.host) : undefined,
    notes: a?.notes ? String(a.notes) : undefined,
    completedAt: a?.completedAt ?? null,
  }));
}

export function skillGapsOf(d: Record<string, any>): Array<SkillGap & { gap: number }> {
  return (Array.isArray(d.skillGaps) ? d.skillGaps : []).map((g: any) => {
    const currentLevel = num(g?.currentLevel);
    const requiredLevel = num(g?.requiredLevel);
    return {
      skill: String(g?.skill ?? ''),
      currentLevel,
      requiredLevel,
      gap: Math.max(0, requiredLevel - currentLevel),
    };
  });
}

/** An open activity whose end date has passed. */
export function isOverdue(a: Activity, today: string): boolean {
  return (a.status === 'planned' || a.status === 'in_progress') && !!a.endDate && a.endDate < today;
}

export type PlanStatus = 'not_started' | 'on_track' | 'at_risk' | 'completed' | 'cancelled';

export function planView(row: PlanRecord, now: Date = new Date()) {
  const d = row.data ?? {};
  const today = now.toISOString().slice(0, 10);
  const activities = activitiesOf(d);
  const live = activities.filter((a) => a.status !== 'cancelled');
  const done = live.filter((a) => a.status === 'completed').length;
  const progress = live.length ? Math.round((done / live.length) * 100) : 0;
  const overdue = live.filter((a) => isOverdue(a, today));
  const targetDate = day(d.targetDate);
  const state = (PLAN_STATES as readonly string[]).includes(String(row.status))
    ? String(row.status)
    : 'active';

  let status: PlanStatus;
  if (state === 'cancelled') status = 'cancelled';
  else if (state === 'completed') status = 'completed';
  else if (!live.some((a) => a.status !== 'planned'))
    status = overdue.length || (targetDate && targetDate < today) ? 'at_risk' : 'not_started';
  else if (overdue.length || (targetDate && targetDate < today && done < live.length))
    status = 'at_risk';
  else status = 'on_track';

  const spent = live
    .filter((a) => a.status === 'completed' || a.status === 'in_progress')
    .reduce((s, a) => s + a.cost, 0);
  const planned = live.reduce((s, a) => s + a.cost, 0);
  return {
    id: row.id,
    employeeId: String(d.employeeId ?? ''),
    employeeCode: String(d.employeeCode ?? ''),
    employeeName: String(d.employeeName ?? ''),
    currentRole: String(d.currentRole ?? ''),
    department: String(d.department ?? ''),
    targetRole: String(d.targetRole ?? ''),
    successionPlanId: d.successionPlanId ? String(d.successionPlanId) : null,
    objectives: Array.isArray(d.objectives) ? d.objectives.map(String) : [],
    startDate: day(d.startDate),
    targetDate,
    mentorName: String(d.mentorName ?? ''),
    mentorEmployeeId: d.mentorEmployeeId ? String(d.mentorEmployeeId) : null,
    budget: num(d.budget),
    plannedCost: planned,
    spent,
    overBudget: num(d.budget) > 0 && planned > num(d.budget),
    state,
    status,
    progress,
    activities,
    completedActivities: done,
    totalActivities: live.length,
    overdueActivities: overdue.map((a) => a.id),
    skillGaps: skillGapsOf(d),
    createdBy: String(d.createdBy ?? ''),
    updatedAt: row.updatedAt ? new Date(row.updatedAt as any).toISOString() : null,
  };
}

export type PlanView = ReturnType<typeof planView>;

export function developmentSummary(plans: PlanView[]) {
  const open = plans.filter((p) => p.state === 'active');
  const byStatus = (s: PlanStatus) => plans.filter((p) => p.status === s).length;
  return {
    total: plans.length,
    active: open.length,
    onTrack: byStatus('on_track'),
    atRisk: byStatus('at_risk'),
    notStarted: byStatus('not_started'),
    completed: byStatus('completed'),
    avgProgress: open.length
      ? Math.round(open.reduce((s, p) => s + p.progress, 0) / open.length)
      : 0,
    budget: open.reduce((s, p) => s + p.budget, 0),
    spent: open.reduce((s, p) => s + p.spent, 0),
  };
}

/**
 * Successor readiness: one row per successor named on a succession plan,
 * joined to the employee's talent assessment and development plan.
 */
export interface ReadinessInput {
  planId: string;
  positionTitle: string;
  department: string;
  criticality: string;
  successor: {
    employeeName: string;
    employeeCode: string;
    readiness: string;
    risk: string;
    priority: number;
  };
  developmentNeeds: string[];
}

export function readinessRows(
  inputs: ReadinessInput[],
  idps: PlanView[],
  talent: Array<{
    employeeCode: string;
    performance: string | null;
    potential: string;
    box: string;
    department: string;
    position: string;
  }>,
) {
  const idpByCode = new Map<string, PlanView>();
  for (const p of idps) {
    if (!p.employeeCode) continue;
    const prev = idpByCode.get(p.employeeCode);
    // Prefer an active plan, then the most recently updated one.
    if (
      !prev ||
      (prev.state !== 'active' && p.state === 'active') ||
      (prev.state === p.state && (p.updatedAt ?? '') > (prev.updatedAt ?? ''))
    )
      idpByCode.set(p.employeeCode, p);
  }
  const talentByCode = new Map(talent.map((t) => [t.employeeCode, t]));
  return inputs.map((i) => {
    const idp = idpByCode.get(i.successor.employeeCode) ?? null;
    const t = talentByCode.get(i.successor.employeeCode) ?? null;
    const gaps = [...i.developmentNeeds];
    for (const g of idp?.skillGaps ?? [])
      if (g.gap > 0 && !gaps.includes(g.skill)) gaps.push(g.skill);
    return {
      key: `${i.planId}:${i.successor.employeeCode || i.successor.employeeName}`,
      planId: i.planId,
      targetRole: i.positionTitle,
      targetDepartment: i.department,
      criticality: i.criticality,
      employeeName: i.successor.employeeName,
      employeeCode: i.successor.employeeCode,
      currentRole: t?.position ?? idp?.currentRole ?? '',
      department: t?.department ?? idp?.department ?? '',
      readiness: i.successor.readiness,
      risk: i.successor.risk,
      priority: i.successor.priority,
      performance: t?.performance ?? null,
      potential: t?.potential ?? null,
      box: t?.box ?? null,
      gapAreas: gaps,
      developmentPlan: idp
        ? {
            id: idp.id,
            status: idp.status,
            progress: idp.progress,
            targetDate: idp.targetDate,
            openActivities: idp.activities
              .filter((a) => a.status === 'planned' || a.status === 'in_progress')
              .map((a) => ({ title: a.title, status: a.status, endDate: a.endDate })),
          }
        : null,
    };
  });
}

/** Activities of one type across plans, with the plan's employee (mentoring, rotation, programs). */
export function activityRows(plans: PlanView[], type: ActivityType, now: Date = new Date()) {
  const today = now.toISOString().slice(0, 10);
  return plans.flatMap((p) =>
    p.activities
      .filter((a) => a.type === type)
      .map((a) => ({
        planId: p.id,
        planState: p.state,
        employeeId: p.employeeId,
        employeeCode: p.employeeCode,
        employeeName: p.employeeName,
        currentRole: p.currentRole,
        department: p.department,
        targetRole: p.targetRole,
        planMentor: p.mentorName,
        activity: a,
        host: a.host || (type === 'mentoring' ? a.mentorName || p.mentorName : '') || '',
        overdue: isOverdue(a, today),
      })),
  );
}
