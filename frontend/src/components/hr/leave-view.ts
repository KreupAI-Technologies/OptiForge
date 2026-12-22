/**
 * Read model for the leave application page, built from the API rows:
 * hr/leave-applications (fromDate/toDate, approver1/2, final approver),
 * hr/employees/:id (department, designation), hr/leave-types and
 * hr/leave-balances (available includes days held by pending applications).
 */

export interface LeaveApplicationRow {
  id: string;
  applicationNumber?: string | null;
  employeeId: string;
  leaveTypeId?: string | null;
  fromDate?: string | Date | null;
  toDate?: string | Date | null;
  totalDays?: number | string | null;
  reason?: string | null;
  contactAddress?: string | null;
  contactPhone?: string | null;
  handoverTo?: string | null;
  applicationDate?: string | Date | null;
  createdAt?: string | Date | null;
  status?: string | null;
  approver1Name?: string | null;
  approver1Date?: string | Date | null;
  approver1Remarks?: string | null;
  approver2Name?: string | null;
  approver2Date?: string | Date | null;
  approver2Remarks?: string | null;
  finalApproverName?: string | null;
  finalApprovalDate?: string | Date | null;
  rejectionReason?: string | null;
  rejectedBy?: string | null;
  rejectedDate?: string | Date | null;
  cancellationReason?: string | null;
  cancelledBy?: string | null;
  cancelledDate?: string | Date | null;
  attachments?: { fileName?: string; fileUrl?: string; url?: string; name?: string }[] | string[] | null;
  metadata?: Record<string, any> | null;
}

export interface EmployeeRow {
  id: string;
  employeeCode?: string | null;
  fullName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  departmentId?: string | null;
  department?: { name?: string | null } | null;
  designation?: { title?: string | null } | null;
}

export interface LeaveTypeRow {
  id: string;
  name?: string | null;
  code?: string | null;
}

export interface LeaveBalanceRow {
  employeeId: string;
  leaveTypeId: string;
  year?: number | string | null;
  openingBalance?: number | string | null;
  allocated?: number | string | null;
  earned?: number | string | null;
  carriedForward?: number | string | null;
  used?: number | string | null;
  pending?: number | string | null;
  available?: number | string | null;
}

export type LeaveStatus = 'draft' | 'submitted' | 'approved' | 'rejected' | 'cancelled' | 'on hold';

export interface LeaveRequestView {
  id: string;
  number: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  position: string;
  leaveTypeId: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: LeaveStatus;
  appliedDate: string;
  approvedBy: string;
  approvedDate: string;
  rejectionReason: string;
  contactAddress: string;
  contactPhone: string;
  handoverTo: string;
  attachments: { name: string; url: string }[];
}

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const iso = (v: unknown): string => {
  if (!v) return '';
  const d = new Date(v as string);
  return Number.isFinite(d.getTime()) ? d.toISOString() : '';
};
/** Calendar day (YYYY-MM-DD) for date-only columns without a timezone shift. */
const day = (v: unknown): string => {
  if (!v) return '';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  const d = new Date(v as string);
  return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : '';
};

export function employeeName(e?: EmployeeRow | null): string {
  if (!e) return '';
  return e.fullName?.trim() || [e.firstName, e.lastName].filter(Boolean).join(' ').trim() || e.employeeCode || '';
}

export function toLeaveRequestView(
  app: LeaveApplicationRow,
  employee: EmployeeRow | null,
  leaveTypes: LeaveTypeRow[],
): LeaveRequestView {
  const type = leaveTypes.find((t) => t.id === app.leaveTypeId);
  const attachments = (app.attachments ?? [])
    .map((a: any) =>
      typeof a === 'string'
        ? { name: a.split('/').pop() || a, url: a }
        : { name: a?.fileName ?? a?.name ?? 'Attachment', url: a?.fileUrl ?? a?.url ?? '' },
    )
    .filter((a) => a.url);
  return {
    id: app.id,
    number: app.applicationNumber ?? '',
    employeeId: app.employeeId,
    employeeCode: employee?.employeeCode ?? '',
    employeeName: employeeName(employee),
    department: employee?.department?.name ?? '',
    position: employee?.designation?.title ?? '',
    leaveTypeId: app.leaveTypeId ?? '',
    leaveType: type?.name ?? '',
    startDate: day(app.fromDate),
    endDate: day(app.toDate),
    totalDays: num(app.totalDays),
    reason: app.reason ?? '',
    status: (String(app.status ?? 'draft').toLowerCase() as LeaveStatus),
    appliedDate: iso(app.applicationDate ?? app.createdAt),
    approvedBy: app.finalApproverName ?? '',
    approvedDate: iso(app.finalApprovalDate),
    rejectionReason: app.rejectionReason ?? '',
    contactAddress: app.contactAddress ?? '',
    contactPhone: app.contactPhone ?? '',
    handoverTo: app.handoverTo ?? '',
    attachments,
  };
}

export interface ApprovalStep {
  stage: string;
  by: string;
  at: string;
  note: string;
  state: 'done' | 'rejected' | 'cancelled' | 'waiting';
}

