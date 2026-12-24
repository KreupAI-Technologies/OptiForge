'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Box,
  CheckCircle,
  ClipboardList,
  Clock,
  Database,
  Loader2,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { ModalWrapper } from '@/components/ui/ModalWrapper';
import { useToast } from '@/hooks/use-toast';
import { AfterSalesPartsService, CatalogPart, PartsRecord } from '@/services/after-sales-parts.service';
import { apiErrorMessage } from '@/services/after-sales-knowledge.service';
import { companyCurrency } from '@/lib/currency';

/** A part at or below this many units counts as low stock. */
const LOW_STOCK = 5;
const ROWS = 8;

type StockFilter = 'All' | 'Out of Stock' | 'Low Stock';
type Priority = 'low' | 'medium' | 'high' | 'urgent';

/** A catalog part with a number for stock: a part not linked to an inventory item counts as none. */
type Part = Omit<CatalogPart, 'stockLevel'> & { stockLevel: number };

const inr = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: companyCurrency(), maximumFractionDigits: 0 }).format(n || 0);

export default function SparePartsIntegration() {
  const { toast } = useToast();
  const [parts, setParts] = useState<Part[]>([]);
  const [requisitions, setRequisitions] = useState<PartsRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<StockFilter>('All');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const [requestPart, setRequestPart] = useState<Part | null>(null);
  const [qty, setQty] = useState(1);
  const [priority, setPriority] = useState<Priority>('medium');
  const [justification, setJustification] = useState('');

  const [fitSku, setFitSku] = useState('');
  const [fitModel, setFitModel] = useState('');
  const [fitResult, setFitResult] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, r] = await Promise.all([AfterSalesPartsService.catalog(), AfterSalesPartsService.requisitions()]);
      setParts(p.map((x) => ({ ...x, stockLevel: Number(x.stockLevel ?? 0) })));
      setRequisitions(r);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not load spare parts'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const open = useMemo(() => requisitions.filter((r) => r.status === 'submitted' || r.status === 'approved' || r.status === 'draft'), [requisitions]);
  /** Units of each part asked for on open requisitions. */
  const demand = useMemo(() => {
    const m = new Map<string, number>();
    open.forEach((r) => (r.items ?? []).forEach((i: any) => m.set(i.partId, (m.get(i.partId) ?? 0) + (Number(i.requestedQuantity) || 0))));
    return m;
  }, [open]);

  const statusOf = (p: Part): 'Out of Stock' | 'Low Stock' | 'Healthy' => {
    if (p.stockLevel <= 0) return 'Out of Stock';
    if (p.stockLevel <= LOW_STOCK || p.stockLevel < (demand.get(p.id) ?? 0)) return 'Low Stock';
    return 'Healthy';
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parts
      .filter((p) => filter === 'All' || statusOf(p) === filter)
      .filter((p) => !q || [p.name, p.partNumber, p.category ?? ''].some((s) => s.toLowerCase().includes(q)))
      .sort((a, b) => a.stockLevel - b.stockLevel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts, filter, search, demand]);

  const metrics = useMemo(() => {
    const inStock = parts.filter((p) => p.stockLevel > 0).length;
    return {
      skus: parts.length,
      value: parts.reduce((s, p) => s + Number(p.price || 0) * p.stockLevel, 0),
      availability: parts.length ? Math.round((inStock / parts.length) * 1000) / 10 : null,
      open: open.length,
      urgent: open.filter((r) => r.priority === 'urgent' || r.priority === 'high').length,
      avgLead: parts.length ? Math.round((parts.reduce((s, p) => s + (p.leadTimeDays || 0), 0) / (parts.length || 1)) * 10) / 10 : null,
      outOfStock: parts.length - inStock,
      issued30: requisitions.filter(
        (r) => r.status === 'delivered' && r.updatedAt && Date.now() - new Date(r.updatedAt).getTime() < 30 * 86400000,
      ).length,
    };
  }, [parts, open, requisitions]);

  const openRequest = (p: Part) => {
    setRequestPart(p);
    setQty(Math.max(1, (demand.get(p.id) ?? 0) - p.stockLevel || 1));
    setPriority(p.stockLevel <= 0 ? 'high' : 'medium');
    setJustification(p.stockLevel <= 0 ? 'Out of stock' : '');
  };

  const raise = async () => {
    if (!requestPart) return;
    setBusy('raise');
    try {
      const r = await AfterSalesPartsService.raise({
        items: [{ partId: requestPart.id, quantity: qty }],
        priority,
        justification: justification.trim() || undefined,
      });
      setRequisitions((rs) => [r, ...rs]);
      toast({ title: 'Requisition raised', description: `${r.requisitionNumber ?? 'Requisition'} for ${qty} × ${requestPart.name}` });
      setRequestPart(null);
    } catch (err) {
      toast({ title: 'Could not raise the requisition', description: apiErrorMessage(err, 'Please try again'), variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const issue = async (r: PartsRecord) => {
    setBusy(r.id);
    try {
      await AfterSalesPartsService.issue(r.id);
      toast({ title: 'Parts issued', description: `${r.requisitionNumber ?? 'Requisition'} issued from stock` });
      await load();
    } catch (err) {
      toast({ title: 'Could not issue parts', description: apiErrorMessage(err, 'Please try again'), variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const checkFitment = () => {
    const sku = fitSku.trim().toLowerCase();
    const model = fitModel.trim().toLowerCase();
    if (!sku || !model) {
      setFitResult({ ok: false, text: 'Enter both a part number and a machine model.' });
      return;
    }
    const part = parts.find((p) => (p.partNumber ?? '').toLowerCase() === sku) ?? parts.find((p) => (p.partNumber ?? '').toLowerCase().includes(sku));
    if (!part) {
      setFitResult({ ok: false, text: `No part ${fitSku.trim()} in the catalogue.` });
      return;
    }
    const models = (part.compatibility ?? []).map((m) => m.trim()).filter(Boolean);
    if (models.length === 0) {
      setFitResult({ ok: false, text: `${part.partNumber} has no compatible models recorded in the catalogue.` });
      return;
    }
    const match = models.find((m) => m.toLowerCase().includes(model) || model.includes(m.toLowerCase()));
    setFitResult(
      match
        ? { ok: true, text: `${part.partNumber} (${part.name}) fits ${match}.` }
        : { ok: false, text: `${part.partNumber} is listed for: ${models.join(', ')}.` },
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-6 text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading spare parts…
      </div>
    );
  }
  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 flex items-center justify-between">
        <span>{error}</span>
        <button onClick={load} className="text-sm font-semibold underline">
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="bg-white rounded-lg border border-slate-200 p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 relative overflow-hidden">
        <div className="relative z-10">
          <h1 className="text-xl font-semibold text-gray-900">
            <div className="flex-shrink-0 text-gray-400">
              <Package className="h-4 w-4" />
            </div>
            Spare Parts Inventory
          </h1>
          <p className="text-slate-500 mt-2 text-base">Service parts catalogue stock and open requisitions</p>
        </div>
        <Button
          variant="outline"
          onClick={load}
          className="relative z-10"
        >
          <RefreshCw />
          Refresh
        </Button>
        <Box className="absolute -right-12 -bottom-12 h-5 w-5 text-slate-50/50 -rotate-12 pointer-events-none" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        {[
          { label: 'Total SKU Count', value: String(metrics.skus), note: `${metrics.outOfStock} out of stock`, icon: Database, tone: 'bg-indigo-50 text-indigo-600' },
          { label: 'Inventory Value', value: inr(metrics.value), note: 'at catalogue price', icon: BarChart3, tone: 'bg-blue-50 text-blue-600' },
          { label: 'Availability Rate', value: metrics.availability === null ? '—' : `${metrics.availability}%`, note: 'SKUs in stock', icon: CheckCircle, tone: 'bg-green-50 text-green-600' },
          { label: 'Open Requisitions', value: String(metrics.open), note: `${metrics.urgent} high / urgent`, icon: Clock, tone: 'bg-orange-50 text-orange-600' },
        ].map((stat) => (
          <div key={stat.label} className="bg-white p-3 rounded-lg border border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <div className="flex-shrink-0 text-gray-400">
                <stat.icon className="h-4 w-4" />
              </div>
              <span className="text-xs font-semibold text-slate-400">{stat.note}</span>
            </div>
            <div className="text-xl font-semibold text-slate-900 mb-1">{stat.value}</div>
            <div className="text-sm font-semibold text-slate-400 capitalize">{stat.label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
        <div className="lg:col-span-2 space-y-3">
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
            <div className="p-3 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="font-semibold text-slate-900 text-sm">Inventory Stock Levels</h3>
                <p className="text-sm text-slate-500">Lowest stock first. Low stock: {LOW_STOCK} or fewer, or less than open demand.</p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search parts"
                  className="h-8 bg-slate-50 rounded border border-gray-300 px-2 text-sm"
                />
                <div className="flex bg-slate-50 p-1 rounded-lg border border-slate-200">
                  {(['All', 'Out of Stock', 'Low Stock'] as StockFilter[]).map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setFilter(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        filter === cat ? 'bg-white text-indigo-600' : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {rows.length === 0 ? (
              <div className="p-3 text-center text-sm text-slate-500">
                {parts.length === 0 ? 'The spare parts catalogue is empty.' : 'No parts match this filter.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <DataGrid search={false} emptyText={null}>
                  <thead className="font-semibold text-slate-400">
                    <tr>
                      <th>Part / SKU</th>
                      <th>Stock Status</th>
                      <th>Quantity</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, ROWS).map((part) => {
                      const status = statusOf(part);
                      const need = demand.get(part.id) ?? 0;
                      return (
                        <tr key={part.id}>
                          <td>
                            <p className="font-semibold text-slate-900">{part.name}</p>
                            <p className="text-xs text-slate-400">
                              {part.partNumber}
                              {part.category ? ` · ${part.category}` : ''}
                            </p>
                          </td>
                          <td>
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-semibold uppercase ${
                                status === 'Healthy'
                                  ? 'bg-green-100 text-green-700'
                                  : status === 'Out of Stock'
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-amber-100 text-amber-700'
                              }`}
                            >
                              {status}
                            </span>
                          </td>
                          <td className="font-semibold">
                            <span className="text-slate-900">
                              {part.stockSource === 'unlinked' ? 'Not linked to an inventory item' : `${part.stockLevel} in stock`}
                            </span>
                            {need > 0 && <span className="block text-slate-400">{need} on open requisitions</span>}
                          </td>
                          <td className="text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openRequest(part)}
                            >
                              Request
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </DataGrid>
              </div>
            )}

            <div className="p-3 bg-slate-50/50 text-center">
              <Link href="/after-sales-service/parts" className="text-sm font-semibold text-indigo-600 hover:underline">
                View All {parts.length} Parts
              </Link>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-slate-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                Open Requisitions
              </h3>
              <Link href="/after-sales-service/parts/requisition" className="text-xs font-semibold text-indigo-600 hover:underline">
                All requisitions
              </Link>
            </div>
            {open.length === 0 ? (
              <p className="text-sm text-slate-500 py-3 text-center">No open requisitions.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {open.slice(0, 6).map((r) => (
                  <div key={r.id} className="py-2 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex-shrink-0 text-gray-400">
                        <ClipboardList className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {(r.items ?? []).map((i: any) => `${i.requestedQuantity} × ${i.partName}`).join(', ') || 'No lines'}
                        </p>
                        <p className="text-xs font-semibold text-slate-400">
                          {r.requisitionNumber ?? r.id} · {r.priority} priority · needed by {r.requiredDate ?? '—'}
                        </p>
                      </div>
                    </div>
                    {r.status === 'approved' ? (
                      <Button
                        size="sm"
                        onClick={() => issue(r)}
                        disabled={busy !== null}
                      >
                        {busy === r.id ? 'Issuing…' : 'Issue from stock'}
                      </Button>
                    ) : (
                      <span className="text-xs font-semibold text-amber-600 capitalize">Awaiting approval</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <div className="rounded-lg p-3 relative overflow-hidden bg-white border border-gray-200 text-gray-900">
            <div className="relative z-10">
              <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-gray-600" />
                Compatibility Check
              </h3>
              <p className="text-gray-600 text-xs mb-2 leading-relaxed">
                Checks the compatible models recorded on the part in the catalogue.
              </p>
              <div className="space-y-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-600" />
                  <input
                    type="text"
                    value={fitSku}
                    onChange={(e) => setFitSku(e.target.value)}
                    placeholder="Part number"
                    list="spi-part-numbers"
                    className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                  />
                  <datalist id="spi-part-numbers">
                    {parts.map((p) => (
                      <option key={p.id} value={p.partNumber}>
                        {p.name}
                      </option>
                    ))}
                  </datalist>
                </div>
                <input
                  type="text"
                  value={fitModel}
                  onChange={(e) => setFitModel(e.target.value)}
                  placeholder="Machine model"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
                <button
                  onClick={checkFitment}
                  className="w-full py-3 bg-white text-indigo-900 rounded-lg font-semibold hover:bg-slate-50"
                >
                  Check Fitment
                </button>
                {fitResult && (
                  <div className={`flex items-start gap-2 text-xs rounded-lg p-2 ${fitResult.ok ? 'bg-gray-100 text-gray-600' : 'bg-gray-100 text-gray-600'}`}>
                    {fitResult.ok ? <CheckCircle className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}
                    {fitResult.text}
                  </div>
                )}
              </div>
            </div>
            <Database className="absolute -right-8 -bottom-8 h-5 w-5 text-indigo-800 opacity-30 pointer-events-none" />
          </div>

          <div className="bg-white rounded-lg border border-slate-200 p-3">
            <h3 className="font-semibold text-slate-900 mb-2">Supply Health</h3>
            <div className="space-y-2">
              {[
                { label: 'Average lead time', value: metrics.avgLead === null ? '—' : `${metrics.avgLead} days` },
                { label: 'Parts out of stock', value: String(metrics.outOfStock) },
                { label: 'Requisitions issued (30 days)', value: String(metrics.issued30) },
              ].map((stat) => (
                <div key={stat.label} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-100">
                  <span className="text-xs font-semibold text-slate-500">{stat.label}</span>
                  <span className="text-xs font-semibold text-slate-900">{stat.value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-lg border border-slate-200 p-3 text-center">
            <div className="flex-shrink-0 text-gray-400">
              <Box className="h-4 w-4" />
            </div>
            <h4 className="font-semibold text-slate-900 mb-1">Parts Catalogue</h4>
            <p className="text-xs text-slate-500 mb-2">Browse all {parts.length} parts, build a requisition cart and track consumption.</p>
            <Link
              href="/after-sales-service/parts"
              className="block w-full py-4 border-2 border-slate-100 rounded-lg font-semibold text-slate-600 hover:bg-slate-50 hover:text-indigo-600"
            >
              Open Catalogue
            </Link>
          </div>
        </div>
      </div>

      <ModalWrapper
        isOpen={requestPart !== null}
        onClose={() => setRequestPart(null)}
        title="Request part"
        description={requestPart ? `${requestPart.partNumber} · ${requestPart.name} (${requestPart.stockLevel} in stock)` : undefined}
        size="md"
      >
        {requestPart && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-gray-500">
                Quantity
                <input
                  type="number"
                  min={1}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Math.trunc(Number(e.target.value)) || 1))}
                  className="h-8 mt-1 w-full text-gray-900 rounded border border-gray-300 px-2 text-sm"
                />
              </label>
              <label className="text-xs text-gray-500">
                Priority
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as Priority)}
                  className="h-8 mt-1 w-full text-gray-900 rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </label>
              <label className="text-xs text-gray-500 col-span-2">
                Justification
                <textarea
                  rows={2}
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  className="py-1.5 mt-1 w-full text-gray-900 rounded border border-gray-300 px-2 text-sm"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setRequestPart(null)}
              >
                Cancel
              </Button>
              <Button
                onClick={raise}
                disabled={busy !== null}
              >
                {busy === 'raise' ? 'Raising…' : 'Raise requisition'}
              </Button>
            </div>
          </div>
        )}
      </ModalWrapper>
    </div>
  );
}
