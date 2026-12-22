'use client';

import { dateTimeText } from '@/lib/date-text';
import React, { use, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  Edit2,
  FileText,
  Send,
  Trash2,
  User,
  XCircle,
} from 'lucide-react';
import apiClient from '@/lib/api-client';
import { LeaveService } from '@/services/leave.service';
import { AttachmentsService } from '@/services/attachments.service';
import {
  approvalSteps,
  balanceRows,
  decisionHours,
  departmentCoverage,
  policyChecks,
  toLeaveRequestView,
  type EmployeeRow,
  type LeaveApplicationRow,
  type LeaveBalanceRow,
  type LeaveTypeRow,
} from '@/components/hr/leave-view';

type Tab = 'details' | 'history' | 'documents' | 'insights';
type Busy = 'approve' | 'reject' | 'delete' | 'submit' | 'cancel' | null;

const STATUS: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  draft: { label: 'Draft', color: 'bg-gray-100 text-gray-700', icon: <FileText className="w-4 h-4" /> },
  submitted: { label: 'Awaiting approval', color: 'bg-yellow-100 text-yellow-700', icon: <Clock className="w-4 h-4" /> },
  'on hold': { label: 'On hold', color: 'bg-yellow-100 text-yellow-700', icon: <Clock className="w-4 h-4" /> },
  approved: { label: 'Approved', color: 'bg-green-100 text-green-700', icon: <CheckCircle2 className="w-4 h-4" /> },
  rejected: { label: 'Rejected', color: 'bg-red-100 text-red-700', icon: <XCircle className="w-4 h-4" /> },
  cancelled: { label: 'Cancelled', color: 'bg-gray-100 text-gray-700', icon: <Ban className="w-4 h-4" /> },
};

const fmtDay = (v: string) =>
  v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const fmtTime = (v: string) =>
  v ? dateTimeText(v, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const list = (d: any): any[] => (Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : Array.isArray(d?.items) ? d.items : []);

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="p-4 bg-gray-50 rounded-lg">
      <div className="text-sm text-gray-600 mb-1">{label}</div>
      <div className="font-semibold text-gray-900 whitespace-pre-wrap">{value || '—'}</div>
    </div>
  );
}

