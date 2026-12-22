'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { MapPin, RefreshCw, Truck, Warehouse } from 'lucide-react';
import apiClient from '@/lib/api-client';
import { useToast } from '@/hooks/use-toast';
import { apiErrorMessage } from '@/services/warehouse-task.service';

interface Balance {
  itemId: string;
  itemCode: string;
  itemName: string;
  warehouseId: string;
  warehouseName: string;
  availableQuantity: number | string;
  reservedQuantity?: number | string;
  reorderLevel?: number | string | null;
  stockValue?: number | string;
  uom: string;
}

interface WarehouseRow {
  id: string;
  warehouseCode: string;
  warehouseName: string;
  city?: string;
}

interface Recommendation {
  key: string;
  item: Balance;
  from: string;
  to: string;
  qty: number;
  reason: string;
}

const n = (v: unknown) => Number(v ?? 0) || 0;

/**
 * Stock per warehouse, and transfers that would lift a warehouse below its
 * reorder level using the surplus (stock above reorder level) of another.
 */
export default function MultiWarehouseOptimization() {
  const { toast } = useToast();
  const [warehouses, setWarehouses] = useState<WarehouseRow[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [w, b] = await Promise.all([
        apiClient.get<WarehouseRow[]>('/inventory/warehouses'),
        apiClient.get<Balance[]>('/inventory/stock-balances'),
      ]);
      setWarehouses(w.data ?? []);
      setBalances(b.data ?? []);
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to load warehouse stock'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const name = (id: string) => warehouses.find((w) => w.id === id)?.warehouseName ?? balances.find((b) => b.warehouseId === id)?.warehouseName ?? id;

  const perWarehouse = useMemo(
    () =>
      warehouses.map((w) => {
        const rows = balances.filter((b) => b.warehouseId === w.id && n(b.availableQuantity) > 0);
        return {
          ...w,
          items: rows.length,
          value: rows.reduce((s, b) => s + n(b.stockValue), 0),
          belowReorder: balances.filter((b) => b.warehouseId === w.id && n(b.reorderLevel) > 0 && n(b.availableQuantity) < n(b.reorderLevel)).length,
        };
      }),
    [warehouses, balances],
  );

  const recommendations: Recommendation[] = useMemo(() => {
    const out: Recommendation[] = [];
    const byItem = new Map<string, Balance[]>();
    for (const b of balances) byItem.set(b.itemId, [...(byItem.get(b.itemId) ?? []), b]);
    for (const rows of byItem.values()) {
      const surplus = rows
        .map((b) => ({ b, spare: n(b.availableQuantity) - n(b.reservedQuantity) - n(b.reorderLevel) }))
        .filter((x) => x.spare > 0)
        .sort((a, z) => z.spare - a.spare);
      for (const short of rows.filter((b) => n(b.reorderLevel) > 0 && n(b.availableQuantity) < n(b.reorderLevel))) {
        const donor = surplus.find((x) => x.b.warehouseId !== short.warehouseId && x.spare > 0);
        if (!donor) continue;
        const qty = Math.min(donor.spare, n(short.reorderLevel) - n(short.availableQuantity));
        donor.spare -= qty;
        out.push({
          key: `${short.itemId}:${donor.b.warehouseId}:${short.warehouseId}`,
          item: short,
          from: donor.b.warehouseId,
          to: short.warehouseId,
          qty: Math.round(qty * 100) / 100,
          reason: `${name(short.warehouseId)} has ${n(short.availableQuantity)} against a reorder level of ${n(short.reorderLevel)}`,
        });
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [balances, warehouses]);

  const handleCreateTransfer = async (rec: Recommendation) => {
    setBusy(rec.key);
    try {
      const { data } = await apiClient.post<{ id: string; transferNumber?: string }>('/inventory/stock-transfers', {
        transferType: 'Warehouse to Warehouse',
        transferDate: new Date().toISOString().slice(0, 10),
        fromWarehouseId: rec.from,
        toWarehouseId: rec.to,
        referenceType: 'Rebalancing',
        lines: [
          {
            lineNumber: 1,
            itemId: rec.item.itemId,
            itemCode: rec.item.itemCode,
            itemName: rec.item.itemName,
            requestedQuantity: rec.qty,
            uom: rec.item.uom,
            remarks: rec.reason,
          },
        ],
      });
      setCreated((c) => ({ ...c, [rec.key]: data.transferNumber ?? data.id }));
      toast({ title: `Transfer ${data.transferNumber ?? ''} created as a draft`, description: 'Submit and dispatch it from Stock Transfers.', variant: 'success' });
    } catch (err) {
      toast({ title: 'Could not create the transfer', description: apiErrorMessage(err), variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="w-full h-full bg-gradient-to-br from-gray-50 via-indigo-50 to-purple-50 p-3">
      <div className="mb-3 flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Multi-Warehouse Optimization</h1>
          <p className="text-gray-600">Stock by warehouse and rebalancing transfers to cover shortfalls</p>
        </div>
        <button onClick={load} disabled={loading} className="flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm hover:bg-gray-50">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>
      {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
        {perWarehouse.map((wh) => (
          <div key={wh.id} className="bg-white rounded-xl shadow p-3 border border-gray-200">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-indigo-500 rounded-lg flex items-center justify-center">
                <Warehouse className="w-6 h-6 text-white" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-900">{wh.warehouseName}</h3>
                <p className="text-sm text-gray-600">
                  {wh.warehouseCode}
                  {wh.city ? ` - ${wh.city}` : ''}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 text-sm">
              <div>
                <p className="text-gray-600">Items</p>
                <p className="font-semibold text-gray-900">{wh.items}</p>
              </div>
              <div>
                <p className="text-gray-600">Value</p>
                <p className="font-semibold text-green-600">₹{((Number(wh.value) || 0) / 100000).toFixed(1)}L</p>
              </div>
              <div>
                <p className="text-gray-600">Below reorder</p>
                <p className={`font-semibold ${wh.belowReorder ? 'text-red-600' : 'text-gray-900'}`}>{wh.belowReorder}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl shadow border border-gray-200 p-3">
        <h2 className="text-2xl font-bold text-gray-900 mb-3">Transfer Recommendations</h2>
        {!loading && recommendations.length === 0 && (
          <p className="text-sm text-gray-600">No warehouse is short of an item another warehouse has to spare.</p>
        )}
        <div className="space-y-2">
          {recommendations.map((rec) => (
            <div key={rec.key} className="bg-gradient-to-br from-purple-50 to-indigo-50 rounded-lg p-3 border border-purple-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 flex-1">
                  <MapPin className="w-5 h-5 text-purple-600" />
                  <span className="font-semibold text-gray-900">{name(rec.from)}</span>
                  <Truck className="w-5 h-5 text-gray-400" />
                  <MapPin className="w-5 h-5 text-indigo-600" />
                  <span className="font-semibold text-gray-900">{name(rec.to)}</span>
                </div>
                {created[rec.key] ? (
                  <Link href="/inventory/transfers" className="text-sm text-green-700 underline">
                    Transfer {created[rec.key]} created
                  </Link>
                ) : (
                  <button
                    onClick={() => handleCreateTransfer(rec)}
                    disabled={busy === rec.key}
                    className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-sm disabled:opacity-50"
                  >
                    Create Transfer
                  </button>
                )}
              </div>
              <div className="mt-3 text-sm">
                <p className="text-gray-900">
                  <span className="font-semibold">Item:</span> {rec.item.itemCode} {rec.item.itemName} - <span className="font-semibold">Qty:</span> {rec.qty} {rec.item.uom}
                </p>
                <p className="text-gray-600">{rec.reason}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
