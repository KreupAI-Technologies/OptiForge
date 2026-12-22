'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Download, Edit, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import { exportToCsv } from '@/lib/export';
import { FinanceService } from '@/services/finance.service';
import { isoDay, money } from '@/services/finance-banking.service';

interface Investment {
  id: string;
  name: string;
  investmentType?: string | null;
  institution?: string | null;
  principalAmount: number | string;
  currentValue: number | string;
  interestRate: number | string;
  startDate?: string | null;
  maturityDate?: string | null;
  status: string;
  notes?: string | null;
}

type Form = {
  name: string;
  investmentType: string;
  institution: string;
  principalAmount: string;
  currentValue: string;
  interestRate: string;
  startDate: string;
  maturityDate: string;
  status: string;
  notes: string;
};

const TYPES = ['Fixed Deposit', 'Recurring Deposit', 'Mutual Fund', 'Government Bond', 'Corporate Bond', 'Treasury Bill', 'Equity', 'Other'];
const STATUSES = ['active', 'matured', 'redeemed', 'closed'];
const INPUT = 'w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm';
const empty: Form = {
  name: '',
  investmentType: 'Fixed Deposit',
  institution: '',
  principalAmount: '',
  currentValue: '',
  interestRate: '',
  startDate: new Date().toISOString().slice(0, 10),
  maturityDate: '',
  status: 'active',
  notes: '',
};

/**
 * Treasury investment register (fixed deposits, bonds, funds) over
 * /finance/investments: what the company holds, where, and when it matures.
 */
