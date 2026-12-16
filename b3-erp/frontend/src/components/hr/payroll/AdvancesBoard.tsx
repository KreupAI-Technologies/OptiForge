'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Plus, RefreshCw, Search } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Shell } from '@/components/sales/DialogShell';
import { apiError } from '@/services/payroll-runs.service';
import { EmployeeOption, HrLoansService, SalaryAdvance } from '@/services/hr-loans.service';
import { AmountDialog, EmployeeSelect, ReasonDialog } from './LoansBoard';
import { inr } from './payslip-print';

const TONE: Record<string, string> = {
  Pending: 'bg-amber-100 text-amber-800',
  Approved: 'bg-blue-100 text-blue-800',
  Rejected: 'bg-red-100 text-red-700',
  Disbursed: 'bg-indigo-100 text-indigo-800',
  Repaying: 'bg-purple-100 text-purple-800',
  Closed: 'bg-green-100 text-green-800',
};
const empName = (e?: EmployeeOption) => (e ? e.fullName || `${e.firstName ?? ''} ${e.lastName ?? ''}`.trim() || e.employeeCode : '—');
const day = (s?: string | null) => (s ? String(s).slice(0, 10) : '—');

type Dialog = { kind: 'new' } | { kind: 'approve'; adv: SalaryAdvance } | { kind: 'reject'; adv: SalaryAdvance };

