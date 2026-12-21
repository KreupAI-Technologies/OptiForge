'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Plus, Search, X } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { EmployeeOption, HrLoansService } from '@/services/hr-loans.service';
import {
  EncashableLeave,
  LeaveEncashment,
  LeaveEncashmentService,
} from '@/services/leave-encashment.service';

export type EncashmentView = 'requests' | 'approval' | 'history';

const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft',
  pending: 'Awaiting approval',
  approved: 'Approved, to pay',
  processed: 'Paid',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};
const STATUS_CLASS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  pending: 'bg-yellow-100 text-yellow-800',
  approved: 'bg-blue-100 text-blue-800',
  processed: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  cancelled: 'bg-gray-100 text-gray-500',
};
const VIEW_STATUSES: Record<EncashmentView, string[]> = {
  requests: ['draft', 'pending', 'approved', 'processed', 'rejected', 'cancelled'],
  approval: ['pending', 'approved', 'rejected'],
  history: ['processed', 'cancelled'],
};
const PAYMENT_MODES = [
  { value: 'payroll', label: 'With the next payroll' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'cheque', label: 'Cheque' },
];

const inr = (v: unknown) => `₹${Number(v ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const day = (v?: string | null) => (v ? String(v).slice(0, 10) : '—');
const errText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);
const empLabel = (e: EmployeeOption) =>
  `${e.fullName || `${e.firstName ?? ''} ${e.lastName ?? ''}`.trim() || e.employeeCode} (${e.employeeCode})`;
const input = 'mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';

/**
 * Leave encashment requests on /hr/leave-encashments: raise (days and amount
 * computed by the server from the balance and basic salary), submit, approve
 * level by level, reject, record the payout, cancel.
 */
export default function EncashmentBoard({ view }: { view: EncashmentView }) {
  const [rows, setRows] = useState<LeaveEncashment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [status, setStatus] = useState(view === 'approval' ? 'pending' : 'all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [rejecting, setRejecting] = useState<LeaveEncashment | null>(null);
  const [paying, setPaying] = useState<LeaveEncashment | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const all = await LeaveEncashmentService.list();
      setRows(all.filter((r) => VIEW_STATUSES[view].includes(r.status)));
    } catch (err) {
      setLoadError(errText(err, 'Failed to load encashment requests'));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (status === 'all' || r.status === status) &&
        (!q || [r.employeeName, r.leaveType, r.leaveTypeCode, r.financialYear].some((v) => String(v ?? '').toLowerCase().includes(q))),
    );
  }, [rows, status, search]);

  const sum = (s: string) => rows.filter((r) => r.status === s).reduce((t, r) => t + Number(r.grossAmount ?? 0), 0);
  const count = (s: string) => rows.filter((r) => r.status === s).length;

  const act = async (r: LeaveEncashment, key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(`${r.id}:${key}`);
    try {
      await fn();
      toast({ title: done, description: `${r.employeeName} · ${r.leaveType}` });
      await load();
    } catch (err) {
      toast({ title: 'Not done', description: errText(err, 'The request failed'), variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const btn = (r: LeaveEncashment, key: string, label: string, cls: string, onClick: () => void) => (
    <button type="button" disabled={busy === `${r.id}:${key}`} onClick={onClick} className={`text-sm font-medium disabled:opacity-50 ${cls}`}>
      {label}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {(view === 'history'
          ? [
              { label: 'Paid out', value: inr(sum('processed')), sub: `${count('processed')} request(s)` },
              { label: 'Cancelled', value: String(count('cancelled')), sub: 'request(s)' },
            ]
          : [
              { label: 'Awaiting approval', value: inr(sum('pending')), sub: `${count('pending')} request(s)` },
              { label: 'Approved, to pay', value: inr(sum('approved')), sub: `${count('approved')} request(s)` },
              { label: 'Rejected', value: String(count('rejected')), sub: 'request(s)' },
              ...(view === 'requests' ? [{ label: 'Paid out', value: inr(sum('processed')), sub: `${count('processed')} request(s)` }] : []),
            ]
        ).map((s) => (
          <div key={s.label} className="bg-white border border-gray-200 rounded-lg p-3">
            <div className="text-xs text-gray-500">{s.label}</div>
            <div className="text-xl font-semibold text-gray-900">{s.value}</div>
            <div className="text-xs text-gray-500">{s.sub}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employee, leave type, year"
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
          <option value="all">All statuses</option>
          {VIEW_STATUSES[view].map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        {view === 'requests' && (
          <button type="button" onClick={() => setNewOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700">
            <Plus className="h-4 w-4" /> New request
          </button>
        )}
      </div>

      {loadError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" /> {loadError}
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-lg overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              {['Requested', 'Employee', 'Leave', 'Days', 'Per day', 'Amount', 'Status', 'Actions'].map((h) => (
                <th key={h} className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {loading && <tr><td colSpan={8} className="px-3 py-6 text-center text-sm text-gray-500">Loading…</td></tr>}
            {!loading && !loadError && shown.length === 0 && (
              <tr><td colSpan={8} className="px-3 py-6 text-center text-sm text-gray-500">No encashment requests here.</td></tr>
            )}
            {shown.map((r) => (
              <tr key={r.id} className="hover:bg-gray-50 align-top">
                <td className="px-3 py-2 text-sm text-gray-700">
                  {day(r.requestDate || r.createdAt)}
                  <div className="text-xs text-gray-500">FY {r.financialYear}</div>
                </td>
                <td className="px-3 py-2 text-sm font-medium text-gray-900">{r.employeeName}</td>
                <td className="px-3 py-2 text-sm text-gray-700">{r.leaveType} <span className="text-xs text-gray-500">({r.leaveTypeCode})</span></td>
                <td className="px-3 py-2 text-sm text-gray-700">{Number(r.encashedDays)}</td>
                <td className="px-3 py-2 text-sm text-gray-700">{inr(r.perDayRate)}</td>
                <td className="px-3 py-2 text-sm font-semibold text-gray-900">{inr(r.grossAmount)}</td>
                <td className="px-3 py-2 text-sm">
                  <span className={`px-2 py-1 rounded text-xs font-semibold ${STATUS_CLASS[r.status] ?? 'bg-gray-100'}`}>{STATUS_LABEL[r.status] ?? r.status}</span>
                  {r.status === 'pending' && (r.approvalLevel ?? 0) > 0 && (
                    <div className="text-xs text-gray-500 mt-1">{r.approvalLevel} level(s) approved</div>
                  )}
                  {r.status === 'rejected' && r.rejectionReason && <div className="text-xs text-red-600 mt-1">{r.rejectionReason}</div>}
                  {r.status === 'processed' && (
                    <div className="text-xs text-gray-500 mt-1">
                      {day(r.processedOn)} · {PAYMENT_MODES.find((m) => m.value === r.paymentMode)?.label ?? r.paymentMode}
                      {r.paymentReference ? ` · ${r.paymentReference}` : ''}
                    </div>
                  )}
                  {r.approvedBy && r.status !== 'rejected' && <div className="text-xs text-gray-500">Approved by {r.approvedBy}</div>}
                </td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-3">
                    {view === 'requests' && (r.status === 'draft' || r.status === 'rejected') &&
                      btn(r, 'submit', r.status === 'rejected' ? 'Resubmit' : 'Submit', 'text-green-700 hover:text-green-900', () =>
                        act(r, 'submit', () => LeaveEncashmentService.submit(r.id), 'Request submitted'),
                      )}
                    {view === 'requests' && r.status === 'draft' &&
                      btn(r, 'del', 'Delete', 'text-red-600 hover:text-red-800', () =>
                        window.confirm('Delete this draft?') && act(r, 'del', () => LeaveEncashmentService.remove(r.id), 'Draft deleted'),
                      )}
                    {view === 'requests' && ['draft', 'pending', 'rejected'].includes(r.status) &&
                      btn(r, 'cancel', 'Cancel', 'text-gray-600 hover:text-gray-900', () =>
                        window.confirm('Cancel this request? Reserved days go back to the balance.') &&
                        act(r, 'cancel', () => LeaveEncashmentService.cancel(r.id), 'Request cancelled'),
                      )}
                    {view === 'approval' && r.status === 'pending' && (
                      <>
                        {btn(r, 'ok', 'Approve', 'text-green-700 hover:text-green-900', () =>
                          act(r, 'ok', () => LeaveEncashmentService.approve(r.id), 'Approval recorded'),
                        )}
                        {btn(r, 'no', 'Reject', 'text-red-600 hover:text-red-800', () => setRejecting(r))}
                      </>
                    )}
                    {view === 'approval' && r.status === 'approved' &&
                      btn(r, 'pay', 'Record payout', 'text-blue-700 hover:text-blue-900', () => setPaying(r))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {newOpen && <NewRequestDialog onClose={() => setNewOpen(false)} onDone={load} />}
      {rejecting && (
        <ReasonDialog
          title={`Reject ${rejecting.employeeName}'s request`}
          onClose={() => setRejecting(null)}
          onSubmit={async (reason) => {
            await LeaveEncashmentService.reject(rejecting.id, reason);
            toast({ title: 'Request rejected', description: rejecting.employeeName });
            setRejecting(null);
            await load();
          }}
        />
      )}
      {paying && (
        <PayoutDialog
          request={paying}
          onClose={() => setPaying(null)}
          onSubmit={async (body) => {
            await LeaveEncashmentService.process(paying.id, body);
            toast({ title: 'Payout recorded', description: paying.employeeName });
            setPaying(null);
            await load();
          }}
        />
      )}
    </div>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="p-1 hover:bg-gray-100 rounded"><X className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Footer({ error, saving, onClose, label }: { error: string | null; saving: boolean; onClose: () => void; label: string }) {
  return (
    <>
      {error && <div className="mx-4 mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <div className="flex justify-end gap-2 px-4 py-3 border-t">
        <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
        <button type="submit" disabled={saving} className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
          {saving ? 'Saving…' : label}
        </button>
      </div>
    </>
  );
}

function NewRequestDialog({ onClose, onDone }: { onClose: () => void; onDone: () => Promise<void> }) {
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [employeeId, setEmployeeId] = useState('');
  const [options, setOptions] = useState<EncashableLeave[]>([]);
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [days, setDays] = useState(1);
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [asDraft, setAsDraft] = useState(false);

  useEffect(() => {
    HrLoansService.employees().then(setEmployees).catch((e) => setError(errText(e, 'Could not load employees')));
  }, []);

  useEffect(() => {
    setOptions([]);
    setLeaveTypeId('');
    if (!employeeId) return;
    LeaveEncashmentService.encashable(employeeId)
      .then((o) => {
        setOptions(o);
        setLeaveTypeId(o.find((x) => x.encashable > 0)?.leaveTypeId ?? '');
      })
      .catch((e) => setError(errText(e, 'Could not load the leave balance')));
  }, [employeeId]);

  const chosen = options.find((o) => o.leaveTypeId === leaveTypeId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await LeaveEncashmentService.create({ employeeId, leaveTypeId, encashedDays: days, remarks: remarks || undefined, status: asDraft ? 'draft' : 'pending' });
      toast({ title: asDraft ? 'Draft saved' : 'Request submitted' });
      await onDone();
      onClose();
    } catch (err) {
      setError(errText(err, 'Could not raise the request'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog title="New encashment request" onClose={onClose}>
      <form onSubmit={submit}>
        <div className="p-4 space-y-3">
          <label className="block text-sm font-medium text-gray-700">
            Employee
            <select required className={input} value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
              <option value="">Choose an employee</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{empLabel(e)}</option>)}
            </select>
          </label>
          {employeeId && options.length === 0 && !error && (
            <p className="text-sm text-gray-600">No leave type allows encashment, or the employee has no balance this year.</p>
          )}
          {options.length > 0 && (
            <label className="block text-sm font-medium text-gray-700">
              Leave type
              <select required className={input} value={leaveTypeId} onChange={(e) => setLeaveTypeId(e.target.value)}>
                <option value="">Choose</option>
                {options.map((o) => (
                  <option key={o.leaveTypeId} value={o.leaveTypeId} disabled={o.encashable <= 0}>
                    {o.name} — {o.encashable} day(s) encashable of {o.available} available
                  </option>
                ))}
              </select>
            </label>
          )}
          {chosen && (
            <>
              <label className="block text-sm font-medium text-gray-700">
                Days to encash
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  max={chosen.encashable}
                  required
                  className={input}
                  value={days}
                  onChange={(e) => setDays(Number(e.target.value))}
                />
              </label>
              <div className="rounded-lg bg-gray-50 border border-gray-200 p-3 text-sm text-gray-700">
                {chosen.perDayRate > 0 ? (
                  <>
                    {days} day(s) × {inr(chosen.perDayRate)} (monthly basic ÷ 26) = <strong>{inr(days * chosen.perDayRate)}</strong>
                    {chosen.maxEncashmentDays ? <div className="text-xs text-gray-500 mt-1">Up to {chosen.maxEncashmentDays} day(s) of {chosen.name} can be encashed at a time.</div> : null}
                  </>
                ) : (
                  <span className="text-red-700">This employee has no basic salary on record, so encashment can&apos;t be priced.</span>
                )}
              </div>
            </>
          )}
          <label className="block text-sm font-medium text-gray-700">
            Remarks
            <textarea className={input} rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={asDraft} onChange={(e) => setAsDraft(e.target.checked)} />
            Save as draft (submit later)
          </label>
        </div>
        <Footer error={error} saving={saving} onClose={onClose} label={asDraft ? 'Save draft' : 'Submit request'} />
      </form>
    </Dialog>
  );
}

function ReasonDialog({ title, onClose, onSubmit }: { title: string; onClose: () => void; onSubmit: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  return (
    <Dialog title={title} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          setError(null);
          try {
            await onSubmit(reason);
          } catch (err) {
            setError(errText(err, 'Could not reject'));
          } finally {
            setSaving(false);
          }
        }}
      >
        <div className="p-4">
          <label className="block text-sm font-medium text-gray-700">
            Reason
            <textarea required className={input} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
        </div>
        <Footer error={error} saving={saving} onClose={onClose} label="Reject" />
      </form>
    </Dialog>
  );
}