export default function ViewLeavePage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise);
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<Tab>('details');
  const [app, setApp] = useState<LeaveApplicationRow | null>(null);
  const [employee, setEmployee] = useState<EmployeeRow | null>(null);
  const [leaveTypes, setLeaveTypes] = useState<LeaveTypeRow[]>([]);
  const [balances, setBalances] = useState<LeaveBalanceRow[]>([]);
  const [colleagues, setColleagues] = useState<EmployeeRow[]>([]);
  const [allLeave, setAllLeave] = useState<LeaveApplicationRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const row = (await LeaveService.getLeaveApplicationById(params.id)) as unknown as LeaveApplicationRow;
      setApp(row);
      const [emp, types, bal, leave] = await Promise.all([
        apiClient.get(`/hr/employees/${row.employeeId}`).then((r) => r.data as EmployeeRow).catch(() => null),
        LeaveService.getAllLeaveTypesRaw().catch(() => []),
        apiClient.get('/hr/leave-balances', { params: { employeeId: row.employeeId } }).then((r) => list(r.data)).catch(() => []),
        LeaveService.getAllLeaveApplicationsRaw().catch(() => []),
      ]);
      setEmployee(emp);
      setLeaveTypes(types as LeaveTypeRow[]);
      setBalances(bal as LeaveBalanceRow[]);
      setAllLeave(leave as LeaveApplicationRow[]);
      if (emp?.departmentId) {
        const team = await apiClient
          .get('/hr/employees', { params: { departmentId: emp.departmentId } })
          .then((r) => list(r.data) as EmployeeRow[])
          .catch(() => []);
        setColleagues(team);
      } else {
        setColleagues([]);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load the leave application');
    } finally {
      setIsLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  const view = useMemo(() => (app ? toLeaveRequestView(app, employee, leaveTypes) : null), [app, employee, leaveTypes]);
  const steps = useMemo(() => (app ? approvalSteps(app) : []), [app]);
  const year = view?.startDate ? Number(view.startDate.slice(0, 4)) : new Date().getFullYear();
  const balanceView = useMemo(
    () => (app ? balanceRows(balances, leaveTypes, app.employeeId, year) : []),
    [app, balances, leaveTypes, year],
  );
  const coverage = useMemo(() => (app ? departmentCoverage(app, colleagues, allLeave) : []), [app, colleagues, allLeave]);
  const checks = useMemo(() => (view ? policyChecks(view, balanceView) : []), [view, balanceView]);
  const pastLeave = useMemo(
    () =>
      app
        ? allLeave
            .filter((l) => l.employeeId === app.employeeId && l.id !== app.id)
            .sort((a, b) => String(b.fromDate ?? '').localeCompare(String(a.fromDate ?? '')))
        : [],
    [app, allLeave],
  );
  const hours = app ? decisionHours(app) : null;

  const act = async (kind: Exclude<Busy, null>, fn: () => Promise<unknown>, after?: () => void) => {
    if (busy) return;
    setBusy(kind);
    setActionError(null);
    try {
      await fn();
      if (after) after();
      else await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'The action failed');
    } finally {
      setBusy(null);
    }
  };

  const status = view?.status ?? 'draft';
  const statusConfig = STATUS[status] ?? { label: status, color: 'bg-gray-100 text-gray-700', icon: null };
  const decided = status === 'approved' || status === 'rejected';

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 p-3">
      <div className="w-full">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => router.push('/hr/leave')}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
            >
              <ArrowLeft className="w-5 h-5 text-gray-600" />
              <span className="text-gray-700">Back</span>
            </button>
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-3xl font-bold text-gray-900">Leave Request {view?.number}</h1>
                {view && (
                  <span className={`px-3 py-1 rounded-full text-sm font-medium flex items-center gap-1.5 ${statusConfig.color}`}>
                    {statusConfig.icon}
                    {statusConfig.label}
                  </span>
                )}
              </div>
              {view && (
                <p className="text-gray-600 mt-1">
                  {[view.leaveType, view.employeeName].filter(Boolean).join(' • ')}
                </p>
              )}
            </div>
          </div>
          {view && (
            <div className="flex flex-wrap gap-2">
              {(status === 'submitted' || status === 'on hold') && (
                <>
                  <button
                    onClick={() => {
                      const reason = prompt('Reason for rejecting this leave:');
                      if (reason) act('reject', () => LeaveService.rejectLeave(params.id, reason));
                    }}
                    disabled={busy !== null}
                    className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium flex items-center gap-2 disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4" />
                    {busy === 'reject' ? 'Rejecting…' : 'Reject'}
                  </button>
                  <button
                    onClick={() => {
                      if (confirm('Approve this leave request?')) act('approve', () => LeaveService.approveLeave(params.id));
                    }}
                    disabled={busy !== null}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium flex items-center gap-2 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {busy === 'approve' ? 'Approving…' : 'Approve'}
                  </button>
                </>
              )}
              {(status === 'draft' || status === 'rejected') && (
                <>
                  <button
                    onClick={() => act('submit', () => LeaveService.submitLeave(params.id))}
                    disabled={busy !== null}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium flex items-center gap-2 disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    {busy === 'submit' ? 'Submitting…' : 'Submit'}
                  </button>
                  <button
                    onClick={() => router.push(`/hr/leave/edit/${params.id}`)}
                    className="px-4 py-2 border border-gray-300 bg-white text-gray-800 rounded-lg hover:bg-gray-50 font-medium flex items-center gap-2"
                  >
                    <Edit2 className="w-4 h-4" />
                    Edit
                  </button>
                </>
              )}
              {(status === 'submitted' || status === 'approved' || status === 'on hold') && (
                <button
                  onClick={() => {
                    const reason = prompt('Reason for cancelling this leave (optional):');
                    if (reason !== null) act('cancel', () => LeaveService.withdrawLeave(params.id, reason || undefined));
                  }}
                  disabled={busy !== null}
                  className="px-4 py-2 border border-gray-300 bg-white text-gray-800 rounded-lg hover:bg-gray-50 font-medium flex items-center gap-2 disabled:opacity-50"
                >
                  <Ban className="w-4 h-4" />
                  {busy === 'cancel' ? 'Cancelling…' : 'Cancel leave'}
                </button>
              )}
              {status === 'draft' && (
                <button
                  onClick={() => {
                    if (confirm('Delete this draft?'))
                      act('delete', () => LeaveService.deleteLeaveApplication(params.id), () => router.push('/hr/leave'));
                  }}
                  disabled={busy !== null}
                  className="px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-800 font-medium flex items-center gap-2 disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  {busy === 'delete' ? 'Deleting…' : 'Delete'}
                </button>
              )}
            </div>
          )}
        </div>

        {loadError && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{loadError}</div>}
        {actionError && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{actionError}</div>}
        {isLoading && !view && <div className="text-gray-500 text-sm mb-2">Loading…</div>}

        {view && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
              <div className="bg-gradient-to-br from-blue-500 to-blue-600 p-3 rounded-xl text-white">
                <Calendar className="w-8 h-8 mb-3 opacity-80" />
                <div className="text-3xl font-bold mb-1">{view.totalDays}</div>
                <div className="text-blue-100 text-sm">Days requested</div>
              </div>
              <div className="bg-gradient-to-br from-purple-500 to-purple-600 p-3 rounded-xl text-white">
                <FileText className="w-8 h-8 mb-3 opacity-80" />
                <div className="text-2xl font-bold mb-1">{view.leaveType || '—'}</div>
                <div className="text-purple-100 text-sm">Leave type</div>
              </div>
              <div className="bg-gradient-to-br from-green-500 to-green-600 p-3 rounded-xl text-white">
                <User className="w-8 h-8 mb-3 opacity-80" />
                <div className="text-2xl font-bold mb-1">{view.department || '—'}</div>
                <div className="text-green-100 text-sm">Department</div>
              </div>
              <div className="bg-gradient-to-br from-orange-500 to-orange-600 p-3 rounded-xl text-white">
                <Clock className="w-8 h-8 mb-3 opacity-80" />
                <div className="text-2xl font-bold mb-1">{fmtDay(view.appliedDate)}</div>
                <div className="text-orange-100 text-sm">Applied</div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
              <div className="border-b border-gray-200 px-6 flex gap-6">
                {(
                  [
                    ['details', 'Details'],
                    ['history', 'History'],
                    ['documents', `Documents (${(view.attachments ?? []).length})`],
                    ['insights', 'Balance & cover'],
                  ] as [Tab, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setActiveTab(id)}
                    className={`py-4 border-b-2 font-medium transition-colors ${
                      activeTab === id ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="p-6">
                {activeTab === 'details' && (
                  <div className="space-y-3">
                    <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                      <User className="w-5 h-5 text-blue-600" /> Employee
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Name" value={view.employeeName} />
                      <Field label="Employee code" value={view.employeeCode} />
                      <Field label="Department" value={view.department} />
                      <Field label="Designation" value={view.position} />
                    </div>
                    <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                      <Calendar className="w-5 h-5 text-blue-600" /> Leave
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Leave type" value={view.leaveType} />
                      <Field label="Days" value={`${view.totalDays} day(s)`} />
                      <Field label="From" value={fmtDay(view.startDate)} />
                      <Field label="To" value={fmtDay(view.endDate)} />
                    </div>
                    <Field label="Reason" value={view.reason} />
                    <div className="grid grid-cols-3 gap-2">
                      <Field label="Contact address" value={view.contactAddress} />
                      <Field label="Contact phone" value={view.contactPhone} />
                      <Field label="Handover to" value={view.handoverTo} />
                    </div>
                    {decided && (
                      <div className={`p-4 rounded-lg border ${status === 'approved' ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}>
                        <div className="font-semibold text-gray-900">
                          {status === 'approved'
                            ? `Approved by ${view.approvedBy || '—'} on ${fmtTime(view.approvedDate)}`
                            : `Rejected${app?.rejectedBy ? ` by ${app.rejectedBy}` : ''} on ${fmtTime(String(app?.rejectedDate ?? ''))}`}
                        </div>
                        {view.rejectionReason && <div className="text-sm text-gray-700 mt-1">{view.rejectionReason}</div>}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'history' && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-lg font-bold text-gray-900 mb-2">This request</h3>
                      <div className="space-y-2">
                        {steps.map((s, i) => (
                          <div key={`${s.stage}-${i}`} className="flex gap-3">
                            <div
                              className={`w-9 h-9 rounded-full flex items-center justify-center ${
                                s.state === 'done' ? 'bg-green-100' : s.state === 'waiting' ? 'bg-yellow-100' : 'bg-red-100'
                              }`}
                            >
                              {s.state === 'done' ? (
                                <CheckCircle2 className="w-5 h-5 text-green-600" />
                              ) : s.state === 'waiting' ? (
                                <Clock className="w-5 h-5 text-yellow-600" />
                              ) : (
                                <XCircle className="w-5 h-5 text-red-600" />
                              )}
                            </div>
                            <div className="flex-1">
                              <div className="font-semibold text-gray-900">{s.stage}</div>
                              <div className="text-sm text-gray-600">
                                {[s.by && `by ${s.by}`, s.at && fmtTime(s.at)].filter(Boolean).join(' · ')}
                              </div>
                              {s.note && <div className="text-sm text-gray-700 mt-0.5">{s.note}</div>}
                            </div>
                          </div>
                        ))}
                      </div>
                      {hours != null && (
                        <p className="text-sm text-gray-600 mt-2">Decision took {hours < 24 ? `${hours} hours` : `${Math.round((hours / 24) * 10) / 10} days`}.</p>
                      )}
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-gray-900 mb-2">Other leave by {view.employeeName || 'this employee'}</h3>
                      {pastLeave.length === 0 ? (
                        <p className="text-sm text-gray-500">No other leave applications.</p>
                      ) : (
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b text-left text-gray-500">
                              <th className="py-2">Number</th>
                              <th className="py-2">Type</th>
                              <th className="py-2">From</th>
                              <th className="py-2">To</th>
                              <th className="py-2">Days</th>
                              <th className="py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pastLeave.map((l) => (
                              <tr
                                key={l.id}
                                className="border-b last:border-0 hover:bg-gray-50 cursor-pointer"
                                onClick={() => router.push(`/hr/leave/view/${l.id}`)}
                              >
                                <td className="py-2 font-medium text-blue-700">{l.applicationNumber ?? '—'}</td>
                                <td className="py-2">{leaveTypes.find((t) => t.id === l.leaveTypeId)?.name ?? '—'}</td>
                                <td className="py-2">{fmtDay(String(l.fromDate ?? ''))}</td>
                                <td className="py-2">{fmtDay(String(l.toDate ?? ''))}</td>
                                <td className="py-2">{Number(l.totalDays ?? 0)}</td>
                                <td className="py-2">{l.status}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'documents' && (
                  <div>
                    <h3 className="text-lg font-bold text-gray-900 mb-2">Attached documents</h3>
                    {(view.attachments ?? []).length > 0 ? (
                      <div className="space-y-2">
                        {(view.attachments ?? []).map((doc, i) => (
                          <div key={`${doc.url}-${i}`} className="p-4 bg-gray-50 rounded-lg border border-gray-200 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <FileText className="w-5 h-5 text-blue-600" />
                              <span className="font-semibold text-gray-900">{doc.name}</span>
                            </div>
                            <a
                              href={AttachmentsService.resolveUrl(doc.url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
                            >
                              Open
                            </a>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-12 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300">
                        <FileText className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                        <p className="text-gray-600">No documents attached</p>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'insights' && (
                  <div className="space-y-3">
                    <div className="p-4 rounded-xl border border-blue-200 bg-blue-50">
                      <h4 className="font-bold text-gray-900 mb-2">Leave balance {year}</h4>
                      {balanceView.length === 0 ? (
                        <p className="text-sm text-gray-600">No leave balances are recorded for this employee in {year}.</p>
                      ) : (
                        <div className="space-y-3">
                          {balanceView.map((b) => {
                            const pct = b.entitled > 0 ? Math.max(0, Math.min(100, (b.free / b.entitled) * 100)) : 0;
                            return (
                              <div key={b.leaveTypeId}>
                                <div className="flex justify-between text-sm mb-1">
                                  <span className="text-gray-700">{b.leaveType}</span>
                                  <span className="font-semibold">
                                    {b.free} free of {b.entitled} · {b.used} used · {b.pending} pending
                                  </span>
                                </div>
                                <div className="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden">
                                  <div className="h-full bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="p-4 rounded-xl border border-green-200 bg-green-50">
                      <h4 className="font-bold text-gray-900 mb-2">
                        Department cover{view.department ? ` — ${view.department}` : ''}
                      </h4>
                      {coverage.length === 0 ? (
                        <p className="text-sm text-gray-600">No leave dates recorded.</p>
                      ) : colleagues.length <= 1 ? (
                        <p className="text-sm text-gray-600">No other employees are recorded in this department.</p>
                      ) : (
                        <div className="grid grid-cols-2 md:grid-cols-7 gap-2">
                          {coverage.map((d) => (
                            <div
                              key={d.date}
                              className={`rounded-lg p-2 text-center ${(d.colleaguesOnLeave ?? []).length ? 'bg-amber-100' : 'bg-white'}`}
                              title={(d.colleaguesOnLeave ?? []).join(', ') || 'Nobody else on leave'}
                            >
                              <div className="text-xs text-gray-600">
                                {d.weekday} {fmtDay(d.date).replace(/ \d{4}$/, '')}
                              </div>
                              <div className="text-lg font-bold text-gray-900">{d.available ?? '—'}</div>
                              <div className="text-xs text-gray-600">
                                {(d.colleaguesOnLeave ?? []).length ? `${(d.colleaguesOnLeave ?? []).length} also away` : 'colleagues in'}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-4 rounded-xl border border-orange-200 bg-orange-50">
                      <h4 className="font-bold text-gray-900 mb-2">Checks</h4>
                      <div className="space-y-2">
                        {checks.map((c) => (
                          <div key={c.label} className="flex items-start gap-2 p-3 bg-white rounded-lg">
                            {c.ok ? (
                              <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
                            ) : (
                              <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />
                            )}
                            <div>
                              <div className="font-semibold text-gray-900 text-sm">{c.label}</div>
                              <div className="text-xs text-gray-600">{c.detail}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
