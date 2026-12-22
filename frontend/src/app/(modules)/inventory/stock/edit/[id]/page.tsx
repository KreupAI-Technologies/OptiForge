'use client';

import React, { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft, Save } from 'lucide-react';
import { inventoryService } from '@/services/InventoryService';

const LEVELS = [
  { key: 'reorderLevel', label: 'Reorder level', hint: 'Order again when stock falls to this' },
  { key: 'reorderQuantity', label: 'Reorder quantity', hint: 'How much to order each time' },
  { key: 'safetyStock', label: 'Safety stock', hint: 'Kept for late deliveries' },
  { key: 'maximumStock', label: 'Maximum stock', hint: '0 means no limit' },
] as const;

type LevelKey = (typeof LEVELS)[number]['key'];
type Levels = Record<LevelKey, string>;

interface Balance {
  itemId: string;
  itemCode?: string;
  itemName?: string;
  warehouseName?: string;
  uom?: string;
}

/**
 * Planning levels of the item behind a stock balance. Quantity and value change
 * only through stock entries and adjustments, so they are not edited here.
 */
export default function StockEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [balance, setBalance] = useState<Balance | null>(null);
  const [levels, setLevels] = useState<Levels | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const b = (await inventoryService.getStockBalance(id)) as Balance | null;
        if (!b?.itemId) throw new Error('Stock item not found');
        const item = await inventoryService.getItemPlanning(b.itemId);
        if (cancelled) return;
        setBalance({ ...b, itemCode: b.itemCode ?? item.itemCode, itemName: b.itemName ?? item.itemName });
        setLevels(Object.fromEntries(LEVELS.map(({ key }) => [key, String(item[key] ?? 0)])) as Levels);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load the stock item');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!balance || !levels || saving) return;
    const values = Object.fromEntries(LEVELS.map(({ key }) => [key, Number(levels[key]) || 0])) as Record<LevelKey, number>;
    if (values.maximumStock && values.maximumStock < values.reorderLevel) {
      setError('Maximum stock must be at least the reorder level');
      return;
    }
    if (values.safetyStock > values.reorderLevel) {
      setError('Safety stock must not be above the reorder level');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await inventoryService.updateItemPlanning(balance.itemId, values);
      router.push(`/inventory/stock/view/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
      setSaving(false);
    }
  };

  return (
    <div className="p-6 w-full space-y-3">
      <div className="flex items-center gap-2">
        <button onClick={() => router.back()} aria-label="Back" className="p-2 hover:bg-gray-100 rounded-lg">
          <ArrowLeft className="w-5 h-5 text-gray-600" />
        </button>
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Edit Stock Item</h1>
          <p className="text-gray-600 mt-1">
            {balance ? [balance.itemName, balance.itemCode, balance.warehouseName].filter(Boolean).join(' · ') : 'Loading…'}
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {error}
        </div>
      )}

      {levels && (
        <form onSubmit={save} className="bg-white rounded-lg border border-gray-200 p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {LEVELS.map(({ key, label, hint }) => (
              <div key={key}>
                <label htmlFor={key} className="block text-sm font-medium text-gray-700 mb-1">
                  {label} {balance?.uom ? `(${balance.uom})` : ''}
                </label>
                <input
                  id={key}
                  type="number"
                  min="0"
                  step="any"
                  value={levels[key]}
                  onChange={(e) => setLevels({ ...levels, [key]: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
                <p className="mt-1 text-xs text-gray-500">{hint}</p>
              </div>
            ))}
          </div>
          <p className="text-sm text-gray-600">
            These levels apply to the item in every warehouse. To change the quantity or value, post a stock adjustment.
          </p>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </form>
      )}
    </div>
  );
}
