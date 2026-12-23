'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle, Download, Eye, Plus, Printer, RefreshCw, Search, XCircle } from 'lucide-react';
import apiClient from '@/lib/api-client';
import { Shell } from '@/components/sales/DialogShell';
import { exportToCsv } from '@/lib/export';
import { FinanceService } from '@/services/finance.service';
import { isoDay, money } from '@/services/finance-banking.service';

type Method = 'sale' | 'scrap' | 'donation' | 'write_off' | 'trade_in';
type Status = 'pending' | 'approved' | 'completed' | 'cancelled';

interface Disposal {
  id: string;
  disposalNumber: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  disposalMethod: Method;
  disposalDate: string;
  saleProceeds: number | string;
  disposalCost: number | string;
  buyer?: string | null;
  reason: string;
  originalCost?: number | string | null;
  accumulatedDepreciation?: number | string | null;
  bookValue?: number | string | null;
  gainLoss?: number | string | null;
  status: Status;
  requestedBy?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  completedBy?: string | null;
  completedAt?: string | null;
  notes?: string | null;
}

interface AssetOption {
  id: string;
  assetCode: string;
  assetName: string;
  purchaseValue: number;
  accumulatedDepreciation: number;
  netBookValue: number;
  status: string;
}

const METHODS: Record<Method, string> = { sale: 'Sale', scrap: 'Scrap', donation: 'Donation', write_off: 'Write-off', trade_in: 'Trade-in' };
const STATUS_CLASS: Record<Status, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  approved: 'bg-blue-100 text-blue-700',
  completed: 'bg-green-100 text-green-700',
  cancelled: 'bg-gray-100 text-gray-600',
};
const INPUT = 'w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm';
const errOf = (e: any, fallback: string) => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join('; ') : m || e?.message || fallback;
};

/**
 * Fixed-asset disposals: request (sale, scrap, donation, write-off, trade-in),
 * approval by another user, completion at book value with the gain or loss.
 */
