'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, FileText, Plus, Printer, RefreshCw, X } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Shell } from '@/components/sales/DialogShell';
import {
  apiError,
  PayrollRun,
  PayrollRunStatus,
  PayrollRunsService,
  RUN_STATUS_LABEL,
  SalarySlip,
} from '@/services/payroll-runs.service';
import { inr, monthName, printPayslips } from './payslip-print';

export type PayrollStage = 'run' | 'verification' | 'disbursement';

const STAGE_STATUSES: Record<PayrollStage, PayrollRunStatus[]> = {
  run: ['Draft', 'Processed', 'Verified', 'Approved', 'Posted', 'Paid', 'Cancelled'],
  verification: ['Processed', 'Verified'],
  disbursement: ['Approved', 'Posted', 'Paid'],
};

const TONE: Record<PayrollRunStatus, string> = {
  Draft: 'bg-gray-100 text-gray-700',
  Processing: 'bg-blue-100 text-blue-700',
  Processed: 'bg-amber-100 text-amber-800',
  Verified: 'bg-indigo-100 text-indigo-800',
  Approved: 'bg-green-100 text-green-800',
  Posted: 'bg-purple-100 text-purple-800',
  Paid: 'bg-emerald-100 text-emerald-800',
  Cancelled: 'bg-red-100 text-red-700',
};

type Dialog =
  | { kind: 'new' }
  | { kind: 'reason'; run: PayrollRun; action: 'send-back' | 'cancel' }
  | { kind: 'pay'; run: PayrollRun };

const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** Payroll runs with the next step each run can take at this stage. */
/** Outcome of settling a paid run's recoveries, for the notice line. */
export function recoveryMessage(r: PayrollRun): string {
  const left = r.metadata?.recoveryErrors ?? [];
  return left.length
    ? `${r.payrollNumber}: ${left.length} recover${left.length === 1 ? 'y' : 'ies'} could not be settled (${left.join('; ')})`
    : `${r.payrollNumber}: loan, advance and bonus recoveries settled`;
}