/** Salary advances: request, approve / reject, disburse; payroll recovers the instalments. */
export default function AdvancesBoard({ title, subtitle }: { title: string; subtitle: string }) {
  const [rows, setRows] = useState<SalaryAdvance[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [emps, advs] = await Promise.all([HrLoansService.employees(), HrLoansService.advances()]);
      setEmployees(emps);
      setRows(advs);
    } catch (e) {
      setError(apiError(e, 'Could not load advances'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const byId = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);

  const act = async (a: SalaryAdvance, fn: () => Promise<unknown>, message: string) => {
    setBusy(a.id);
    setError(null);
    try {
      await fn();
      setDialog(null);
      setNotice(message);
      await load();
    } catch (e) {
      setError(apiError(e, 'The action failed'));
    } finally {
      setBusy(null);
    }
  };

  const q = search.trim().toLowerCase();
  const shown = rows.filter(
    (r) => (status === 'all' || r.status === status) && (!q || `${r.advanceNumber} ${empName(byId.get(r.employeeId))} ${r.purpose ?? ''}`.toLowerCase().includes(q)),
  );
  const active = rows.filter((r) => ['Disbursed', 'Repaying'].includes(r.status));

  const handleExport = () =>
    exportToCsv(
      'salary-advances',
      shown.map((r) => ({
        advance: r.advanceNumber,
        employee: empName(byId.get(r.employeeId)),
        requested: r.requestedAmount,
        approved: r.approvedAmount ?? '',
        months: r.repaymentMonths,
        monthly: r.monthlyDeduction ?? '',
        recovered: r.paidAmount,
        balance: r.balanceAmount ?? '',
        status: r.status,
      })),
    );

  const btn = 'px-2 py-1 text-xs rounded border disabled:opacity-50';

  return (
    <div className="w-full h-full px-3 py-2 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
          <p className="text-sm text-gray-600">{subtitle}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button onClick={handleExport} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <Download className="h-4 w-4" /> Export
          </button>
          <button onClick={() => setDialog({ kind: 'new' })} className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1">
            <Plus className="h-4 w-4" /> New advance request
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {[
          ['Requests', String(rows.length)],
          ['Awaiting approval', String(rows.filter((r) => r.status === 'Pending').length)],
          ['Being recovered', String(active.length)],
          ['Balance to recover', inr(active.reduce((t, r) => t + Number(r.balanceAmount || 0), 0))],
        ].map(([l, v]) => (
          <div key={l} className="bg-white border rounded-lg p-3">
            <div className="text-xs text-gray-500">{l}</div>
            <div className="text-xl font-semibold">{v}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative w-72">
          <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
          <input className="pl-8 pr-3 py-2 border rounded-lg text-sm w-full" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select aria-label="Status" className="border rounded-lg px-2 py-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
          {['all', 'Pending', 'Approved', 'Rejected', 'Disbursed', 'Repaying', 'Closed'].map((s) => (
            <option key={s} value={s}>
              {s === 'all' ? 'All statuses' : s}
            </option>
          ))}
        </select>
      </div>

      {error && <div className="p-2 text-sm rounded bg-red-50 text-red-700 border border-red-200">{error}</div>}
      {notice && <div className="p-2 text-sm rounded bg-green-50 text-green-700 border border-green-200">{notice}</div>}

      <div className="bg-white border rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-600">
            <tr>
              <th className="px-3 py-2">Advance</th>
              <th className="px-3 py-2">Employee</th>
              <th className="px-3 py-2 text-right">Amount</th>
              <th className="px-3 py-2">Recovery</th>
              <th className="px-3 py-2 text-right">Balance</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-gray-500">Loading…</td>
              </tr>
            )}
            {!loading && shown.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-gray-500">No advances here.</td>
              </tr>
            )}
            {shown.map((r) => {
              const b = busy === r.id;
              const next = (r.recoveries ?? []).find((x) => x.status === 'Pending');
              return (
                <tr key={r.id} className="border-t align-top">
                  <td className="px-3 py-2">
                    <div className="font-medium">{r.advanceNumber}</div>
                    <div className="text-xs text-gray-500">
                      {day(r.requestDate)} · {r.purpose ?? ''}
                    </div>
                  </td>
                  <td className="px-3 py-2">{empName(byId.get(r.employeeId))}</td>
                  <td className="px-3 py-2 text-right">{inr(r.approvedAmount ?? r.requestedAmount)}</td>
                  <td className="px-3 py-2">
                    {r.repaymentMonths} × {inr(r.monthlyDeduction ?? (r.approvedAmount ?? r.requestedAmount) / r.repaymentMonths)}
                    {next && <div className="text-xs text-gray-500">next due {day(next.dueDate)}</div>}
                  </td>
                  <td className="px-3 py-2 text-right">{r.balanceAmount != null ? inr(r.balanceAmount) : '—'}</td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-0.5 rounded-full text-xs ${TONE[r.status] ?? 'bg-gray-100'}`}>{r.status}</span>
                    {r.rejectionReason && <div className="text-xs text-red-600">{r.rejectionReason}</div>}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {r.status === 'Pending' && (
                        <>
                          <button className={`${btn} bg-green-600 text-white border-green-600`} disabled={b} onClick={() => setDialog({ kind: 'approve', adv: r })}>
                            Approve
                          </button>
                          <button className={btn} disabled={b} onClick={() => setDialog({ kind: 'reject', adv: r })}>
                            Reject
                          </button>
                        </>
                      )}
                      {r.status === 'Approved' && (
                        <button
                          className={`${btn} bg-indigo-600 text-white border-indigo-600`}
                          disabled={b}
                          onClick={() => act(r, () => HrLoansService.disburseAdvance(r.id), `${r.advanceNumber} disbursed; recovery schedule created`)}
                        >
                          Disburse
                        </button>
                      )}
                      {['Pending', 'Rejected'].includes(r.status) && (
                        <button
                          className={btn}
                          disabled={b}
                          onClick={() => window.confirm(`Delete ${r.advanceNumber}?`) && act(r, () => HrLoansService.deleteAdvance(r.id), `${r.advanceNumber} deleted`)}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {dialog?.kind === 'new' && (
        <NewAdvanceDialog
          employees={employees}
          onClose={() => setDialog(null)}
          onDone={(a) => {
            setDialog(null);
            setNotice(`${a.advanceNumber} requested`);
            load();
          }}
        />
      )}
      {dialog?.kind === 'approve' && (
        <AmountDialog
          title={`Approve ${dialog.adv.advanceNumber}`}
          subtitle={`${empName(byId.get(dialog.adv.employeeId))} asked for ${inr(dialog.adv.requestedAmount)}`}
          initial={dialog.adv.requestedAmount}
          submitLabel="Approve"
          onClose={() => setDialog(null)}
          onSubmit={(amount) => act(dialog.adv, () => HrLoansService.approveAdvance(dialog.adv.id, amount), `${dialog.adv.advanceNumber} approved`)}
        />
      )}
      {dialog?.kind === 'reject' && (
        <ReasonDialog
          title={`Reject ${dialog.adv.advanceNumber}`}
          onClose={() => setDialog(null)}
          onSubmit={(reason) => act(dialog.adv, () => HrLoansService.rejectAdvance(dialog.adv.id, reason), `${dialog.adv.advanceNumber} rejected`)}
        />
      )}
    </div>
  );
}

function NewAdvanceDialog({ employees, onClose, onDone }: { employees: EmployeeOption[]; onClose: () => void; onDone: (a: SalaryAdvance) => void }) {
  const [employeeId, setEmployeeId] = useState('');
  const [amount, setAmount] = useState(10000);
  const [months, setMonths] = useState(2);
  const [purpose, setPurpose] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      onDone(await HrLoansService.requestAdvance({ employeeId, requestedAmount: amount, repaymentMonths: months, purpose: purpose || undefined }));
    } catch (e) {
      setError(apiError(e, 'Could not request the advance'));
    } finally {
      setBusy(false);
    }
  };
  const input = 'mt-1 w-full border rounded px-2 py-1.5';
  return (
    <Shell title="New salary advance" onClose={onClose} onSubmit={submit} submitLabel="Request advance" busy={busy} error={error}>
      <label className="text-sm block">
        Employee
        <EmployeeSelect employees={employees} value={employeeId} onChange={setEmployeeId} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          Amount
          <input type="number" min={1} required className={input} value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
        </label>
        <label className="text-sm">
          Recover over (months)
          <input type="number" min={1} max={24} required className={input} value={months} onChange={(e) => setMonths(Number(e.target.value))} />
        </label>
      </div>
      <label className="text-sm block">
        Purpose
        <input className={input} value={purpose} onChange={(e) => setPurpose(e.target.value)} />
      </label>
      <p className="text-xs text-gray-500">About {inr(amount / Math.max(1, months))} is withheld from salary each month after disbursement.</p>
    </Shell>
  );
}
