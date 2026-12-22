'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calculator, Download, Plus, RefreshCw, Search } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Shell } from '@/components/sales/DialogShell';
import { apiError } from '@/services/payroll-runs.service';
import { BonusCalculation, BonusType, currentFinancialYear, HrBonusService } from '@/services/hr-bonus.service';
import { EmployeeOption, HrLoansService } from '@/services/hr-loans.service';
import { inr } from './payslip-print';

export type BonusView = 'schemes' | 'annual' | 'performance' | 'processing';

const TONE: Record<string, string> = {
  Draft: 'bg-gray-100 text-gray-700',
  Approved: 'bg-blue-100 text-blue-800',
  Paid: 'bg-green-100 text-green-800',
  Cancelled: 'bg-red-100 text-red-700',
};
const CALC_LABEL: Record<string, string> = {
  Fixed: 'Fixed amount',
  PercentageOfBasic: '% of basic',
  PercentageOfGross: '% of gross',
  PercentageOfCTC: '% of CTC',
  Custom: 'Custom',
};
const empName = (e?: EmployeeOption) => (e ? e.fullName || `${e.firstName ?? ''} ${e.lastName ?? ''}`.trim() || e.employeeCode : '—');
const input = 'mt-1 w-full border rounded px-2 py-1.5';

type Dialog = { kind: 'scheme' } | { kind: 'generate' } | { kind: 'adjust'; calc: BonusCalculation };

/**
 * Bonus schemes and bonuses. `annual` and `performance` narrow to annual and
 * quarterly schemes; `processing` shows all bonuses with approval. Approved
 * bonuses are paid with the next payroll run.
 */
