'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Plus, RefreshCw, Search, X } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Shell } from '@/components/sales/DialogShell';
import { apiError } from '@/services/payroll-runs.service';
import { EmployeeLoan, EmployeeOption, HrLoansService, LoanRepayment, LoanType } from '@/services/hr-loans.service';
import { inr, monthName } from './payslip-print';

export type LoansView = 'requests' | 'approval' | 'emi' | 'recovery';

const VIEW_STATUSES: Record<Exclude<LoansView, 'recovery'>, string[] | null> = {
  requests: null,
  approval: ['Pending', 'Approved'],
  emi: ['Disbursed', 'Active', 'Closed'],
};

const TONE: Record<string, string> = {
  Pending: 'bg-amber-100 text-amber-800',
  Approved: 'bg-blue-100 text-blue-800',
  Rejected: 'bg-red-100 text-red-700',
  Disbursed: 'bg-indigo-100 text-indigo-800',
  Active: 'bg-purple-100 text-purple-800',
  Closed: 'bg-green-100 text-green-800',
  Deducted: 'bg-green-100 text-green-800',
};

const empName = (e?: EmployeeOption) => (e ? e.fullName || `${e.firstName ?? ''} ${e.lastName ?? ''}`.trim() || e.employeeCode : '—');
const input = 'mt-1 w-full border rounded px-2 py-1.5';
const day = (s?: string | null) => (s ? String(s).slice(0, 10) : '—');

type Dialog = { kind: 'new' } | { kind: 'approve'; loan: EmployeeLoan } | { kind: 'reject'; loan: EmployeeLoan };

/**
 * Employee loans: requests, approval (approve with an amount, reject with a
 * reason, disburse), EMI schedules of disbursed loans, and the EMIs falling
 * due in a month (which payroll withholds).
 */