export default function PayrollRunsBoard({
  stage,
  title,
  subtitle,
}: {
  stage: PayrollStage;
  title: string;
  subtitle: string;
}) {
  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | PayrollRunStatus>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [open, setOpen] = useState<PayrollRun | null>(null);
  const [slips, setSlips] = useState<SalarySlip[]>([]);

  const statuses = STAGE_STATUSES[stage];

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRuns(await PayrollRunsService.list(statuses.join(',')));
    } catch (e) {
      setError(apiError(e, 'Could not load payroll runs'));
    } finally {
      setLoading(false);
    }
    // statuses is derived from the stage prop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  useEffect(() => {
    load();
  }, [load]);

  const replace = (r: PayrollRun, message: string) => {
    setRuns((list) => {
      const next = list.some((x) => x.id === r.id) ? list.map((x) => (x.id === r.id ? r : x)) : [r, ...list];
      return next.filter((x) => statuses.includes(x.status));
    });
    setDialog(null);
    setNotice(message);
    if (open?.id === r.id) setOpen(r);
  };

  const act = async (run: PayrollRun, fn: () => Promise<PayrollRun>, message: (r: PayrollRun) => string) => {
    setBusy(run.id);
    setError(null);
    setNotice(null);
    try {
      const r = await fn();
      replace(r, message(r));
      if (open?.id === r.id) setSlips(await PayrollRunsService.slips(r.id));
    } catch (e) {
      setError(apiError(e, 'The action failed'));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (run: PayrollRun) => {
    if (!window.confirm(`Delete draft ${run.payrollNumber}?`)) return;
    setBusy(run.id);
    try {
      await PayrollRunsService.remove(run.id);
      setRuns((l) => l.filter((x) => x.id !== run.id));
      setNotice(`${run.payrollNumber} deleted`);
    } catch (e) {
      setError(apiError(e, 'Could not delete'));
    } finally {
      setBusy(null);
    }
  };

  const openSlips = async (run: PayrollRun) => {
    setOpen(run);
    setSlips([]);
    try {
      setSlips(await PayrollRunsService.slips(run.id));
    } catch (e) {
      setError(apiError(e, 'Could not load slips'));
    }
  };

  const shown = useMemo(() => runs.filter((r) => filter === 'all' || r.status === filter), [runs, filter]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    runs.forEach((r) => (c[r.status] = (c[r.status] ?? 0) + 1));
    return c;
  }, [runs]);

  const handleExport = () =>
    exportToCsv(
      `payroll-runs-${stage}`,
      shown.map((r) => ({
        payroll: r.payrollNumber,
        title: r.title,
        period: `${monthName(r.month)} ${r.year}`,
        employees: r.processedEmployees,
        gross: Number(r.totalGrossSalary),
        deductions: Number(r.totalDeductions),
        net: Number(r.totalNetSalary),
        employerContributions: Number(r.totalEmployerContributions),
        status: r.status,
        paymentReference: r.paymentReferenceNumber ?? '',
      })),
    );

  const exportBankAdvice = () =>
    open &&
    exportToCsv(
      `bank-advice-${open.payrollNumber}`,
      slips.map((s) => ({
        employeeCode: s.employeeCode,
        employeeName: s.employeeName,
        bankAccount: s.bankAccount ?? '',
        paymentMode: s.paymentMode ?? '',
        netPay: Number(s.netSalary),
      })),
    );

  const button = 'px-2 py-1 text-xs rounded border disabled:opacity-50';

  const actions = (r: PayrollRun) => {
    const b = busy === r.id;
    switch (r.status) {
      case 'Draft':
        return (
          <>
            <button className={`${button} bg-blue-600 text-white border-blue-600`} disabled={b} onClick={() => act(r, () => PayrollRunsService.process(r.id), (x) => `${x.payrollNumber} processed: ${x.processedEmployees} slips`)}>
              Process
            </button>
            <button className={button} disabled={b} onClick={() => remove(r)}>
              Delete
            </button>
          </>
        );
      case 'Processed':
        return (
          <>
            <button className={`${button} bg-indigo-600 text-white border-indigo-600`} disabled={b} onClick={() => act(r, () => PayrollRunsService.verify(r.id), (x) => `${x.payrollNumber} verified`)}>
              Verify
            </button>
            <button className={button} disabled={b} onClick={() => setDialog({ kind: 'reason', run: r, action: 'send-back' })}>
              Send back
            </button>
          </>
        );
      case 'Verified':
        return (
          <>
            <button className={`${button} bg-green-600 text-white border-green-600`} disabled={b} onClick={() => act(r, () => PayrollRunsService.approve(r.id), (x) => `${x.payrollNumber} approved`)}>
              Approve
            </button>
            <button className={button} disabled={b} onClick={() => setDialog({ kind: 'reason', run: r, action: 'send-back' })}>
              Send back
            </button>
          </>
        );
      case 'Approved':
        return (
          <>
            <button className={`${button} bg-purple-600 text-white border-purple-600`} disabled={b} onClick={() => act(r, () => PayrollRunsService.postToLedger(r.id), (x) => `${x.payrollNumber} posted to the ledger`)}>
              Post to ledger
            </button>
            <button className={button} disabled={b} onClick={() => setDialog({ kind: 'reason', run: r, action: 'cancel' })}>
              Cancel
            </button>
          </>
        );
      case 'Posted':
        return (
          <button className={`${button} bg-emerald-600 text-white border-emerald-600`} disabled={b} onClick={() => setDialog({ kind: 'pay', run: r })}>
            Record payment
          </button>
        );
      case 'Paid':
        return (
          <button
            className={`${button} ${r.metadata?.recoveryErrors?.length ? 'bg-amber-600 text-white border-amber-600' : ''}`}
            disabled={b}
            title={r.metadata?.recoveryErrors?.length ? `Not settled: ${(r.metadata.recoveryErrors ?? []).join('; ')}` : 'Mark loan EMIs, advance instalments and bonuses on these slips as recovered'}
            onClick={() => act(r, () => PayrollRunsService.settleRecoveries(r.id), recoveryMessage)}
          >
            Settle recoveries
          </button>
        );
      default:
        return null;
    }
  };

  return (
    <div className="w-full h-full px-3 py-2 space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
          <p className="text-sm text-gray-600">{subtitle}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load}>
            <RefreshCw /> Refresh
          </Button>
          <Button variant="outline" onClick={handleExport}>
            <Download /> Export
          </Button>
          {stage === 'run' && (
            <Button onClick={() => setDialog({ kind: 'new' })}>
              <Plus /> New payroll run
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['all', ...statuses] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`px-1.5 py-0.5 text-xs rounded border ${filter === s ? 'bg-gray-900 text-white border-gray-900' : 'bg-white'}`}
          >
            {s === 'all' ? `All (${runs.length})` : `${RUN_STATUS_LABEL[s]} (${counts[s] ?? 0})`}
          </button>
        ))}
      </div>

      {error && <div className="p-2 text-sm rounded bg-red-50 text-red-700 border border-red-200">{error}</div>}
      {notice && <div className="p-2 text-sm rounded bg-green-50 text-green-700 border border-green-200">{notice}</div>}

      <div className="bg-white border rounded-lg overflow-x-auto">
        <DataGrid>
          <thead className="text-gray-600">
            <tr>
              <th>Payroll</th>
              <th>Period</th>
              <th className="text-right">Employees</th>
              <th className="text-right">Gross</th>
              <th className="text-right">Deductions</th>
              <th className="text-right">Net pay</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={8} className="text-center text-gray-500">Loading…</td>
              </tr>
            )}
            {!loading && shown.length === 0 && (
              <tr>
                <td colSpan={8} className="text-center text-gray-500">No payroll runs here.</td>
              </tr>
            )}
            {shown.map((r) => (
              <tr key={r.id} className="border-t">
                <td>
                  <div className="font-medium">{r.payrollNumber}</div>
                  <div className="text-xs text-gray-500">{r.title}</div>
                  {r.remarks && <div className="text-xs text-amber-700">{r.remarks}</div>}
                </td>
                <td>
                  {monthName(r.month)} {r.year}
                  <div className="text-xs text-gray-500">Pay on {String(r.paymentDate).slice(0, 10)}</div>
                </td>
                <td className="text-right">{r.processedEmployees}</td>
                <td className="text-right">{inr(r.totalGrossSalary)}</td>
                <td className="text-right">{inr(r.totalDeductions)}</td>
                <td className="text-right font-medium">{inr(r.totalNetSalary)}</td>
                <td>
                  <span className={`px-1.5 py-0.5 rounded text-xs ${TONE[r.status]}`}>{RUN_STATUS_LABEL[r.status]}</span>
                  <div className="text-xs text-gray-500 mt-1">
                    {r.paidBy
                      ? `Paid by ${r.paidBy}, ref ${r.paymentReferenceNumber}`
                      : r.postedBy
                        ? `Posted by ${r.postedBy}`
                        : r.approvedBy
                          ? `Approved by ${r.approvedBy}`
                          : r.verifiedBy
                            ? `Verified by ${r.verifiedBy}`
                            : r.processedBy
                              ? `Processed by ${r.processedBy}`
                              : ''}
                  </div>
                </td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    {r.status !== 'Draft' && r.status !== 'Cancelled' && (
                      <button className={button} onClick={() => openSlips(r)}>
                        Slips
                      </button>
                    )}
                    {actions(r)}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </DataGrid>
      </div>

      {open && (
        <div className="fixed inset-0 bg-gray-950/40 z-40 flex justify-end" role="dialog" aria-modal="true">
          <div className="bg-white w-full max-w-4xl h-full flex flex-col">
            <div className="flex items-center justify-between px-3 py-2 border-b">
              <div>
                <h2 className="font-semibold">
                  {open.payrollNumber} · {monthName(open.month)} {open.year}
                </h2>
                <p className="text-sm text-gray-500">
                  {slips.length} slips · net {inr(open.totalNetSalary)} · employer contributions {inr(open.totalEmployerContributions)}
                </p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => printPayslips(slips)} disabled={!slips.length}>
                  <Printer /> Print all
                </Button>
                <Button variant="outline" size="sm" onClick={exportBankAdvice} disabled={!slips.length}>
                  <FileText /> Bank advice
                </Button>
                <Button variant="ghost" size="icon" aria-label="Close" onClick={() => setOpen(null)}>
                  <X />
                </Button>
              </div>
            </div>
            <div className="overflow-y-auto">
              <DataGrid emptyText={null}>
                <thead className="text-gray-600">
                  <tr>
                    <th>Employee</th>
                    <th className="text-right">Gross</th>
                    <th className="text-right">PF</th>
                    <th className="text-right">ESI</th>
                    <th className="text-right">PT</th>
                    <th className="text-right">TDS</th>
                    <th className="text-right">Net</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {slips.map((s) => (
                    <tr key={s.id} className="border-t">
                      <td>
                        {s.employeeName}
                        <div className="text-xs text-gray-500">
                          {s.employeeCode} · {s.department || '—'} · {s.status}
                        </div>
                      </td>
                      <td className="text-right">{inr(s.grossSalary)}</td>
                      <td className="text-right">{inr(s.pfEmployeeContribution)}</td>
                      <td className="text-right">{inr(s.esiEmployeeContribution)}</td>
                      <td className="text-right">{inr(s.professionalTax)}</td>
                      <td className="text-right">{inr(s.tds)}</td>
                      <td className="text-right font-medium">{inr(s.netSalary)}</td>
                      <td>
                        <button className={button} onClick={() => printPayslips([s])}>
                          Payslip
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            </div>
          </div>
        </div>
      )}

      {dialog?.kind === 'new' && <NewRunDialog onClose={() => setDialog(null)} onCreated={(r) => replace(r, `${r.payrollNumber} created as draft`)} />}
      {dialog?.kind === 'reason' && (
        <ReasonDialog
          title={dialog.action === 'cancel' ? `Cancel ${dialog.run.payrollNumber}` : `Send ${dialog.run.payrollNumber} back to draft`}
          hint={dialog.action === 'cancel' ? 'The run and its slips are cancelled.' : 'Its slips are discarded; process again after fixing.'}
          onClose={() => setDialog(null)}
          onSubmit={(reason) =>
            dialog.action === 'cancel'
              ? PayrollRunsService.cancel(dialog.run.id, reason).then((r) => replace(r, `${r.payrollNumber} cancelled`))
              : PayrollRunsService.sendBack(dialog.run.id, reason).then((r) => replace(r, `${r.payrollNumber} sent back to draft`))
          }
        />
      )}
      {dialog?.kind === 'pay' && (
        <PayDialog run={dialog.run} onClose={() => setDialog(null)} onPaid={(r) => replace(r, `${r.payrollNumber} paid (${r.paymentReferenceNumber})`)} />
      )}
    </div>
  );
}

function NewRunDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (r: PayrollRun) => void }) {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [paymentDate, setPaymentDate] = useState(ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const start = new Date(Date.UTC(year, month - 1, 1));
      const end = new Date(Date.UTC(year, month, 0));
      onCreated(
        await PayrollRunsService.create({
          title: `Payroll ${monthName(month)} ${year}`,
          month,
          year,
          startDate: ymd(start),
          endDate: ymd(end),
          paymentDate,
        }),
      );
    } catch (e) {
      setError(apiError(e, 'Could not create the run'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title="New payroll run" subtitle="Monthly run for all payable employees" onClose={onClose} onSubmit={submit} submitLabel="Create draft" busy={busy} error={error}>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          Month
          <select className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {monthName(i + 1)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Year
          <input type="number" className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" value={year} onChange={(e) => setYear(Number(e.target.value))} />
        </label>
        <label className="text-sm col-span-2">
          Payment date
          <input type="date" required className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
        </label>
      </div>
    </Shell>
  );
}

function ReasonDialog({
  title,
  hint,
  onClose,
  onSubmit,
}: {
  title: string;
  hint: string;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<unknown>;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(reason);
    } catch (e) {
      setError(apiError(e, 'The action failed'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title={title} subtitle={hint} onClose={onClose} onSubmit={submit} submitLabel="Confirm" busy={busy} error={error}>
      <label className="text-sm block">
        Reason
        <textarea required className="py-1.5 mt-1 w-full rounded border border-gray-300 px-2 text-sm" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
    </Shell>
  );
}

function PayDialog({ run, onClose, onPaid }: { run: PayrollRun; onClose: () => void; onPaid: (r: PayrollRun) => void }) {
  const [ref, setRef] = useState('');
  const [txn, setTxn] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      onPaid(await PayrollRunsService.markPaid(run.id, ref, txn || undefined));
    } catch (e) {
      setError(apiError(e, 'Could not record the payment'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell
      title={`Record salary payment for ${run.payrollNumber}`}
      subtitle={`Net pay ${inr(run.totalNetSalary)}; posts Dr salary payable, Cr bank and marks every slip paid`}
      onClose={onClose}
      onSubmit={submit}
      submitLabel="Record payment"
      busy={busy}
      error={error}
    >
      <label className="text-sm block">
        Payment reference (NEFT batch / UTR)
        <input required className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" value={ref} onChange={(e) => setRef(e.target.value)} />
      </label>
      <label className="text-sm block">
        Bank transaction id (optional)
        <input className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" value={txn} onChange={(e) => setTxn(e.target.value)} />
      </label>
    </Shell>
  );
}