export default function BonusBoard({ view, title, subtitle }: { view: BonusView; title: string; subtitle: string }) {
  const [types, setTypes] = useState<BonusType[]>([]);
  const [calcs, setCalcs] = useState<BonusCalculation[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [fy, setFy] = useState(currentFinancialYear());
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);

  const frequency = view === 'annual' ? 'Annual' : view === 'performance' ? 'Quarterly' : null;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const ts = await HrBonusService.types();
      setTypes(ts);
      if (view !== 'schemes') {
        const [cs, emps] = await Promise.all([HrBonusService.calculations({ financialYear: fy }), HrLoansService.employees()]);
        setEmployees(emps);
        const ids = new Set(ts.filter((t) => !frequency || t.frequency === frequency).map((t) => t.id));
        setCalcs(cs.filter((c) => ids.has(c.bonusTypeId)));
      }
    } catch (e) {
      setError(apiError(e, 'Could not load bonuses'));
    } finally {
      setLoading(false);
    }
  }, [view, fy, frequency]);

  useEffect(() => {
    load();
  }, [load]);

  const byId = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const shownTypes = types.filter((t) => !frequency || t.frequency === frequency);
  const q = search.trim().toLowerCase();
  const shown = calcs.filter(
    (c) =>
      (status === 'all' || c.status === status) &&
      (!q || `${empName(byId.get(c.employeeId))} ${byId.get(c.employeeId)?.employeeCode ?? ''} ${c.bonusType?.name ?? ''}`.toLowerCase().includes(q)),
  );

  const run = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setDialog(null);
      setNotice(message);
      await load();
    } catch (e) {
      setError(apiError(e, 'The action failed'));
    } finally {
      setBusy(false);
    }
  };

  const approveAll = async () => {
    const drafts = shown.filter((c) => c.status === 'Draft');
    if (!drafts.length || !window.confirm(`Approve ${drafts.length} draft bonus(es) totalling ${inr(drafts.reduce((t, c) => t + (Number(c.finalAmount) || 0), 0))}?`)) return;
    setBusy(true);
    setError(null);
    const failed: string[] = [];
    for (const c of drafts) {
      try {
        await HrBonusService.approve(c.id);
      } catch (e) {
        failed.push(`${empName(byId.get(c.employeeId))}: ${apiError(e, 'failed')}`);
      }
    }
    setBusy(false);
    setNotice(`${drafts.length - failed.length} approved; paid with the next payroll run`);
    if (failed.length) setError(failed.join('; '));
    load();
  };

  const handleExport = () =>
    view === 'schemes'
      ? exportToCsv(
          'bonus-schemes',
          shownTypes.map((t) => ({ code: t.code, name: t.name, basis: CALC_LABEL[t.calculationType], percent: t.defaultPercent ?? '', amount: t.defaultAmount ?? '', frequency: t.frequency, statutory: t.isStatutory, active: t.isActive })),
        )
      : exportToCsv(
          `bonuses-${fy}`,
          shown.map((c) => ({
            employee: empName(byId.get(c.employeeId)),
            code: byId.get(c.employeeId)?.employeeCode ?? '',
            scheme: c.bonusType?.name ?? '',
            period: c.period ?? '',
            bonusable: c.bonusableAmount,
            calculated: c.calculatedAmount,
            adjustments: c.adjustments,
            final: c.finalAmount,
            status: c.status,
            paidOn: c.paidOn ? String(c.paidOn).slice(0, 10) : '',
          })),
        );

  const totals = {
    draft: calcs.filter((c) => c.status === 'Draft').reduce((t, c) => t + (Number(c.finalAmount) || 0), 0),
    approved: calcs.filter((c) => c.status === 'Approved').reduce((t, c) => t + (Number(c.finalAmount) || 0), 0),
    paid: calcs.filter((c) => c.status === 'Paid').reduce((t, c) => t + (Number(c.finalAmount) || 0), 0),
  };
  const btn = 'px-2 py-1 text-xs rounded border disabled:opacity-50';

  return (
    <div className="w-full h-full px-3 py-2 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
          <p className="text-sm text-gray-600">{subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          {view !== 'schemes' && (
            <input aria-label="Financial year" className="border rounded-lg px-2 py-2 text-sm w-24" value={fy} onChange={(e) => setFy(e.target.value)} />
          )}
          <button onClick={load} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button onClick={handleExport} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <Download className="h-4 w-4" /> Export
          </button>
          {view === 'schemes' ? (
            <button onClick={() => setDialog({ kind: 'scheme' })} className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1">
              <Plus className="h-4 w-4" /> New scheme
            </button>
          ) : (
            <>
              <button onClick={approveAll} disabled={busy} className="px-3 py-2 text-sm border rounded-lg disabled:opacity-50">
                Approve all drafts
              </button>
              <button onClick={() => setDialog({ kind: 'generate' })} className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1">
                <Calculator className="h-4 w-4" /> Compute bonuses
              </button>
            </>
          )}
        </div>
      </div>

      {view !== 'schemes' && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {[
            ['Bonuses', String(calcs.length)],
            ['Draft', inr(totals.draft)],
            ['Approved, awaiting payroll', inr(totals.approved)],
            ['Paid', inr(totals.paid)],
          ].map(([l, v]) => (
            <div key={l} className="bg-white border rounded-lg p-3">
              <div className="text-xs text-gray-500">{l}</div>
              <div className="text-xl font-semibold">{v}</div>
            </div>
          ))}
        </div>
      )}

      {error && <div className="p-2 text-sm rounded bg-red-50 text-red-700 border border-red-200">{error}</div>}
      {notice && <div className="p-2 text-sm rounded bg-green-50 text-green-700 border border-green-200">{notice}</div>}

      {view === 'schemes' ? (
        <div className="bg-white border rounded-lg overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-3 py-2">Scheme</th>
                <th className="px-3 py-2">Basis</th>
                <th className="px-3 py-2">Frequency</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && types.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-gray-500">No bonus schemes yet.</td>
                </tr>
              )}
              {types.map((t) => (
                <tr key={t.id} className="border-t">
                  <td className="px-3 py-2">
                    <div className="font-medium">{t.name}</div>
                    <div className="text-xs text-gray-500">
                      {t.code}
                      {t.isStatutory ? ' · statutory (Payment of Bonus Act)' : ''}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    {CALC_LABEL[t.calculationType]} {t.calculationType === 'Fixed' ? inr(t.defaultAmount) : t.defaultPercent != null ? `${t.defaultPercent}%` : ''}
                  </td>
                  <td className="px-3 py-2">{t.frequency}</td>
                  <td className="px-3 py-2">{t.isActive ? 'Active' : 'Inactive'}</td>
                  <td className="px-3 py-2">
                    <div className="flex gap-1">
                      <button
                        className={btn}
                        disabled={busy}
                        onClick={() => run(() => HrBonusService.updateType(t.id, { isActive: !t.isActive }), `${t.name} ${t.isActive ? 'deactivated' : 'activated'}`)}
                      >
                        {t.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        className={btn}
                        disabled={busy}
                        onClick={() => window.confirm(`Delete ${t.name}?`) && run(() => HrBonusService.deleteType(t.id), `${t.name} deleted`)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative w-72">
              <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
              <input className="pl-8 pr-3 py-2 border rounded-lg text-sm w-full" placeholder="Search employee or scheme" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select aria-label="Status" className="border rounded-lg px-2 py-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
              {['all', 'Draft', 'Approved', 'Paid'].map((s) => (
                <option key={s} value={s}>
                  {s === 'all' ? 'All statuses' : s}
                </option>
              ))}
            </select>
          </div>
          <div className="bg-white border rounded-lg overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-gray-600">
                <tr>
                  <th className="px-3 py-2">Employee</th>
                  <th className="px-3 py-2">Scheme</th>
                  <th className="px-3 py-2 text-right">Bonusable</th>
                  <th className="px-3 py-2 text-right">Calculated</th>
                  <th className="px-3 py-2 text-right">Adjustment</th>
                  <th className="px-3 py-2 text-right">Bonus</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td colSpan={8} className="px-3 py-6 text-center text-gray-500">Loading…</td>
                  </tr>
                )}
                {!loading && shown.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-3 py-6 text-center text-gray-500">No bonuses for {fy}. Compute them for a scheme.</td>
                  </tr>
                )}
                {shown.map((c) => (
                  <tr key={c.id} className="border-t">
                    <td className="px-3 py-2">
                      {empName(byId.get(c.employeeId))}
                      <div className="text-xs text-gray-500">{byId.get(c.employeeId)?.employeeCode}</div>
                    </td>
                    <td className="px-3 py-2">
                      {c.bonusType?.name}
                      {c.period && <span className="text-xs text-gray-500"> · {c.period}</span>}
                    </td>
                    <td className="px-3 py-2 text-right">{inr(c.bonusableAmount)}</td>
                    <td className="px-3 py-2 text-right">{inr(c.calculatedAmount)}</td>
                    <td className="px-3 py-2 text-right">{c.adjustments ? inr(c.adjustments) : '—'}</td>
                    <td className="px-3 py-2 text-right font-medium">{inr(c.finalAmount)}</td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-0.5 rounded-full text-xs ${TONE[c.status] ?? 'bg-gray-100'}`}>{c.status}</span>
                      {c.status === 'Approved' && c.payslipId && <div className="text-xs text-gray-500">on a processed payroll</div>}
                    </td>
                    <td className="px-3 py-2">
                      {c.status === 'Draft' && (
                        <div className="flex flex-wrap gap-1">
                          <button className={`${btn} bg-green-600 text-white border-green-600`} disabled={busy} onClick={() => run(() => HrBonusService.approve(c.id), 'Bonus approved')}>
                            Approve
                          </button>
                          <button className={btn} disabled={busy} onClick={() => setDialog({ kind: 'adjust', calc: c })}>
                            Adjust
                          </button>
                          <button className={btn} disabled={busy} onClick={() => run(() => HrBonusService.remove(c.id), 'Bonus removed')}>
                            Remove
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {dialog?.kind === 'scheme' && <SchemeDialog defaultFrequency={frequency ?? 'Annual'} onClose={() => setDialog(null)} onSubmit={(b) => run(() => HrBonusService.createType(b), `${b.name} created`)} busy={busy} />}
      {dialog?.kind === 'generate' && (
        <GenerateDialog
          types={shownTypes.filter((t) => t.isActive)}
          fy={fy}
          quarterly={view === 'performance'}
          busy={busy}
          onClose={() => setDialog(null)}
          onSubmit={(typeId, year, period) =>
            run(async () => {
              const r = await HrBonusService.generate(typeId, year, period);
              setFy(year);
              setNotice(`${r.created} draft bonus(es) computed; ${r.skippedExisting} already had one, ${r.ineligible} not eligible`);
            }, 'Bonuses computed')
          }
        />
      )}
      {dialog?.kind === 'adjust' && (
        <AdjustDialog calc={dialog.calc} busy={busy} onClose={() => setDialog(null)} onSubmit={(a, r) => run(() => HrBonusService.adjust(dialog.calc.id, a, r), 'Bonus adjusted')} />
      )}
    </div>
  );
}

function SchemeDialog({
  defaultFrequency,
  busy,
  onClose,
  onSubmit,
}: {
  defaultFrequency: string;
  busy: boolean;
  onClose: () => void;
  onSubmit: (b: Omit<BonusType, 'id' | 'isActive'>) => void;
}) {
  const [f, setF] = useState({
    code: '',
    name: '',
    calculationType: 'PercentageOfBasic' as BonusType['calculationType'],
    defaultPercent: 8.33,
    defaultAmount: 0,
    frequency: defaultFrequency as BonusType['frequency'],
    taxable: true,
    isStatutory: false,
  });
  const set = (k: string, v: unknown) => setF((x) => ({ ...x, [k]: v }));
  return (
    <Shell title="New bonus scheme" onClose={onClose} onSubmit={() => onSubmit(f)} submitLabel="Create" busy={busy} error={null}>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          Code
          <input required className={input} value={f.code} onChange={(e) => set('code', e.target.value)} />
        </label>
        <label className="text-sm">
          Name
          <input required className={input} value={f.name} onChange={(e) => set('name', e.target.value)} />
        </label>
        <label className="text-sm">
          Basis
          <select className={input} value={f.calculationType} onChange={(e) => set('calculationType', e.target.value)}>
            {Object.entries(CALC_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {f.calculationType === 'Fixed' ? (
          <label className="text-sm">
            Amount
            <input type="number" min={0} className={input} value={f.defaultAmount} onChange={(e) => set('defaultAmount', Number(e.target.value))} />
          </label>
        ) : (
          <label className="text-sm">
            Percent
            <input type="number" min={0} step="0.01" className={input} value={f.defaultPercent} onChange={(e) => set('defaultPercent', Number(e.target.value))} />
          </label>
        )}
        <label className="text-sm">
          Frequency
          <select className={input} value={f.frequency} onChange={(e) => set('frequency', e.target.value)}>
            {['Annual', 'Quarterly', 'Monthly', 'OneTime'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label className="text-sm flex items-center gap-2 mt-6">
          <input type="checkbox" checked={f.isStatutory} onChange={(e) => set('isStatutory', e.target.checked)} /> Statutory bonus (8.33% to 20% of basic up to 7,000, basic up to 21,000)
        </label>
      </div>
    </Shell>
  );
}

function GenerateDialog({
  types,
  fy,
  quarterly,
  busy,
  onClose,
  onSubmit,
}: {
  types: BonusType[];
  fy: string;
  quarterly: boolean;
  busy: boolean;
  onClose: () => void;
  onSubmit: (typeId: string, fy: string, period?: string) => void;
}) {
  const [typeId, setTypeId] = useState(types[0]?.id ?? '');
  const [year, setYear] = useState(fy);
  const [period, setPeriod] = useState(quarterly ? 'Q1' : '');
  const monthly = types.find((t) => t.id === typeId)?.frequency === 'Monthly';
  const periods = monthly ? MONTHS : QUARTERS;
  const choose = (id: string) => {
    setTypeId(id);
    const freq = types.find((t) => t.id === id)?.frequency;
    setPeriod(freq === 'Monthly' ? MONTHS[0] : freq === 'Quarterly' ? 'Q1' : '');
  };
  useEffect(() => {
    if (monthly && !MONTHS.includes(period)) setPeriod(MONTHS[0]);
  }, [monthly, period]);
  return (
    <Shell title="Compute bonuses" subtitle="A draft for every active employee who is eligible and has none yet" onClose={onClose} onSubmit={() => onSubmit(typeId, year, period || undefined)} submitLabel="Compute" busy={busy} error={types.length ? null : 'Create an active scheme first'}>
      <label className="text-sm block">
        Scheme
        <select required className={input} value={typeId} onChange={(e) => choose(e.target.value)}>
          {types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          Financial year
          <input required pattern="\d{4}-\d{2}" className={input} value={year} onChange={(e) => setYear(e.target.value)} />
        </label>
        <label className="text-sm">
          {monthly ? 'Month' : 'Quarter'}
          <select required={monthly} className={input} value={period} onChange={(e) => setPeriod(e.target.value)}>
            {!monthly && <option value="">None</option>}
            {periods.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
    </Shell>
  );
}

const QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'];
/** Months of the financial year (April to March); a monthly scheme is computed per month. */
const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];

function AdjustDialog({
  calc,
  busy,
  onClose,
  onSubmit,
}: {
  calc: BonusCalculation;
  busy: boolean;
  onClose: () => void;
  onSubmit: (adjustment: number, remarks?: string) => void;
}) {
  const [adj, setAdj] = useState(calc.adjustments || 0);
  const [remarks, setRemarks] = useState(calc.remarks ?? '');
  return (
    <Shell title="Adjust bonus" subtitle={`Calculated ${inr(calc.calculatedAmount)}; final ${inr(calc.calculatedAmount + adj)}`} onClose={onClose} onSubmit={() => onSubmit(adj, remarks || undefined)} submitLabel="Save" busy={busy} error={null}>
      <label className="text-sm block">
        Adjustment (negative to reduce)
        <input type="number" className={input} value={adj} onChange={(e) => setAdj(Number(e.target.value))} />
      </label>
      <label className="text-sm block">
        Reason
        <input required className={input} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
      </label>
    </Shell>
  );
}
