'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Barcode, Loader2, MapPin, Package, Scan } from 'lucide-react';
import apiClient from '@/lib/api-client';

const WORKFLOWS = [
  { key: 'receiving', label: 'Goods Receipt', icon: Package, href: '/procurement/grn' },
  { key: 'picking', label: 'Stock Issue', icon: Scan, href: '/inventory/movements' },
  { key: 'transfer', label: 'Stock Transfer', icon: MapPin, href: '/inventory/transfers' },
  { key: 'count', label: 'Cycle Count', icon: Barcode, href: '/inventory/cycle-count' },
] as const;

interface ScanResult {
  code: string;
  item?: { id: string; itemCode: string; itemName: string; barcode?: string; uom?: string };
  balances: { warehouseName: string; locationName?: string; availableQuantity: number; uom: string }[];
  error?: string;
}

/** Scan or type a barcode / item code: shows the item and its stock by warehouse. */
export default function BarcodeScanningWorkflows() {
  const [mode, setMode] = useState<(typeof WORKFLOWS)[number]['key']>('receiving');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<ScanResult[]>([]);
  const workflow = WORKFLOWS.find((w) => w.key === mode)!;

  const lookup = async () => {
    const value = code.trim();
    if (!value) return;
    setBusy(true);
    try {
      const res = await apiClient.get('/core/items', { params: { search: value, limit: 10 } });
      const list: any[] = Array.isArray(res.data) ? res.data : res.data?.data ?? [];
      const lc = value.toLowerCase();
      const item = list.find((i) => [i.barcode, i.itemCode, i.sku].some((v) => String(v ?? '').toLowerCase() === lc));
      if (!item) {
        setResults((r) => [{ code: value, balances: [], error: 'No item has this barcode or code' }, ...r]);
      } else {
        const b = await apiClient.get('/inventory/stock-balances', { params: { itemId: item.id } });
        const balances: any[] = Array.isArray(b.data) ? b.data : b.data?.data ?? [];
        setResults((r) => [
          {
            code: value,
            item: { id: item.id, itemCode: item.itemCode, itemName: item.itemName, barcode: item.barcode, uom: item.uom },
            balances: balances.map((x) => ({
              warehouseName: x.warehouseName,
              locationName: x.locationName,
              availableQuantity: Number(x.availableQuantity) || 0,
              uom: x.uom,
            })),
          },
          ...r,
        ]);
      }
    } catch (e) {
      setResults((r) => [{ code: value, balances: [], error: e instanceof Error ? e.message : 'Lookup failed' }, ...r]);
    } finally {
      setBusy(false);
      setCode('');
    }
  };

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-xl font-semibold text-gray-900">Barcode Lookup</h2>
        <p className="text-sm text-gray-600">Scan or type a barcode, SKU or item code to see the item and where it is stocked.</p>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {WORKFLOWS.map((w) => {
          const Icon = w.icon;
          return (
            <button
              key={w.key}
              onClick={() => setMode(w.key)}
              className={`rounded-xl border-2 p-4 text-left ${mode === w.key ? 'border-blue-600 bg-blue-50' : 'border-gray-200 bg-white hover:border-gray-300'}`}
            >
              <Icon className={`mb-1 h-6 w-6 ${mode === w.key ? 'text-blue-600' : 'text-gray-400'}`} />
              <p className="text-sm font-medium text-gray-800">{w.label}</p>
            </button>
          );
        })}
      </div>
      <div className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void lookup();
          }}
          className="flex gap-2"
        >
          <input
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Scan or enter barcode…"
            aria-label="Barcode"
            className="flex-1 rounded-lg border-2 border-gray-300 px-4 py-2 font-mono focus:border-blue-500 focus:outline-none"
          />
          <button type="submit" disabled={busy || !code.trim()} className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Look up'}
          </button>
        </form>
        <div className="mt-3 space-y-2">
          {results.length === 0 && <p className="py-6 text-center text-sm text-gray-400">Nothing scanned yet.</p>}
          {results.map((r, i) => (
            <div key={`${r.code}-${i}`} className={`rounded-lg border p-3 ${r.item ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-sm">{r.code}</span>
                  {r.item ? (
                    <span className="ml-2 font-medium text-gray-900">
                      {r.item.itemCode} · {r.item.itemName}
                    </span>
                  ) : (
                    <span className="ml-2 text-sm text-red-700">{r.error}</span>
                  )}
                </div>
                {r.item && (
                  <Link href={workflow.href} className="text-sm font-medium text-blue-700 hover:underline">
                    Continue in {workflow.label}
                  </Link>
                )}
              </div>
              {r.item && (
                <p className="mt-1 text-sm text-gray-700">
                  {(r.balances ?? []).length === 0
                    ? 'No stock on hand.'
                    : (r.balances ?? []).map((b) => `${b.warehouseName}${b.locationName ? ` / ${b.locationName}` : ''}: ${b.availableQuantity} ${b.uom}`).join(' · ')}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
