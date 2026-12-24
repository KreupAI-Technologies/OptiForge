'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState } from 'react';
import { AlertTriangle, Download, Loader2, Plus, Trash2, X } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { exportToCsv } from '@/lib/export';
import { LiveTabShell, StatCard, money, useLoader } from '@/components/ui/LiveTabShell';
import {
  CostRangeKind,
  HrTrainingService,
  num,
} from '@/services/hr-training.service';
import { ListSelect } from '@/components/ui/ListSelect';
import { listStart } from '@/lib/option-lists';

const COLORS = ['var(--chart-3)', 'var(--chart-6)', 'var(--chart-7)', 'var(--chart-2)', 'var(--chart-4)', 'var(--chart-5)'];
const RANGES: Array<{ value: CostRangeKind; label: string }> = [
  { value: 'ytd', label: 'Year to date' },
  { value: 'last-quarter', label: 'Last quarter' },
  { value: 'last-year', label: 'Last year' },
];

const fmt = (n: number | null) => (n === null ? '—' : money(n));
function Delta({ value, lowerIsBetter = true }: { value: number | null; lowerIsBetter?: boolean }) {
  if (value === null) return <span className="text-xs text-gray-400">no prior figure</span>;
  const good = lowerIsBetter ? value <= 0 : value >= 0;
  return (
    <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${good ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
      {value > 0 ? '+' : ''}
      {value}% vs prior period
    </span>
  );
}

function RecordCostDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const refs = useLoader(async () => {
    const [budgets, programs] = await Promise.all([HrTrainingService.budgets(), HrTrainingService.programs()]);
    return { budgets, programs };
  });
  const [f, setF] = useState({
    costType: listStart('cost_type'),
    description: '',
    amount: '',
    taxAmount: '',
    costDate: new Date().toISOString().slice(0, 10),
    budgetId: '',
    programId: '',
    vendorName: '',
    invoiceNumber: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm';

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await HrTrainingService.recordCost({
        costType: f.costType,
        description: (f.description ?? '').trim(),
        amount: Number(f.amount),
        taxAmount: f.taxAmount ? Number(f.taxAmount) : undefined,
        costDate: f.costDate,
        budgetId: f.budgetId || undefined,
        programId: f.programId || undefined,
        vendorName: (f.vendorName ?? '').trim() || undefined,
        invoiceNumber: (f.invoiceNumber ?? '').trim() || undefined,
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to record the cost');
    } finally {
      setSaving(false);
    }
  };

  const valid = (f.description ?? '').trim() && Number(f.amount) > 0 && f.costDate;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
      <div className="w-full max-w-lg rounded-lg bg-white">
        <div className="flex items-center justify-between border-b p-3">
          <h2 className="text-base font-semibold">Record training cost</h2>
          <button type="button" onClick={onClose} aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-2 gap-3 p-3 text-sm">
          <label className="col-span-2">Description
            <input className={input} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Trainer fee for welding batch 3" />
          </label>
          <label>Type
            <ListSelect list="cost_type" className={input} value={f.costType} onChange={(e) => setF({ ...f, costType: e.target.value })} />
          </label>
          <label>Date
            <input type="date" className={input} value={f.costDate} onChange={(e) => setF({ ...f, costDate: e.target.value })} />
          </label>
          <label>Amount
            <input type="number" min={0} step="0.01" className={input} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
          </label>
          <label>Tax
            <input type="number" min={0} step="0.01" className={input} value={f.taxAmount} onChange={(e) => setF({ ...f, taxAmount: e.target.value })} />
          </label>
          <label>Vendor
            <input className={input} value={f.vendorName} onChange={(e) => setF({ ...f, vendorName: e.target.value })} placeholder="Leave blank for internal" />
          </label>
          <label>Invoice no.
            <input className={input} value={f.invoiceNumber} onChange={(e) => setF({ ...f, invoiceNumber: e.target.value })} />
          </label>
          <label className="col-span-2">Program
            <select className={input} value={f.programId} onChange={(e) => setF({ ...f, programId: e.target.value })}>
              <option value="">Not for one program</option>
              {(refs.data?.programs ?? []).map((p) => <option key={p.id} value={p.id}>{p.title || p.code}</option>)}
            </select>
          </label>
          <label className="col-span-2">Charge to budget
            <select className={input} value={f.budgetId} onChange={(e) => setF({ ...f, budgetId: e.target.value })}>
              <option value="">No budget</option>
              {(refs.data?.budgets ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.budgetCode} · {b.departmentName || b.budgetType} · {b.fiscalYear} (left {money(num(b.remainingAmount))})
                </option>
              ))}
            </select>
          </label>
          {error && <p className="col-span-2 rounded bg-red-50 p-2 text-red-700">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t p-3">
          <Button variant="outline" type="button" onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={!valid || saving} onClick={save}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Record cost
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function CostsPage() {
  const [range, setRange] = useState<CostRangeKind>('ytd');
  const [dialog, setDialog] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const a = useLoader(() => HrTrainingService.costAnalytics(range), [range]);
  const costs = useLoader(
    () => (a.data ? HrTrainingService.costs({ from: a.data.range.from, to: a.data.range.to }) : Promise.resolve([])),
    [a.data?.range.from, a.data?.range.to],
  );
  const d = a.data;
  const reload = () => {
    a.retry();
    costs.retry();
  };

  const remove = async (id: string) => {
    setBusy(id);
    setActionError(null);
    try {
      await HrTrainingService.deleteCost(id);
      reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to delete');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="p-3 space-y-2">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-gray-900">
            Training Cost Analysis
          </h1>
          <p className="mt-1 text-gray-500">Recorded training costs against who was trained and for how long</p>
        </div>
        <div className="flex gap-3">
          <select className="h-8 rounded border border-gray-300 px-2 text-sm" value={range} onChange={(e) => setRange(e.target.value as CostRangeKind)}>
            {RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
          <Button
            variant="outline"
            type="button"
            disabled={!costs.data?.length}
            onClick={() => exportToCsv('training-costs', (costs.data ?? []).map((c) => ({
              code: c.costCode, date: String(c.costDate).slice(0, 10), type: c.costType, description: c.description,
              program: c.programName ?? '', vendor: c.vendorName ?? '', amount: num(c.amount), tax: num(c.taxAmount), total: num(c.totalAmount),
            })))}
          >
            <Download /> Export
          </Button>
          <Button type="button" onClick={() => setDialog(true)}>
            <Plus /> Record cost
          </Button>
        </div>
      </div>

      <LiveTabShell
        title={d ? `${d.label}: ${d.range.from} to ${d.range.to}` : 'Training costs'}
        description="Cost per employee counts approved and later enrolments; hours are the enrolled programs' durations."
        href="/hr/training/budget/tracking"
        hrefLabel="Budget tracking"
        loading={a.loading}
        error={a.error}
        empty={!!d && d.entries === 0 && d.participants === 0}
        emptyText="No training costs or enrolments in this period. Record a cost to start."
        onRetry={a.retry}
      >
        {d && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <StatCard label="Total spend" value={<>{money(d.totalSpend)} <Delta value={d.spendChange} /></>} />
              <StatCard label={`Cost per employee (${d.participants} trained)`} value={<>{fmt(d.costPerEmployee)} <Delta value={d.costPerEmployeeChange} /></>} />
              <StatCard label={`Cost per training hour (${d.trainingHours} h)`} value={<>{fmt(d.costPerHour)} <Delta value={d.costPerHourChange} /></>} />
              <StatCard label="Spend not charged to a budget" value={money(d.unbudgetedSpend)} tone={d.unbudgetedSpend > 0 ? 'text-amber-600' : 'text-gray-900'} />
            </div>

            <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
              <div className="rounded-lg border border-gray-200 bg-white p-3">
                <h3 className="mb-2 font-semibold text-gray-900">Spend and cost per employee by month</h3>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={d.trend}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                      <XAxis dataKey="month" tick={{ fill: 'var(--chart-5)' }} />
                      <YAxis tick={{ fill: 'var(--chart-5)' }} tickFormatter={(v) => money(v)} />
                      <Tooltip formatter={(v: number, k: string) => [money(v), k === 'spend' ? 'Spend' : 'Per employee']} />
                      <Area type="monotone" dataKey="spend" stroke="var(--chart-3)" fill="var(--chart-3)" fillOpacity={0.1} strokeWidth={2} />
                      <Area type="monotone" dataKey="costPerEmployee" stroke="var(--chart-7)" fill="var(--chart-7)" fillOpacity={0.05} strokeWidth={2} connectNulls />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="flex flex-col items-center gap-3 rounded-lg border border-gray-200 bg-white p-3 sm:flex-row">
                <div className="h-64 w-full sm:w-1/2">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={d.byVendor} innerRadius={60} outerRadius={80} paddingAngle={4} dataKey="value" nameKey="name">
                        {(d.byVendor ?? []).map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={(v: number) => money(v)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="w-full space-y-2 sm:w-1/2">
                  <h3 className="font-semibold text-gray-900">Spend by vendor</h3>
                  {(d.byVendor ?? []).length === 0 && <p className="text-sm text-gray-500">No costs recorded.</p>}
                  {(d.byVendor ?? []).map((v, i) => (
                    <div key={v.name} className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 text-gray-600">
                        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                        {v.name}
                      </span>
                      <span className="font-medium">{money(v.value)}</span>
                    </div>
                  ))}
                  {d.topVendorShare !== null && d.topVendorShare >= 50 && (
                    <p className="rounded bg-amber-50 p-2 text-xs text-amber-800">One vendor takes {d.topVendorShare}% of spend.</p>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 lg:grid-cols-3">
              <div className="rounded-lg border border-gray-200 bg-white p-3">
                <h3 className="mb-2 font-semibold text-gray-900">Spend by cost type</h3>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={d.byType} layout="vertical">
                      <XAxis type="number" tickFormatter={(v) => money(v)} />
                      <YAxis type="category" dataKey="name" width={90} />
                      <Tooltip formatter={(v: number) => money(v)} />
                      <Bar dataKey="value" fill="var(--chart-3)" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="rounded-lg border border-gray-200 bg-white p-3 lg:col-span-2">
                <h3 className="mb-2 font-semibold text-gray-900">Programs by spend</h3>
                <DataGrid>
                  <thead className="text-gray-500">
                    <tr><th>Program</th><th className="text-right">Spend</th><th className="text-right">Trained</th><th className="text-right">Per participant</th></tr>
                  </thead>
                  <tbody>
                    {(d.byProgram ?? []).length === 0 && <tr><td colSpan={4} className="text-gray-500">No costs linked to a program.</td></tr>}
                    {(d.byProgram ?? []).map((p) => (
                      <tr key={p.program} className="border-t">
                        <td>{p.program}</td>
                        <td className="text-right">{money(p.spend)}</td>
                        <td className="text-right">{p.participants}</td>
                        <td className="text-right">{fmt(p.costPerParticipant)}</td>
                      </tr>
                    ))}
                  </tbody>
                </DataGrid>
              </div>
            </div>

            {(d.budgetWatch ?? []).length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                <h3 className="mb-2 flex items-center gap-2 font-semibold text-amber-900"><AlertTriangle className="h-4 w-4" /> Budgets at 80% or more</h3>
                <ul className="space-y-1 text-sm text-amber-900">
                  {(d.budgetWatch ?? []).map((b) => (
                    <li key={b.id}>{b.name}: {money(b.utilized)} of {money(b.allocated)} used ({b.utilization}%)</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-lg border border-gray-200 bg-white">
              <h3 className="border-b p-3 font-semibold text-gray-900">Costs recorded in this period</h3>
              {actionError && <p className="m-3 rounded bg-red-50 p-2 text-sm text-red-700">{actionError}</p>}
              <DataGrid>
                <thead className="text-gray-500">
                  <tr><th>Code</th><th>Date</th><th>Description</th><th>Type</th><th>Vendor</th><th className="text-right">Total</th><th /></tr>
                </thead>
                <tbody>
                  {(costs.data ?? []).map((c) => (
                    <tr key={c.id} className="border-t">
                      <td className="font-mono">{c.costCode}</td>
                      <td>{String(c.costDate).slice(0, 10)}</td>
                      <td>{c.description}{c.programName ? <span className="text-gray-500"> · {c.programName}</span> : null}</td>
                      <td>{c.costType}</td>
                      <td>{c.vendorName || '—'}</td>
                      <td className="text-right">{money(num(c.totalAmount))}</td>
                      <td className="text-right">
                        {c.paymentStatus !== 'paid' && (
                          <button type="button" disabled={busy === c.id} onClick={() => remove(c.id)} className="text-red-600 hover:text-red-800 disabled:opacity-50" aria-label="Delete cost">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!costs.loading && !costs.data?.length && <tr><td colSpan={7} className="text-gray-500">No costs recorded in this period.</td></tr>}
                </tbody>
              </DataGrid>
            </div>
          </div>
        )}
      </LiveTabShell>

      {dialog && <RecordCostDialog onClose={() => setDialog(false)} onSaved={() => { setDialog(false); reload(); }} />}
    </div>
  );
}
