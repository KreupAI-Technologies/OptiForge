'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Plus, RefreshCw, X } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Shell } from '@/components/sales/DialogShell';
import { apiError } from '@/services/payroll-runs.service';
import { HrStatutoryService, ReturnKind, StatutoryReturn } from '@/services/hr-statutory.service';
import { inr, monthName } from './payslip-print';

const LABEL: Record<ReturnKind, { name: string; id: string; employee: string; employer: string; file: string }> = {
  pf: { name: 'PF ECR return', id: 'UAN', employee: 'Employee share', employer: 'Employer share', file: 'ECR' },
  esi: { name: 'ESI return', id: 'ESI no.', employee: 'Employee 0.75%', employer: 'Employer 3.25%', file: 'ESI' },
  pt: { name: 'Professional tax return', id: '', employee: 'PT deducted', employer: '', file: 'PT' },
  tds: { name: 'TDS challan (salaries)', id: 'PAN', employee: 'TDS deducted', employer: '', file: 'TDS' },
};

/**
 * Monthly statutory returns: prepared from the month's approved payroll,
 * then filed with the challan number and payment date (late if after the
 * due date).
 */
export default function StatutoryReturnsBoard({ kind, title, subtitle }: { kind: ReturnKind; title: string; subtitle: string }) {
  const L = LABEL[kind];
  const [rows, setRows] = useState<StatutoryReturn[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ kind: 'generate' } | { kind: 'file'; row: StatutoryReturn } | null>(null);
  const [open, setOpen] = useState<StatutoryReturn | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows((await HrStatutoryService.list(kind)).sort((a, b) => (b.period ?? '').localeCompare(a.period ?? '')));
    } catch (e) {
      setError(apiError(e, 'Could not load returns'));
    } finally {
      setLoading(false);
    }
  }, [kind]);

  useEffect(() => {
    load();
  }, [load]);

  const upsert = (r: StatutoryReturn, message: string) => {
    setRows((l) => [r, ...l.filter((x) => x.id !== r.id)].sort((a, b) => (b.period ?? '').localeCompare(a.period ?? '')));
    setDialog(null);
    setNotice(message);
  };

  const regenerate = async (r: StatutoryReturn) => {
    setError(null);
    try {
      const d = r.details ?? {};
      upsert(await HrStatutoryService.generate(kind, d.month!, d.year!), `${L.name} for ${r.period} recalculated`);
    } catch (e) {
      setError(apiError(e, 'Could not recalculate'));
    }
  };

  const remove = async (r: StatutoryReturn) => {
    if (!window.confirm(`Delete the ${r.period} return?`)) return;
    try {
      await HrStatutoryService.remove(r.id);
      setRows((l) => l.filter((x) => x.id !== r.id));
      setNotice(`${r.period} return deleted`);
    } catch (e) {
      setError(apiError(e, 'Could not delete'));
    }
  };

  const exportLines = (r: StatutoryReturn) =>
    exportToCsv(
      `${L.file}-${r.period}`,
      (r.details?.lines ?? []).map((l) => ({
        employeeCode: l.employeeCode,
        employeeName: l.employeeName,
        ...(L.id ? { [L.id]: l.uan ?? l.esiNumber ?? l.pan ?? '' } : {}),
        wage: l.wage,
        [L.employee]: l.employeeShare,
        ...(L.employer ? { [L.employer]: l.employerShare } : {}),
      })),
    );

  const handleExport = () =>
    exportToCsv(
      `${L.file}-returns`,
      rows.map((r) => ({
        period: r.period,
        employees: r.details?.employees ?? 0,
        wages: r.details?.wages ?? 0,
        amount: Number(r.amount),
        dueDate: r.details?.dueDate ?? '',
        status: r.status,
        challan: r.details?.challanNumber ?? '',
        paidOn: r.details?.paidOn ?? '',
        late: r.details?.late ? 'yes' : '',
      })),
    );

  const pending = rows.filter((r) => r.status !== 'filed');
  const late = rows.filter((r) => r.details?.late).length;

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
          <button onClick={() => setDialog({ kind: 'generate' })} className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1">
            <Plus className="h-4 w-4" /> Prepare return
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <Stat label="Returns" value={String(rows.length)} />
        <Stat label="Awaiting filing" value={String(pending.length)} />
        <Stat label="Amount awaiting deposit" value={inr(pending.reduce((t, r) => t + Number(r.amount), 0))} />
        <Stat label="Filed late" value={String(late)} />
      </div>

      {error && <div className="p-2 text-sm rounded bg-red-50 text-red-700 border border-red-200">{error}</div>}
      {notice && <div className="p-2 text-sm rounded bg-green-50 text-green-700 border border-green-200">{notice}</div>}

      <div className="bg-white border rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-600">
            <tr>
              <th className="px-3 py-2">Period</th>
              <th className="px-3 py-2 text-right">Employees</th>
              <th className="px-3 py-2 text-right">Wages</th>
              <th className="px-3 py-2 text-right">{L.employee}</th>
              {L.employer && <th className="px-3 py-2 text-right">{L.employer}</th>}
              <th className="px-3 py-2 text-right">Total</th>
              <th className="px-3 py-2">Due</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={9} className="px-3 py-6 text-center text-gray-500">Loading…</td>
              </tr>
            )}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-6 text-center text-gray-500">No returns yet. Prepare one for a month with approved payroll.</td>
              </tr>
            )}
            {rows.map((r) => {
              const d = r.details ?? {};
              return (
                <tr key={r.id} className="border-t">
                  <td className="px-3 py-2 font-medium">
                    {d.month ? `${monthName(d.month)} ${d.year}` : r.period}
                    <div className="text-xs text-gray-500">{(d.payrolls ?? []).join(', ')}</div>
                  </td>
                  <td className="px-3 py-2 text-right">{d.employees ?? 0}</td>
                  <td className="px-3 py-2 text-right">{inr(d.wages)}</td>
                  <td className="px-3 py-2 text-right">{inr(d.employeeShare)}</td>
                  {L.employer && <td className="px-3 py-2 text-right">{inr(d.employerShare)}</td>}
                  <td className="px-3 py-2 text-right font-medium">{inr(r.amount)}</td>
                  <td className="px-3 py-2">{d.dueDate ?? '—'}</td>
                  <td className="px-3 py-2">
                    {r.status === 'filed' ? (
                      <span className={`px-2 py-0.5 rounded-full text-xs ${d.late ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-800'}`}>
                        Filed {d.paidOn}
                        {d.late ? ' (late)' : ''}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-xs bg-blue-100 text-blue-800">Ready to file</span>
                    )}
                    {d.challanNumber && <div className="text-xs text-gray-500 mt-1">Challan {d.challanNumber}</div>}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      <button className="px-2 py-1 text-xs border rounded" onClick={() => setOpen(r)}>
                        Lines
                      </button>
                      <button className="px-2 py-1 text-xs border rounded" onClick={() => exportLines(r)}>
                        {L.file} file
                      </button>
                      {r.status !== 'filed' && (
                        <>
                          <button className="px-2 py-1 text-xs border rounded" onClick={() => regenerate(r)}>
                            Recalculate
                          </button>
                          <button className="px-2 py-1 text-xs rounded bg-green-600 text-white" onClick={() => setDialog({ kind: 'file', row: r })}>
                            Record filing
                          </button>
                          <button className="px-2 py-1 text-xs border rounded text-red-700" onClick={() => remove(r)}>
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="fixed inset-0 bg-black/40 z-40 flex justify-end" role="dialog" aria-modal="true">
          <div className="bg-white w-full max-w-3xl h-full flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b">
              <h2 className="font-semibold">
                {L.name} · {open.period}
              </h2>
              <button aria-label="Close" className="p-1 rounded hover:bg-gray-100" onClick={() => setOpen(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-gray-600">
                  <tr>
                    <th className="px-3 py-2">Employee</th>
                    {L.id && <th className="px-3 py-2">{L.id}</th>}
                    <th className="px-3 py-2 text-right">Wage</th>
                    <th className="px-3 py-2 text-right">{L.employee}</th>
                    {L.employer && <th className="px-3 py-2 text-right">{L.employer}</th>}
                  </tr>
                </thead>
                <tbody>
                  {(open.details?.lines ?? []).map((l) => (
                    <tr key={l.employeeCode} className="border-t">
                      <td className="px-3 py-2">
                        {l.employeeName} <span className="text-xs text-gray-500">{l.employeeCode}</span>
                      </td>
                      {L.id && <td className="px-3 py-2">{l.uan ?? l.esiNumber ?? l.pan ?? '—'}</td>}
                      <td className="px-3 py-2 text-right">{inr(l.wage)}</td>
                      <td className="px-3 py-2 text-right">{inr(l.employeeShare)}</td>
                      {L.employer && <td className="px-3 py-2 text-right">{inr(l.employerShare)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {dialog?.kind === 'generate' && (
        <GenerateDialog kind={kind} name={L.name} onClose={() => setDialog(null)} onDone={(r) => upsert(r, `${L.name} for ${r.period} prepared`)} />
      )}
      {dialog?.kind === 'file' && (
        <FileDialog row={dialog.row} onClose={() => setDialog(null)} onDone={(r) => upsert(r, `${r.period} return filed`)} />
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white border rounded-lg p-3">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-xl font-semibold">{value}</div>
    </div>
  );
}

function GenerateDialog({ kind, name, onClose, onDone }: { kind: ReturnKind; name: string; onClose: () => void; onDone: (r: StatutoryReturn) => void }) {
  const prev = new Date();
  prev.setMonth(prev.getMonth() - 1);
  const [month, setMonth] = useState(prev.getMonth() + 1);
  const [year, setYear] = useState(prev.getFullYear());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      onDone(await HrStatutoryService.generate(kind, month, year));
    } catch (e) {
      setError(apiError(e, 'Could not prepare the return'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title={`Prepare ${name}`} subtitle="From the slips of the month's approved payroll" onClose={onClose} onSubmit={submit} submitLabel="Prepare" busy={busy} error={error}>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          Month
          <select className="mt-1 w-full border rounded px-2 py-1.5" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {monthName(i + 1)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Year
          <input type="number" className="mt-1 w-full border rounded px-2 py-1.5" value={year} onChange={(e) => setYear(Number(e.target.value))} />
        </label>
      </div>
    </Shell>
  );
}

function FileDialog({ row, onClose, onDone }: { row: StatutoryReturn; onClose: () => void; onDone: (r: StatutoryReturn) => void }) {
  const [challanNumber, setChallan] = useState('');
  const [ack, setAck] = useState('');
  const [paidOn, setPaidOn] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      onDone(await HrStatutoryService.file(row.id, { challanNumber, paidOn, acknowledgementNumber: ack || undefined }));
    } catch (e) {
      setError(apiError(e, 'Could not record the filing'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell
      title={`Record filing for ${row.period}`}
      subtitle={`Amount ${inr(row.amount)}, due ${row.details?.dueDate ?? '—'}`}
      onClose={onClose}
      onSubmit={submit}
      submitLabel="Record filing"
      busy={busy}
      error={error}
    >
      <label className="text-sm block">
        Challan / TRRN number
        <input required className="mt-1 w-full border rounded px-2 py-1.5" value={challanNumber} onChange={(e) => setChallan(e.target.value)} />
      </label>
      <label className="text-sm block">
        Paid on
        <input required type="date" className="mt-1 w-full border rounded px-2 py-1.5" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
      </label>
      <label className="text-sm block">
        Acknowledgement number (optional)
        <input className="mt-1 w-full border rounded px-2 py-1.5" value={ack} onChange={(e) => setAck(e.target.value)} />
      </label>
    </Shell>
  );
}
