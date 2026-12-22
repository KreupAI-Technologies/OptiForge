'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Download, Edit, Plus, Printer, RefreshCw, Search } from 'lucide-react';
import apiClient from '@/lib/api-client';
import { Shell } from '@/components/sales/DialogShell';
import { exportToCsv } from '@/lib/export';
import { money } from '@/services/finance-banking.service';

interface Performance {
  id: string;
  code: string;
  name: string;
  managerName: string | null;
  department: string | null;
  location: string | null;
  isActive: boolean;
  costCenters: string[];
  revenue: number;
  directCosts: number;
  grossProfit: number;
  grossMargin: number;
  operatingCosts: number;
  netProfit: number;
  netMargin: number;
  postings: number;
}

interface CenterForm {
  costCenterCode: string;
  costCenterName: string;
  description: string;
  department: string;
  location: string;
  managerName: string;
  isActive: boolean;
}

const INPUT = 'w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm';
const err = (e: any, fallback: string) => {
  const m = e?.response?.data?.message;
  return new Error(Array.isArray(m) ? m.join('; ') : m || e?.message || fallback);
};
const firstOfYear = `${new Date().getFullYear()}-01-01`;
const today = new Date().toISOString().slice(0, 10);

/**
 * Profit centers (cost centers flagged as profit centers) and their results
 * from the posted ledger: income and expense lines tagged with the profit
 * center or one of its child cost centers.
 */