export default function InvestmentsPage() {
  const [rows, setRows] = useState<Investment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('active');
  const [editing, setEditing] = useState<{ id: string | null; form: Form } | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await FinanceService.getInvestments());
    } catch (e: any) {
      setError(e.message);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const shown = rows.filter((r) => statusFilter === 'all' || r.status === statusFilter);
  const today = new Date().toISOString().slice(0, 10);
  const in90 = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);
  const totals = useMemo(() => {
    const active = rows.filter((r) => r.status === 'active');
    const principal = active.reduce((s, r) => s + Number(r.principalAmount || 0), 0);
    const value = active.reduce((s, r) => s + Number(r.currentValue || 0), 0);
    return {
      principal,
      value,
      gain: value - principal,
      maturing: active.filter((r) => r.maturityDate && isoDay(r.maturityDate) <= in90).length,
    };
  }, [rows, in90]);

  const set = (patch: Partial<Form>) => setEditing((e) => (e ? { ...e, form: { ...e.form, ...patch } } : e));

  const save = async () => {
    if (!editing) return;
    const f = editing.form;
    if (!f.name.trim() || f.principalAmount === '') {
      setFormError('Name and principal are required');
      return;
    }
    if (f.maturityDate && f.startDate && f.maturityDate < f.startDate) {
      setFormError('Maturity is before the start date');
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      const payload = {
        name: (f.name ?? '').trim(),
        investmentType: f.investmentType,
        institution: (f.institution ?? '').trim() || null,
        principalAmount: Number(f.principalAmount),
        currentValue: f.currentValue === '' ? Number(f.principalAmount) : Number(f.currentValue),
        interestRate: Number(f.interestRate) || 0,
        startDate: f.startDate || null,
        maturityDate: f.maturityDate || null,
        status: f.status,
        notes: (f.notes ?? '').trim() || null,
      };
      if (editing.id) await FinanceService.updateInvestment(editing.id, payload);
      else await FinanceService.createInvestment(payload);
      setEditing(null);
      await load();
    } catch (e: any) {
      setFormError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (r: Investment) => {
    if (!window.confirm(`Delete ${r.name} from the register?`)) return;
    try {
      await FinanceService.deleteInvestment(r.id);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const edit = (r: Investment) => {
    setFormError(null);
    setEditing({
      id: r.id,
      form: {
        name: r.name,
        investmentType: r.investmentType ?? 'Other',
        institution: r.institution ?? '',
        principalAmount: String(Number(r.principalAmount)),
        currentValue: String(Number(r.currentValue)),
        interestRate: String(Number(r.interestRate)),
        startDate: isoDay(r.startDate),
        maturityDate: isoDay(r.maturityDate),
        status: r.status,
        notes: r.notes ?? '',
      },
    });
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Investments</h1>
          <p className="text-sm text-gray-600">Deposits, bonds and funds the company holds</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="flex items-center gap-2 px-3 py-2 border rounded-lg text-sm hover:bg-gray-50"><RefreshCw className="h-4 w-4" />Refresh</button>
          <button
            onClick={() =>
              exportToCsv(`investments-${today}.csv`, shown.map((r) => ({
                name: r.name,
                type: r.investmentType ?? '',
                institution: r.institution ?? '',
                principal: Number(r.principalAmount),
                currentValue: Number(r.currentValue),
                ratePercent: Number(r.interestRate),
                start: isoDay(r.startDate),
                maturity: isoDay(r.maturityDate),
                status: r.status,
              })))
            }
            className="flex items-center gap-2 px-3 py-2 border rounded-lg text-sm hover:bg-gray-50"
          >
            <Download className="h-4 w-4" />Export
          </button>
          <button onClick={() => { setFormError(null); setEditing({ id: null, form: empty }); }} className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700"><Plus className="h-4 w-4" />Add Investment</button>
        </div>
      </div>

      {error && <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700"><AlertCircle className="h-4 w-4" />{error}</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ['Principal (active)', money(totals.principal)],
          ['Current value (active)', money(totals.value)],
          ['Unrealised gain / loss', money(totals.gain)],
          ['Maturing in 90 days', String(totals.maturing)],
        ].map(([k, v]) => (
          <div key={k} className="bg-white border rounded-lg p-3"><div className="text-xs text-gray-500">{k}</div><div className="text-lg font-semibold">{v}</div></div>
        ))}
      </div>

      <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 border rounded-lg text-sm">
        <option value="all">All</option>
        {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>

      <div className="bg-white border rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600 text-left">
            <tr><th className="px-3 py-2">Investment</th><th className="px-3 py-2 text-right">Principal</th><th className="px-3 py-2 text-right">Current value</th><th className="px-3 py-2 text-right">Rate</th><th className="px-3 py-2">Maturity</th><th className="px-3 py-2">Status</th><th className="px-3 py-2"></th></tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="px-3 py-6 text-center text-gray-500">Loading…</td></tr>}
            {!loading && shown.length === 0 && <tr><td colSpan={7} className="px-3 py-6 text-center text-gray-500">No investments</td></tr>}
            {shown.map((r) => {
              const due = r.status === 'active' && r.maturityDate && isoDay(r.maturityDate) <= today;
              return (
                <tr key={r.id} className="border-t">
                  <td className="px-3 py-2"><div className="font-medium">{r.name}</div><div className="text-xs text-gray-500">{[r.investmentType, r.institution].filter(Boolean).join(' · ')}</div></td>
                  <td className="px-3 py-2 text-right">{money(r.principalAmount)}</td>
                  <td className="px-3 py-2 text-right">{money(r.currentValue)}</td>
                  <td className="px-3 py-2 text-right">{Number(r.interestRate).toFixed(2)}%</td>
                  <td className={`px-3 py-2 ${due ? 'text-red-700 font-medium' : ''}`}>{isoDay(r.maturityDate) || '—'}{due ? ' (due)' : ''}</td>
                  <td className="px-3 py-2 capitalize">{r.status}</td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => edit(r)} title="Edit" className="p-1.5 rounded hover:bg-gray-100"><Edit className="h-4 w-4" /></button>
                      <button onClick={() => remove(r)} title="Delete" className="p-1.5 rounded hover:bg-red-50 text-red-600"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing && (
        <Shell title={editing.id ? 'Edit investment' : 'Add investment'} onClose={() => setEditing(null)} onSubmit={save} submitLabel={editing.id ? 'Save' : 'Add'} busy={busy} error={formError} wide>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="col-span-2">Name *<input value={editing.form.name} onChange={(e) => set({ name: e.target.value })} className={INPUT} /></label>
            <label>Type<select value={editing.form.investmentType} onChange={(e) => set({ investmentType: e.target.value })} className={INPUT}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
            <label>Institution<input value={editing.form.institution} onChange={(e) => set({ institution: e.target.value })} className={INPUT} /></label>
            <label>Principal *<input type="number" step="0.01" min="0" value={editing.form.principalAmount} onChange={(e) => set({ principalAmount: e.target.value })} className={INPUT} /></label>
            <label>Current value<input type="number" step="0.01" min="0" value={editing.form.currentValue} onChange={(e) => set({ currentValue: e.target.value })} className={INPUT} /></label>
            <label>Interest rate %<input type="number" step="0.0001" min="0" value={editing.form.interestRate} onChange={(e) => set({ interestRate: e.target.value })} className={INPUT} /></label>
            <label>Status<select value={editing.form.status} onChange={(e) => set({ status: e.target.value })} className={INPUT}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
            <label>Start date<input type="date" value={editing.form.startDate} onChange={(e) => set({ startDate: e.target.value })} className={INPUT} /></label>
            <label>Maturity date<input type="date" value={editing.form.maturityDate} onChange={(e) => set({ maturityDate: e.target.value })} className={INPUT} /></label>
            <label className="col-span-2">Notes<textarea value={editing.form.notes} onChange={(e) => set({ notes: e.target.value })} className={INPUT} rows={2} /></label>
          </div>
        </Shell>
      )}
    </div>
  );
}