function PayoutDialog({
  request,
  onClose,
  onSubmit,
}: {
  request: LeaveEncashment;
  onClose: () => void;
  onSubmit: (body: { paymentMode: string; paymentReference?: string; paymentMonth?: string }) => Promise<void>;
}) {
  const [paymentMode, setPaymentMode] = useState('payroll');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentMonth, setPaymentMonth] = useState(new Date().toISOString().slice(0, 7));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  return (
    <Dialog title={`Record payout of ${inr(request.grossAmount)}`} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          setError(null);
          try {
            await onSubmit({ paymentMode, paymentReference: paymentReference || undefined, paymentMonth: paymentMode === 'payroll' ? paymentMonth : undefined });
          } catch (err) {
            setError(errText(err, 'Could not record the payout'));
          } finally {
            setSaving(false);
          }
        }}
      >
        <div className="p-4 space-y-3">
          <label className="block text-sm font-medium text-gray-700">
            Paid
            <select className={input} value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)}>
              {PAYMENT_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </label>
          {paymentMode === 'payroll' ? (
            <label className="block text-sm font-medium text-gray-700">
              Payroll month
              <input type="month" className={input} value={paymentMonth} onChange={(e) => setPaymentMonth(e.target.value)} />
            </label>
          ) : (
            <label className="block text-sm font-medium text-gray-700">
              Payment reference
              <input required className={input} value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} placeholder="UTR or cheque number" />
            </label>
          )}
        </div>
        <Footer error={error} saving={saving} onClose={onClose} label="Record payout" />
      </form>
    </Dialog>
  );
}