export default function LoansBoard({ view, title, subtitle }: { view: LoansView; title: string; subtitle: string }) {
  const [loans, setLoans] = useState<EmployeeLoan[]>([]);
  const [emis, setEmis] = useState<LoanRepayment[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [types, setTypes] = useState<LoanType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [open, setOpen] = useState<EmployeeLoan | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [emps, ts] = await Promise.all([HrLoansService.employees(), HrLoansService.loanTypes()]);
      setEmployees(emps);
      setTypes(ts);
      if (view === 'recovery') setEmis(await HrLoansService.pendingEmis(month, year));
      else {
        const all = await HrLoansService.loans();
        const statuses = VIEW_STATUSES[view];
        setLoans(statuses ? all.filter((l) => statuses.includes(l.status)) : all);
      }
    } catch (e) {
      setError(apiError(e, 'Could not load loans'));
    } finally {
      setLoading(false);
    }
  }, [view, month, year]);

  useEffect(() => {
    load();
  }, [load]);

  const byId = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);

  const act = async (loan: EmployeeLoan, fn: () => Promise<unknown>, message: string) => {
    setBusy(loan.id);
    setError(null);
    try {
      await fn();
      setDialog(null);
      setNotice(message);
      await load();
      if (open?.id === loan.id) setOpen(await HrLoansService.loan(loan.id));
    } catch (e) {
      setError(apiError(e, 'The action failed'));
    } finally {
      setBusy(null);
    }
  };

  const openSchedule = async (loan: EmployeeLoan) => {
    try {
      setOpen(await HrLoansService.loan(loan.id));
    } catch (e) {
      setError(apiError(e, 'Could not load the schedule'));
    }
  };

  const q = search.trim().toLowerCase();
  const shown = loans.filter(
    (l) => !q || `${l.loanNumber} ${empName(byId.get(l.employeeId))} ${byId.get(l.employeeId)?.employeeCode ?? ''} ${l.loanType?.name ?? ''}`.toLowerCase().includes(q),
  );
  const shownEmis = emis.filter((r) => !q || `${r.loan?.loanNumber} ${empName(byId.get(r.loan?.employeeId ?? ''))}`.toLowerCase().includes(q));

  const stats = useMemo(() => {
    if (view === 'recovery') {
      return [
        ['EMIs due', String(emis.length)],
        ['Amount due', inr(emis.reduce((t, r) => t + (Number(r.emiAmount) || 0), 0))],
        ['Principal', inr(emis.reduce((t, r) => t + (Number(r.principalAmount) || 0), 0))],
        ['Interest', inr(emis.reduce((t, r) => t + (Number(r.interestAmount) || 0), 0))],
      ];
    }
    const active = loans.filter((l) => ['Disbursed', 'Active'].includes(l.status));
    return [
      ['Loans', String(loans.length)],
      ['Awaiting approval', String(loans.filter((l) => l.status === 'Pending').length)],
      ['Active', String(active.length)],
      ['Outstanding', inr(active.reduce((t, l) => t + Number(l.outstandingBalance || 0), 0))],
    ];
  }, [view, loans, emis]);

  const handleExport = () =>
    view === 'recovery'
      ? exportToCsv(
          `loan-emis-${year}-${month}`,
          shownEmis.map((r) => ({
            loan: r.loan?.loanNumber ?? '',
            employee: empName(byId.get(r.loan?.employeeId ?? '')),
            emi: r.emiNumber,
            due: day(r.dueDate),
            principal: r.principalAmount,
            interest: r.interestAmount,
            amount: r.emiAmount,
            status: r.status,
          })),
        )
      : exportToCsv(
          'employee-loans',
          shown.map((l) => ({
            loan: l.loanNumber,
            employee: empName(byId.get(l.employeeId)),
            type: l.loanType?.name ?? '',
            requested: l.requestedAmount,
            approved: l.approvedAmount ?? '',
            emi: l.emiAmount ?? '',
            tenure: l.tenureMonths,
            paidEMIs: l.paidEMIs,
            outstanding: l.outstandingBalance ?? '',
            status: l.status,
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
        <div className="flex flex-wrap gap-2 items-center">
          {view === 'recovery' && (
            <>
              <select aria-label="Month" className="border rounded-lg px-2 py-2 text-sm" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {monthName(i + 1)}
                  </option>
                ))}
              </select>
              <input aria-label="Year" type="number" className="border rounded-lg px-2 py-2 text-sm w-24" value={year} onChange={(e) => setYear(Number(e.target.value))} />
            </>
          )}
          <button onClick={load} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button onClick={handleExport} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <Download className="h-4 w-4" /> Export
          </button>
          {view === 'requests' && (
            <button onClick={() => setDialog({ kind: 'new' })} className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1">
              <Plus className="h-4 w-4" /> New loan request
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {stats.map(([l, v]) => (
          <div key={l} className="bg-white border rounded-lg p-3">
            <div className="text-xs text-gray-500">{l}</div>
            <div className="text-xl font-semibold">{v}</div>
          </div>
        ))}
      </div>

      <div className="relative w-80">
        <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
        <input className="pl-8 pr-3 py-2 border rounded-lg text-sm w-full" placeholder="Search loan or employee" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {error && <div className="p-2 text-sm rounded bg-red-50 text-red-700 border border-red-200">{error}</div>}
      {notice && <div className="p-2 text-sm rounded bg-green-50 text-green-700 border border-green-200">{notice}</div>}

      <div className="bg-white border rounded-lg overflow-x-auto">
        {view === 'recovery' ? (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-3 py-2">Loan</th>
                <th className="px-3 py-2">Employee</th>
                <th className="px-3 py-2">EMI</th>
                <th className="px-3 py-2">Due</th>
                <th className="px-3 py-2 text-right">Principal</th>
                <th className="px-3 py-2 text-right">Interest</th>
                <th className="px-3 py-2 text-right">Amount</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-gray-500">Loading…</td>
                </tr>
              )}
              {!loading && shownEmis.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-gray-500">
                    No EMIs pending for {monthName(month)} {year}. EMIs are withheld by the month&apos;s payroll and marked deducted when it is paid.
                  </td>
                </tr>
              )}
              {shownEmis.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="px-3 py-2 font-medium">{r.loan?.loanNumber}</td>
                  <td className="px-3 py-2">{empName(byId.get(r.loan?.employeeId ?? ''))}</td>
                  <td className="px-3 py-2">
                    {r.emiNumber} of {r.loan?.tenureMonths}
                  </td>
                  <td className="px-3 py-2">{day(r.dueDate)}</td>
                  <td className="px-3 py-2 text-right">{inr(r.principalAmount)}</td>
                  <td className="px-3 py-2 text-right">{inr(r.interestAmount)}</td>
                  <td className="px-3 py-2 text-right font-medium">{inr(r.emiAmount)}</td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-0.5 rounded-full text-xs ${TONE[r.status] ?? 'bg-gray-100'}`}>{r.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-3 py-2">Loan</th>
                <th className="px-3 py-2">Employee</th>
                <th className="px-3 py-2 text-right">Amount</th>
                <th className="px-3 py-2">EMI × tenure</th>
                <th className="px-3 py-2 text-right">Outstanding</th>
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
                  <td colSpan={7} className="px-3 py-6 text-center text-gray-500">No loans here.</td>
                </tr>
              )}
              {shown.map((l) => {
                const b = busy === l.id;
                return (
                  <tr key={l.id} className="border-t align-top">
                    <td className="px-3 py-2">
                      <div className="font-medium">{l.loanNumber}</div>
                      <div className="text-xs text-gray-500">
                        {l.loanType?.name ?? ''} · {l.interestRate}% · requested {day(l.requestDate)}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      {empName(byId.get(l.employeeId))}
                      <div className="text-xs text-gray-500">{byId.get(l.employeeId)?.employeeCode}</div>
                    </td>
                    <td className="px-3 py-2 text-right">
                      {inr(l.approvedAmount ?? l.requestedAmount)}
                      {l.approvedAmount != null && l.approvedAmount !== l.requestedAmount && (
                        <div className="text-xs text-gray-500">asked {inr(l.requestedAmount)}</div>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {inr(l.emiAmount)} × {l.tenureMonths}
                      {l.paidEMIs > 0 && <div className="text-xs text-gray-500">{l.paidEMIs} paid</div>}
                    </td>
                    <td className="px-3 py-2 text-right">{l.outstandingBalance != null ? inr(l.outstandingBalance) : '—'}</td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-0.5 rounded-full text-xs ${TONE[l.status] ?? 'bg-gray-100'}`}>{l.status}</span>
                      {l.approvedBy && <div className="text-xs text-gray-500">by {l.approvedBy}</div>}
                      {l.rejectionReason && <div className="text-xs text-red-600">{l.rejectionReason}</div>}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1">
                        {['Disbursed', 'Active', 'Closed'].includes(l.status) && (
                          <button className={btn} onClick={() => openSchedule(l)}>
                            EMI schedule
                          </button>
                        )}
                        {l.status === 'Pending' && (
                          <>
                            <button className={`${btn} bg-green-600 text-white border-green-600`} disabled={b} onClick={() => setDialog({ kind: 'approve', loan: l })}>
                              Approve
                            </button>
                            <button className={btn} disabled={b} onClick={() => setDialog({ kind: 'reject', loan: l })}>
                              Reject
                            </button>
                          </>
                        )}
                        {l.status === 'Approved' && (
                          <button
                            className={`${btn} bg-indigo-600 text-white border-indigo-600`}
                            disabled={b}
                            onClick={() => act(l, () => HrLoansService.disburseLoan(l.id), `${l.loanNumber} disbursed; EMI schedule created`)}
                          >
                            Disburse
                          </button>
                        )}
                        {['Pending', 'Rejected'].includes(l.status) && (
                          <button
                            className={btn}
                            disabled={b}
                            onClick={() => window.confirm(`Delete ${l.loanNumber}?`) && act(l, () => HrLoansService.deleteLoan(l.id), `${l.loanNumber} deleted`)}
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
        )}
      </div>

      {open && (
        <div className="fixed inset-0 bg-black/40 z-40 flex justify-end" role="dialog" aria-modal="true">
          <div className="bg-white w-full max-w-3xl h-full flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b">
              <div>
                <h2 className="font-semibold">EMI schedule · {open.loanNumber}</h2>
                <p className="text-sm text-gray-500">
                  {empName(byId.get(open.employeeId))} · {inr(open.approvedAmount)} at {open.interestRate}% · outstanding {inr(open.outstandingBalance)}
                </p>
              </div>
              <button aria-label="Close" className="p-1 rounded hover:bg-gray-100" onClick={() => setOpen(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-gray-600">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Due</th>
                    <th className="px-3 py-2 text-right">Principal</th>
                    <th className="px-3 py-2 text-right">Interest</th>
                    <th className="px-3 py-2 text-right">EMI</th>
                    <th className="px-3 py-2 text-right">Balance after</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(open.repayments ?? []).map((r) => (
                    <tr key={r.id} className="border-t">
                      <td className="px-3 py-2">{r.emiNumber}</td>
                      <td className="px-3 py-2">{day(r.dueDate)}</td>
                      <td className="px-3 py-2 text-right">{inr(r.principalAmount)}</td>
                      <td className="px-3 py-2 text-right">{inr(r.interestAmount)}</td>
                      <td className="px-3 py-2 text-right">{inr(r.emiAmount)}</td>
                      <td className="px-3 py-2 text-right">{inr(r.balanceAfterEMI)}</td>
                      <td className="px-3 py-2">
                        <span className={`px-2 py-0.5 rounded-full text-xs ${TONE[r.status] ?? 'bg-gray-100'}`}>{r.status}</span>
                        {r.deductionDate && <div className="text-xs text-gray-500">{day(r.deductionDate)}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {dialog?.kind === 'new' && (
        <NewLoanDialog
          employees={employees}
          types={types}
          onTypeAdded={(t) => setTypes((l) => [...l, t])}
          onClose={() => setDialog(null)}
          onDone={(l) => {
            setDialog(null);
            setNotice(`${l.loanNumber} requested; EMI ${inr(l.emiAmount)}`);
            load();
          }}
        />
      )}
      {dialog?.kind === 'approve' && (
        <AmountDialog
          title={`Approve ${dialog.loan.loanNumber}`}
          subtitle={`${empName(byId.get(dialog.loan.employeeId))} asked for ${inr(dialog.loan.requestedAmount)} over ${dialog.loan.tenureMonths} months`}
          initial={dialog.loan.requestedAmount}
          submitLabel="Approve"
          onClose={() => setDialog(null)}
          onSubmit={(amount) => act(dialog.loan, () => HrLoansService.approveLoan(dialog.loan.id, amount), `${dialog.loan.loanNumber} approved`)}
        />
      )}
      {dialog?.kind === 'reject' && (
        <ReasonDialog
          title={`Reject ${dialog.loan.loanNumber}`}
          onClose={() => setDialog(null)}
          onSubmit={(reason) => act(dialog.loan, () => HrLoansService.rejectLoan(dialog.loan.id, reason), `${dialog.loan.loanNumber} rejected`)}
        />
      )}
    </div>
  );
}

export function EmployeeSelect({ employees, value, onChange }: { employees: EmployeeOption[]; value: string; onChange: (v: string) => void }) {
  return (
    <select required className={input} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Choose an employee</option>
      {employees.map((e) => (
        <option key={e.id} value={e.id}>
          {empName(e)} ({e.employeeCode})
        </option>
      ))}
    </select>
  );
}

function NewLoanDialog({
  employees,
  types,
  onTypeAdded,
  onClose,
  onDone,
}: {
  employees: EmployeeOption[];
  types: LoanType[];
  onTypeAdded: (t: LoanType) => void;
  onClose: () => void;
  onDone: (l: EmployeeLoan) => void;
}) {
  const [employeeId, setEmployeeId] = useState('');
  const [loanTypeId, setLoanTypeId] = useState(types[0]?.id ?? '');
  const [amount, setAmount] = useState(50000);
  const [tenure, setTenure] = useState(12);
  const [remarks, setRemarks] = useState('');
  const [newType, setNewType] = useState({ code: '', name: '', rate: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const type = types.find((t) => t.id === loanTypeId);

  const addType = async () => {
    setError(null);
    try {
      const t = await HrLoansService.createLoanType({
        code: newType.code,
        name: newType.name,
        interestType: newType.rate > 0 ? 'Simple' : 'None',
        defaultInterestRate: newType.rate,
      });
      onTypeAdded(t);
      setLoanTypeId(t.id);
    } catch (e) {
      setError(apiError(e, 'Could not add the loan type'));
    }
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      onDone(await HrLoansService.requestLoan({ employeeId, loanTypeId, requestedAmount: amount, tenureMonths: tenure, remarks: remarks || undefined }));
    } catch (e) {
      setError(apiError(e, 'Could not request the loan'));
    } finally {
      setBusy(false);
    }
  };

  const rate = type?.defaultInterestRate ?? 0;
  const total = amount + (amount * rate * tenure) / 1200;

  return (
    <Shell title="New loan request" onClose={onClose} onSubmit={submit} submitLabel="Request loan" busy={busy} error={error} wide>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm col-span-2">
          Employee
          <EmployeeSelect employees={employees} value={employeeId} onChange={setEmployeeId} />
        </label>
        <label className="text-sm">
          Loan type
          <select required className={input} value={loanTypeId} onChange={(e) => setLoanTypeId(e.target.value)}>
            <option value="">Choose a type</option>
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.defaultInterestRate}%)
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Amount
          <input type="number" min={1} required className={input} value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
        </label>
        <label className="text-sm">
          Tenure (months)
          <input type="number" min={1} max={120} required className={input} value={tenure} onChange={(e) => setTenure(Number(e.target.value))} />
        </label>
        <div className="text-sm self-end pb-2 text-gray-600">
          EMI about {inr(total / Math.max(1, tenure))}, total {inr(total)}
        </div>
        <label className="text-sm col-span-2">
          Purpose / remarks
          <input className={input} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </label>
      </div>
      <div className="border-t pt-3">
        <div className="text-sm font-medium mb-1">Add a loan type</div>
        <div className="grid grid-cols-4 gap-2">
          <input className="border rounded px-2 py-1.5 text-sm" placeholder="Code" value={newType.code} onChange={(e) => setNewType({ ...newType, code: e.target.value })} />
          <input className="border rounded px-2 py-1.5 text-sm col-span-2" placeholder="Name" value={newType.name} onChange={(e) => setNewType({ ...newType, name: e.target.value })} />
          <input type="number" min={0} className="border rounded px-2 py-1.5 text-sm" placeholder="Rate %" value={newType.rate} onChange={(e) => setNewType({ ...newType, rate: Number(e.target.value) })} />
        </div>
        <button type="button" className="mt-2 text-sm text-blue-600 disabled:opacity-50" disabled={!newType.code || !newType.name} onClick={addType}>
          + Add type
        </button>
      </div>
    </Shell>
  );
}

export function AmountDialog({
  title,
  subtitle,
  initial,
  submitLabel,
  onClose,
  onSubmit,
}: {
  title: string;
  subtitle: string;
  initial: number;
  submitLabel: string;
  onClose: () => void;
  onSubmit: (amount: number) => Promise<void>;
}) {
  const [amount, setAmount] = useState(initial);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    await onSubmit(amount);
    setBusy(false);
  };
  return (
    <Shell title={title} subtitle={subtitle} onClose={onClose} onSubmit={submit} submitLabel={submitLabel} busy={busy} error={null}>
      <label className="text-sm block">
        Approved amount
        <input type="number" min={1} max={initial} required className={input} value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
      </label>
      <p className="text-xs text-gray-500">You cannot approve your own request; the EMI is recalculated for the approved amount.</p>
    </Shell>
  );
}

export function ReasonDialog({ title, onClose, onSubmit }: { title: string; onClose: () => void; onSubmit: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    await onSubmit(reason);
    setBusy(false);
  };
  return (
    <Shell title={title} onClose={onClose} onSubmit={submit} submitLabel="Reject" busy={busy} error={null}>
      <label className="text-sm block">
        Reason
        <textarea required rows={3} className={input} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
    </Shell>
  );
}