export default function AssetDisposalPage() {
  const [rows, setRows] = useState<Disposal[]>([]);
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [view, setView] = useState<Disposal | null>(null);
  const [form, setForm] = useState<null | { assetId: string; disposalMethod: Method; disposalDate: string; saleProceeds: string; disposalCost: string; buyer: string; reason: string }>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [{ data }, fa] = await Promise.all([
        apiClient.get<Disposal[]>('/finance/asset-disposals'),
        FinanceService.getFixedAssets() as Promise<any[]>,
      ]);
      setRows(Array.isArray(data) ? data : []);
      setAssets((fa ?? []).filter((a: any) => a.status === 'Active' || a.status === 'Under Maintenance'));
    } catch (e) {
      setError(errOf(e, 'Could not load disposals'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (d) =>
        (statusFilter === 'all' || d.status === statusFilter) &&
        (methodFilter === 'all' || d.disposalMethod === methodFilter) &&
        (!q || [d.disposalNumber, d.assetCode, d.assetName, d.buyer ?? ''].some((v) => v.toLowerCase().includes(q))),
    );
  }, [rows, search, statusFilter, methodFilter]);

  const done = rows.filter((d) => d.status === 'completed');
  const totals = {
    cost: done.reduce((s, d) => s + Number(d.originalCost || 0), 0),
    proceeds: done.reduce((s, d) => s + Number(d.saleProceeds || 0), 0),
    gainLoss: done.reduce((s, d) => s + Number(d.gainLoss || 0), 0),
    pending: rows.filter((d) => d.status === 'pending').length,
  };

  const act = async (d: Disposal, action: 'approve' | 'complete' | 'cancel') => {
    if (action === 'complete' && !window.confirm(`Complete ${d.disposalNumber}? ${d.assetCode} leaves service at its book value.`)) return;
    if (action === 'cancel' && !window.confirm(`Cancel ${d.disposalNumber}?`)) return;
    setError(null);
    try {
      await apiClient.post(`/finance/asset-disposals/${d.id}/${action}`, action === 'cancel' ? {} : undefined);
      setView(null);
      await load();
    } catch (e) {
      setError(errOf(e, `Could not ${action} the disposal`));
    }
  };

  const submit = async () => {
    if (!form) return;
    if (!form.assetId || !form.reason.trim()) {
      setFormError('Choose the asset and give a reason');
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      await apiClient.post('/finance/asset-disposals', {
        assetId: form.assetId,
        disposalMethod: form.disposalMethod,
        disposalDate: form.disposalDate,
        saleProceeds: Number(form.saleProceeds) || 0,
        disposalCost: Number(form.disposalCost) || 0,
        buyer: form.buyer || undefined,
        reason: form.reason,
      });
      setForm(null);
      await load();
    } catch (e) {
      setFormError(errOf(e, 'Could not request the disposal'));
    } finally {
      setBusy(false);
    }
  };

  const picked = form ? assets.find((a) => a.id === form.assetId) : undefined;
  const estGainLoss = picked && form ? (Number(form.saleProceeds) || 0) - (Number(form.disposalCost) || 0) - Number(picked.netBookValue || 0) : null;

  return (
    <div className="p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Asset Disposal</h1>
          <p className="text-sm text-gray-600">Sale, scrap, donation or write-off of fixed assets, approved by a second person</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load}><RefreshCw />Refresh</Button>
          <Button
            variant="outline"
            onClick={() =>
              exportToCsv('asset-disposals.csv', filtered.map((d) => ({
                number: d.disposalNumber, asset: `${d.assetCode} ${d.assetName}`, method: METHODS[d.disposalMethod], date: isoDay(d.disposalDate),
                proceeds: Number(d.saleProceeds), disposalCost: Number(d.disposalCost), bookValue: d.bookValue ?? '', gainLoss: d.gainLoss ?? '',
                buyer: d.buyer ?? '', status: d.status, requestedBy: d.requestedBy ?? '', approvedBy: d.approvedBy ?? '',
              })))
            }
          >
            <Download />Export
          </Button>
          <Button
            onClick={() => { setFormError(null); setForm({ assetId: '', disposalMethod: 'sale', disposalDate: new Date().toISOString().slice(0, 10), saleProceeds: '', disposalCost: '', buyer: '', reason: '' }); }}
          >
            <Plus />Initiate Disposal
          </Button>
        </div>
      </div>

      {error && <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700"><AlertCircle className="h-4 w-4" />{error}</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {[
          ['Cost of disposed assets', money(totals.cost)],
          ['Proceeds', money(totals.proceeds)],
          ['Net gain / loss', money(totals.gainLoss)],
          ['Awaiting approval', String(totals.pending)],
        ].map(([k, v]) => (
          <div key={k} className="bg-white border rounded-lg p-3"><div className="text-xs text-gray-500">{k}</div><div className="text-base font-semibold">{v}</div></div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search number, asset, buyer" className="h-8 w-full pl-9 rounded border border-gray-300 px-2 text-sm" />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
          <option value="all">All statuses</option>
          {Object.keys(STATUS_CLASS).map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
          <option value="all">All methods</option>
          {Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      <div className="bg-white border rounded-lg overflow-x-auto">
        <DataGrid search={false}>
          <thead className="text-gray-600">
            <tr><th>Disposal</th><th>Asset</th><th>Method</th><th className="text-right">Proceeds</th><th className="text-right">Gain / loss</th><th>Status</th><th className="text-right">Actions</th></tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="text-center text-gray-500">Loading…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={7} className="text-center text-gray-500">No disposals</td></tr>}
            {filtered.map((d) => (
              <tr key={d.id} className="border-t">
                <td><div className="font-medium">{d.disposalNumber}</div><div className="text-xs text-gray-500">{isoDay(d.disposalDate)}</div></td>
                <td>{d.assetName}<div className="text-xs text-gray-500">{d.assetCode}</div></td>
                <td>{METHODS[d.disposalMethod]}{d.buyer && <div className="text-xs text-gray-500">{d.buyer}</div>}</td>
                <td className="text-right">{money(d.saleProceeds)}</td>
                <td className={`px-3 py-2 text-right ${Number(d.gainLoss) < 0 ? 'text-red-700' : 'text-green-700'}`}>{d.gainLoss == null ? '—' : money(d.gainLoss)}</td>
                <td><span className={`px-1.5 py-0.5 rounded text-xs ${STATUS_CLASS[d.status]}`}>{d.status}</span></td>
                <td>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" onClick={() => setView(d)} title="View details" className="h-7 w-7"><Eye /></Button>
                    {d.status === 'pending' && <Button variant="ghost" size="icon" onClick={() => act(d, 'approve')} title="Approve" className="h-7 w-7"><CheckCircle /></Button>}
                    {d.status === 'approved' && <Button size="sm" onClick={() => act(d, 'complete')}>Complete</Button>}
                    {(d.status === 'pending' || d.status === 'approved') && <Button variant="ghost" size="icon" onClick={() => act(d, 'cancel')} title="Cancel" className="text-red-700 h-7 w-7"><XCircle /></Button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </DataGrid>
      </div>

      {view && (
        <Shell title={`${view.disposalNumber}: ${view.assetName}`} subtitle={`${METHODS[view.disposalMethod]} on ${isoDay(view.disposalDate)}`} onClose={() => setView(null)} onSubmit={() => window.print()} submitLabel="Print" busy={false} error={null}>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            {[
              ['Asset', `${view.assetCode} ${view.assetName}`],
              ['Status', view.status],
              ['Proceeds', money(view.saleProceeds)],
              ['Disposal cost', money(view.disposalCost)],
              ['Original cost', view.originalCost == null ? 'at completion' : money(view.originalCost)],
              ['Accumulated depreciation', view.accumulatedDepreciation == null ? 'at completion' : money(view.accumulatedDepreciation)],
              ['Book value', view.bookValue == null ? 'at completion' : money(view.bookValue)],
              ['Gain / loss', view.gainLoss == null ? 'at completion' : money(view.gainLoss)],
              ['Buyer', view.buyer || '—'],
              ['Requested by', view.requestedBy || '—'],
              ['Approved by', view.approvedBy ? `${view.approvedBy} ${isoDay(view.approvedAt)}` : '—'],
              ['Completed by', view.completedBy ? `${view.completedBy} ${isoDay(view.completedAt)}` : '—'],
            ].map(([k, v]) => (
              <React.Fragment key={k}><dt className="text-gray-500">{k}</dt><dd>{v}</dd></React.Fragment>
            ))}
          </dl>
          <p className="text-sm text-gray-700">{view.reason}</p>
          <p className="flex items-center gap-1 text-xs text-gray-500"><Printer className="h-3 w-3" />Print opens the browser print dialog.</p>
        </Shell>
      )}

      {form && (
        <Shell title="Initiate disposal" onClose={() => setForm(null)} onSubmit={submit} submitLabel="Submit for approval" busy={busy} error={formError} wide>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="col-span-2">Asset *
              <select value={form.assetId} onChange={(e) => setForm({ ...form, assetId: e.target.value })} className={INPUT}>
                <option value="">Choose…</option>
                {assets.map((a) => <option key={a.id} value={a.id}>{a.assetCode} {a.assetName} (book value {money(a.netBookValue)})</option>)}
              </select>
            </label>
            <label>Method<select value={form.disposalMethod} onChange={(e) => setForm({ ...form, disposalMethod: e.target.value as Method })} className={INPUT}>{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label>Disposal date<input type="date" value={form.disposalDate} onChange={(e) => setForm({ ...form, disposalDate: e.target.value })} className={INPUT} /></label>
            {form.disposalMethod !== 'donation' && form.disposalMethod !== 'write_off' && (
              <label>Proceeds<input type="number" min="0" step="0.01" value={form.saleProceeds} onChange={(e) => setForm({ ...form, saleProceeds: e.target.value })} className={INPUT} /></label>
            )}
            <label>Disposal cost<input type="number" min="0" step="0.01" value={form.disposalCost} onChange={(e) => setForm({ ...form, disposalCost: e.target.value })} className={INPUT} /></label>
            {(form.disposalMethod === 'sale' || form.disposalMethod === 'trade_in') && (
              <label className="col-span-2">Buyer<input value={form.buyer} onChange={(e) => setForm({ ...form, buyer: e.target.value })} className={INPUT} /></label>
            )}
            <label className="col-span-2">Reason *<textarea value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className={INPUT} rows={2} /></label>
            {estGainLoss !== null && (
              <p className="col-span-2 text-xs text-gray-600">Estimated {estGainLoss >= 0 ? 'gain' : 'loss'} at today&apos;s book value: {money(estGainLoss)}. The final figure uses the book value when the disposal is completed.</p>
            )}
          </div>
        </Shell>
      )}
    </div>
  );
}