export default function ProfitCentersPage() {
  const [rows, setRows] = useState<Performance[]>([]);
  const [from, setFrom] = useState(firstOfYear);
  const [to, setTo] = useState(today);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<Performance | null>(null);
  const [editing, setEditing] = useState<{ id: string | null; form: CenterForm } | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await apiClient.get<Performance[]>('/finance/profit-centers/performance', { params: { from, to } });
      setRows(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(err(e, 'Could not load profit centers').message);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (statusFilter === 'all' || (statusFilter === 'active') === r.isActive) &&
        (!q || [r.code, r.name, r.managerName ?? ''].some((v) => v.toLowerCase().includes(q))),
    );
  }, [rows, search, statusFilter]);

  const totals = useMemo(() => {
    const revenue = filtered.reduce((s, r) => s + (Number(r.revenue) || 0), 0);
    const gross = filtered.reduce((s, r) => s + (Number(r.grossProfit) || 0), 0);
    const net = filtered.reduce((s, r) => s + (Number(r.netProfit) || 0), 0);
    return { revenue, gross, net, margin: revenue ? (net / revenue) * 100 : 0 };
  }, [filtered]);

  const openEdit = async (r: Performance | null) => {
    setFormError(null);
    if (!r) {
      setEditing({ id: null, form: { costCenterCode: '', costCenterName: '', description: '', department: '', location: '', managerName: '', isActive: true } });
      return;
    }
    try {
      const { data } = await apiClient.get<any>(`/finance/cost-centers/${r.id}`);
      setEditing({
        id: r.id,
        form: {
          costCenterCode: data.costCenterCode ?? r.code,
          costCenterName: data.costCenterName ?? r.name,
          description: data.description ?? '',
          department: data.department ?? '',
          location: data.location ?? '',
          managerName: data.managerName ?? '',
          isActive: data.isActive !== false,
        },
      });
    } catch (e) {
      setError(err(e, 'Could not load the profit center').message);
    }
  };

  const save = async () => {
    if (!editing) return;
    const f = editing.form;
    if (!f.costCenterCode.trim() || !f.costCenterName.trim()) {
      setFormError('Code and name are required');
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      const payload = {
        costCenterCode: (f.costCenterCode ?? '').trim(),
        costCenterName: (f.costCenterName ?? '').trim(),
        description: (f.description ?? '').trim() || undefined,
        department: (f.department ?? '').trim() || undefined,
        location: (f.location ?? '').trim() || undefined,
        managerName: (f.managerName ?? '').trim() || undefined,
        isActive: f.isActive,
        isProfitCenter: true,
      };
      if (editing.id) await apiClient.put(`/finance/cost-centers/${editing.id}`, payload);
      else await apiClient.post('/finance/cost-centers', payload);
      setEditing(null);
      await load();
    } catch (e) {
      setFormError(err(e, 'Could not save the profit center').message);
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () =>
    exportToCsv(
      `profit-centers-${from}-to-${to}.csv`,
      filtered.map((r) => ({
        code: r.code,
        name: r.name,
        manager: r.managerName ?? '',
        costCenters: (r.costCenters ?? []).join(' '),
        revenue: r.revenue,
        directCosts: r.directCosts,
        grossProfit: r.grossProfit,
        grossMarginPercent: r.grossMargin,
        operatingCosts: r.operatingCosts,
        netProfit: r.netProfit,
        netMarginPercent: r.netMargin,
        active: r.isActive ? 'yes' : 'no',
      })),
    );

  const set = (patch: Partial<CenterForm>) => setEditing((e) => (e ? { ...e, form: { ...e.form, ...patch } } : e));

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Profit Centers</h1>
          <p className="text-sm text-gray-600">Results from posted income and expense tagged with each profit center or its cost centers</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="flex items-center gap-2 px-3 py-2 border rounded-lg text-sm hover:bg-gray-50"><RefreshCw className="h-4 w-4" />Refresh</button>
          <button onClick={exportCsv} className="flex items-center gap-2 px-3 py-2 border rounded-lg text-sm hover:bg-gray-50"><Download className="h-4 w-4" />Export</button>
          <button onClick={() => openEdit(null)} className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700"><Plus className="h-4 w-4" />Add Profit Center</button>
        </div>
      </div>

      {error && <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700"><AlertCircle className="h-4 w-4" />{error}</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ['Revenue', money(totals.revenue)],
          ['Gross profit', money(totals.gross)],
          ['Net profit', money(totals.net)],
          ['Net margin', `${Number(totals.margin ?? 0).toFixed(1)}%`],
        ].map(([k, v]) => (
          <div key={k} className="bg-white border rounded-lg p-3"><div className="text-xs text-gray-500">{k}</div><div className="text-lg font-semibold">{v}</div></div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 items-center text-sm">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search code, name, manager" className="w-full pl-9 pr-3 py-2 border rounded-lg" />
        </div>
        <label className="flex items-center gap-1">From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="px-2 py-1.5 border rounded-lg" /></label>
        <label className="flex items-center gap-1">To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="px-2 py-1.5 border rounded-lg" /></label>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 border rounded-lg">
          <option value="all">All</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      <div className="bg-white border rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600 text-left">
            <tr>
              <th className="px-3 py-2">Profit center</th>
              <th className="px-3 py-2 text-right">Revenue</th>
              <th className="px-3 py-2 text-right">Direct costs</th>
              <th className="px-3 py-2 text-right">Gross profit</th>
              <th className="px-3 py-2 text-right">Operating costs</th>
              <th className="px-3 py-2 text-right">Net profit</th>
              <th className="px-3 py-2 text-right">Net margin</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={8} className="px-3 py-6 text-center text-gray-500">Loading…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-gray-500">No profit centers. Mark a cost center as a profit center, or add one.</td></tr>}
            {filtered.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="px-3 py-2"><div className="font-medium">{r.name}{!r.isActive && <span className="ml-2 text-xs text-gray-500">(inactive)</span>}</div><div className="text-xs text-gray-500">{[r.code, r.managerName].filter(Boolean).join(' · ')}</div></td>
                <td className="px-3 py-2 text-right">{money(r.revenue)}</td>
                <td className="px-3 py-2 text-right">{money(r.directCosts)}</td>
                <td className="px-3 py-2 text-right">{money(r.grossProfit)}<div className="text-xs text-gray-500">{Number(r.grossMargin ?? 0).toFixed(1)}%</div></td>
                <td className="px-3 py-2 text-right">{money(r.operatingCosts)}</td>
                <td className={`px-3 py-2 text-right font-medium ${r.netProfit < 0 ? 'text-red-700' : 'text-green-700'}`}>{money(r.netProfit)}</td>
                <td className="px-3 py-2 text-right">{Number(r.netMargin ?? 0).toFixed(1)}%</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  <button onClick={() => setDetail(r)} className="text-blue-700 hover:underline mr-3">Report</button>
                  <button onClick={() => openEdit(r)} title="Edit" className="p-1 rounded hover:bg-gray-100"><Edit className="h-4 w-4" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {detail && (
        <Shell title={`${detail.name} (${detail.code})`} subtitle={`Performance ${from} to ${to}`} onClose={() => setDetail(null)} onSubmit={() => window.print()} submitLabel="Print" busy={false} error={null}>
          <div className="text-sm space-y-1">
            {[
              ['Revenue', detail.revenue],
              ['Less: direct costs (cost of goods sold)', -detail.directCosts],
              ['Gross profit', detail.grossProfit],
              ['Less: operating costs', -detail.operatingCosts],
              ['Net profit', detail.netProfit],
            ].map(([k, v], i) => (
              <div key={String(k)} className={`flex justify-between ${i % 2 === 0 && i > 0 ? 'font-semibold border-t pt-1' : ''}`}><span>{k}</span><span>{money(Number(v))}</span></div>
            ))}
            <div className="flex justify-between text-gray-600"><span>Gross margin / net margin</span><span>{Number(detail.grossMargin ?? 0).toFixed(1)}% / {Number(detail.netMargin ?? 0).toFixed(1)}%</span></div>
            <div className="flex justify-between text-gray-600"><span>Ledger lines</span><span>{detail.postings}</span></div>
            <p className="text-gray-600 pt-2">Cost centers rolled up: {(detail.costCenters ?? []).length ? (detail.costCenters ?? []).join(', ') : 'none'}</p>
            {(detail.department || detail.location) && <p className="text-gray-600">{[detail.department, detail.location].filter(Boolean).join(' · ')}</p>}
            <p className="flex items-center gap-1 text-xs text-gray-500 pt-2"><Printer className="h-3 w-3" />Print opens the browser print dialog for this report.</p>
          </div>
        </Shell>
      )}

      {editing && (
        <Shell title={editing.id ? 'Edit profit center' : 'Add profit center'} onClose={() => setEditing(null)} onSubmit={save} submitLabel={editing.id ? 'Save' : 'Create'} busy={busy} error={formError}>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label>Code *<input value={editing.form.costCenterCode} onChange={(e) => set({ costCenterCode: e.target.value })} className={INPUT} maxLength={50} /></label>
            <label>Name *<input value={editing.form.costCenterName} onChange={(e) => set({ costCenterName: e.target.value })} className={INPUT} /></label>
            <label>Manager<input value={editing.form.managerName} onChange={(e) => set({ managerName: e.target.value })} className={INPUT} /></label>
            <label>Department<input value={editing.form.department} onChange={(e) => set({ department: e.target.value })} className={INPUT} /></label>
            <label>Location<input value={editing.form.location} onChange={(e) => set({ location: e.target.value })} className={INPUT} /></label>
            <label className="flex items-center gap-2 mt-6"><input type="checkbox" checked={editing.form.isActive} onChange={(e) => set({ isActive: e.target.checked })} />Active</label>
            <label className="col-span-2">Description<textarea value={editing.form.description} onChange={(e) => set({ description: e.target.value })} className={INPUT} rows={2} /></label>
            <p className="col-span-2 text-xs text-gray-500">Tag journal lines with this code (or a child cost center&apos;s) to report them here.</p>
          </div>
        </Shell>
      )}
    </div>
  );
}