/** What actually happened to the application, in order. */
export function approvalSteps(app: LeaveApplicationRow): ApprovalStep[] {
  const steps: ApprovalStep[] = [];
  const status = String(app.status ?? '').toLowerCase();
  const submitted = iso(app.applicationDate ?? app.createdAt);
  steps.push({
    stage: status === 'draft' ? 'Draft saved' : 'Submitted',
    by: '',
    at: submitted,
    note: '',
    state: 'done',
  });
  if (app.approver1Name || app.approver1Date)
    steps.push({ stage: 'First approval', by: app.approver1Name ?? '', at: iso(app.approver1Date), note: app.approver1Remarks ?? '', state: 'done' });
  if (app.approver2Name || app.approver2Date)
    steps.push({ stage: 'Second approval', by: app.approver2Name ?? '', at: iso(app.approver2Date), note: app.approver2Remarks ?? '', state: 'done' });
  if (app.finalApproverName || app.finalApprovalDate)
    steps.push({ stage: 'Approved', by: app.finalApproverName ?? '', at: iso(app.finalApprovalDate), note: '', state: 'done' });
  if (status === 'rejected' || app.rejectedDate)
    steps.push({ stage: 'Rejected', by: app.rejectedBy ?? '', at: iso(app.rejectedDate), note: app.rejectionReason ?? '', state: 'rejected' });
  if (status === 'cancelled' || app.cancelledDate)
    steps.push({ stage: 'Cancelled', by: app.cancelledBy ?? '', at: iso(app.cancelledDate), note: app.cancellationReason ?? '', state: 'cancelled' });
  if (status === 'submitted' || status === 'on hold')
    steps.push({ stage: status === 'on hold' ? 'On hold' : 'Awaiting approval', by: '', at: '', note: '', state: 'waiting' });
  return steps;
}

/** Hours from submission to the final decision, or null while open. */
export function decisionHours(app: LeaveApplicationRow): number | null {
  const start = iso(app.applicationDate ?? app.createdAt);
  const end = iso(app.finalApprovalDate) || iso(app.rejectedDate);
  if (!start || !end) return null;
  return Math.max(0, Math.round(((new Date(end).getTime() - new Date(start).getTime()) / 3_600_000) * 10) / 10);
}

export interface BalanceView {
  leaveTypeId: string;
  leaveType: string;
  entitled: number;
  used: number;
  pending: number;
  free: number;
}

export function balanceRows(
  balances: LeaveBalanceRow[],
  leaveTypes: LeaveTypeRow[],
  employeeId: string,
  year: number,
): BalanceView[] {
  return balances
    .filter((b) => b.employeeId === employeeId && (b.year == null || num(b.year) === year))
    .map((b) => {
      const pending = num(b.pending);
      return {
        leaveTypeId: b.leaveTypeId,
        leaveType: leaveTypes.find((t) => t.id === b.leaveTypeId)?.name ?? 'Leave',
        entitled: num(b.openingBalance) + num(b.allocated) + num(b.earned) + num(b.carriedForward),
        used: num(b.used),
        pending,
        free: Math.round((num(b.available) - pending) * 10) / 10,
      };
    })
    .sort((a, b) => (a.leaveType ?? '').localeCompare(b.leaveType ?? ''));
}

export interface CoverageDay {
  date: string;
  weekday: string;
  colleaguesOnLeave: string[];
  /** Department colleagues (excluding the applicant) not on leave; null without headcount. */
  available: number | null;
}

const LIVE = new Set(['submitted', 'approved', 'on hold']);

/**
 * Department cover for each day of the leave (up to 31 days): which colleagues
 * also have submitted or approved leave that day.
 */
export function departmentCoverage(
  app: LeaveApplicationRow,
  colleagues: EmployeeRow[],
  colleagueLeave: LeaveApplicationRow[],
): CoverageDay[] {
  const from = day(app.fromDate);
  const to = day(app.toDate);
  if (!from || !to) return [];
  const others = colleagues.filter((c) => c.id !== app.employeeId);
  const byId = new Map(others.map((c) => [c.id, c]));
  const live = colleagueLeave.filter(
    (l) => l.id !== app.id && byId.has(l.employeeId) && LIVE.has(String(l.status ?? '').toLowerCase()),
  );
  const out: CoverageDay[] = [];
  const cursor = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (cursor <= end && out.length < 31) {
    const d = cursor.toISOString().slice(0, 10);
    const away = live.filter((l) => day(l.fromDate) <= d && d <= day(l.toDate));
    const names = [...new Set(away.map((l) => employeeName(byId.get(l.employeeId)) || 'Colleague'))];
    out.push({
      date: d,
      weekday: cursor.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' }),
      colleaguesOnLeave: names,
      available: others.length ? others.length - new Set(away.map((l) => l.employeeId)).size : null,
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return out;
}

export interface PolicyCheck {
  label: string;
  ok: boolean;
  detail: string;
}

export function policyChecks(view: LeaveRequestView, balances: BalanceView[]): PolicyCheck[] {
  const checks: PolicyCheck[] = [];
  const bal = balances.find((b) => b.leaveTypeId === view.leaveTypeId);
  if (bal) {
    // Days of a submitted application are already held in `pending`.
    const held = view.status === 'submitted' || view.status === 'on hold';
    const free = held ? bal.free + view.totalDays : bal.free;
    checks.push({
      label: 'Balance',
      ok: view.status === 'approved' || free >= view.totalDays,
      detail: `${free} day(s) of ${bal.leaveType} free before this request, ${view.totalDays} requested`,
    });
  } else {
    checks.push({ label: 'Balance', ok: false, detail: `No ${view.leaveType || 'leave'} balance on record for this year` });
  }
  if (view.appliedDate && view.startDate) {
    const notice = Math.floor(
      (new Date(`${view.startDate}T00:00:00Z`).getTime() - new Date(view.appliedDate.slice(0, 10) + 'T00:00:00Z').getTime()) / 86_400_000,
    );
    checks.push({
      label: 'Notice',
      ok: notice >= 0,
      detail: notice >= 0 ? `Applied ${notice} day(s) before the leave starts` : `Applied ${-notice} day(s) after the leave started`,
    });
  }
  checks.push({
    label: 'Handover',
    ok: Boolean(view.handoverTo),
    detail: view.handoverTo ? `Work handed over to ${view.handoverTo}` : 'No handover recorded',
  });
  return checks;
}
