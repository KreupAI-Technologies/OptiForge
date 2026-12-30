import type { AddRootCauseData, CreateRCAData, RCAInvestigation, UpdateActionStatusData } from './DowntimeRCAModals';

type Row = Record<string, any>;

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const list = (v: unknown): Row[] => (Array.isArray(v) ? v : []);
const name = (m: unknown) => (m && typeof m === 'object' ? text((m as Row).name) : text(m));

const STATUS: Record<string, RCAInvestigation['status']> = {
  open: 'open',
  in_progress: 'investigating',
  completed: 'completed',
  closed: 'implemented',
};

const DONE = new Set(['completed', 'done', 'closed']);
const ACTIVE = new Set(['in-progress', 'in_progress', 'in progress']);

function toAction(a: Row, i: number) {
  const status = text(a.status).toLowerCase();
  return {
    ...a,
    id: text(a.id ?? i),
    action: text(a.action),
    assignedTo: text(a.assignedTo ?? a.owner),
    targetDate: text(a.targetDate ?? a.dueDate),
    status: (DONE.has(status) ? 'completed' : ACTIVE.has(status) ? 'in-progress' : 'pending') as
      'pending' | 'in-progress' | 'completed',
    completionDate: a.completionDate ?? a.completedDate ?? null,
    priority: text(a.priority),
    actualCost: a.actualCost ?? undefined,
  };
}

/** The analysis a screen shows, from the record the API keeps. */
export function toInvestigation(r: Row): RCAInvestigation & { currency?: string } {
  const downtime: Row = r.downtimeRecord ?? {};
  // An analysis written as one text has a root cause but no "5 whys" rows.
  const causes = list(r.rootCauses).length
    ? list(r.rootCauses)
    : r.rootCause
      ? [{ id: 'root-cause', cause: r.rootCause, category: '', whyLevels: [], contribution: 100 }]
      : [];
  return {
    id: text(r.id),
    rcaNumber: text(r.rcaNumber),
    downtimeEvent: text(r.downtimeEvent || downtime.downtimeNumber || r.title),
    equipment: text(r.equipment || downtime.machineName || downtime.workCenterName),
    incidentDate: text(r.incidentDate || downtime.startTime || r.analysisDate),
    severity: text(r.severity || downtime.severity || 'medium'),
    status: STATUS[r.status] ?? 'open',
    investigationLead: text(r.leadInvestigator),
    teamMembers: list(r.teamMembers).map(name).filter(Boolean),
    problemStatement: text(r.problemStatement),
    immediateActions: list(r.immediateActions).map(name).filter(Boolean),
    rootCauses: causes.map((c, i) => ({
      id: text(c.id ?? i),
      whyLevels: list(c.whyLevels).map(text),
      cause: text(c.cause),
      category: text(c.category),
      contribution: Number(c.contribution ?? 0),
    })),
    correctiveActions: list(r.correctiveActions).map(toAction) as RCAInvestigation['correctiveActions'],
    preventiveActions: list(r.preventiveActions).map((a, i) => ({
      ...toAction(a, i),
      recurrenceType: a.recurrenceType === 'recurring' ? 'recurring' : 'one-time',
    })) as RCAInvestigation['preventiveActions'],
    estimatedCost: Number(r.estimatedCost ?? 0),
    actualCost: r.actualCost === null || r.actualCost === undefined ? null : Number(r.actualCost),
    targetCloseDate: text(r.targetCloseDate),
    actualCloseDate: r.actualCloseDate ?? null,
    verifiedBy: r.verifiedBy ?? null,
    verificationDate: r.verificationDate ?? null,
    effectivenessRating: r.effectivenessRating ?? null,
    lessonsLearned: list(r.lessonsLearned).map(text).join('\n') || null,
    currency: r.currency,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

/** What to send for the New and Edit dialogs. */
export function toRcaBody(data: CreateRCAData, downtime?: Row): Row {
  return {
    downtimeRecordId: UUID.test(data.downtimeEventId) ? data.downtimeEventId : undefined,
    ...(downtime
      ? {
          downtimeEvent: downtime.downtimeNumber,
          equipment: downtime.machineName ?? downtime.workCenterName,
          incidentDate: downtime.startTime,
        }
      : {}),
    leadInvestigator: data.investigationLead || undefined,
    teamMembers: data.teamMembers,
    problemStatement: data.problemStatement,
    targetCloseDate: data.targetCloseDate || undefined,
    estimatedCost: data.estimatedCost,
    severity: data.priority,
  };
}

let made = 0;
const newId = () => `${Date.now().toString(36)}-${++made}`;

/** The saved root causes with one more; the last "why" is the cause itself. */
export function withRootCause(record: Row, data: AddRootCauseData): Row {
  const whyLevels = data.whyLevels.map((w) => w.trim()).filter(Boolean);
  const cause = whyLevels[whyLevels.length - 1] ?? '';
  return {
    rootCauses: [...list(record.rootCauses), { id: newId(), ...data, whyLevels, cause }],
    rootCause: cause || undefined,
  };
}

export function withPreventiveAction(record: Row, data: Row): Row {
  return { preventiveActions: [...list(record.preventiveActions), { id: newId(), status: 'pending', ...data }] };
}

/** The list with one action's progress changed; rows without an id are found by position. */
export function withActionStatus(
  record: Row,
  type: 'corrective' | 'preventive',
  actionId: string,
  data: UpdateActionStatusData
): Row {
  const key = type === 'corrective' ? 'correctiveActions' : 'preventiveActions';
  const { attachments: _files, ...changes } = data;
  return {
    [key]: list(record[key]).map((a, i) => (text(a.id ?? i) === actionId ? { ...a, ...changes } : a)),
  };
}
