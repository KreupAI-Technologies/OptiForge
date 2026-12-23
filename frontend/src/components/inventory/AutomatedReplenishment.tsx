'use client';

import { Button } from '@/components/ui/button';
import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { inventoryService } from '@/services/InventoryService';
import { apiErrorMessage } from '@/services/warehouse-task.service';

interface Suggestion {
  id: string;
  itemCode: string;
  itemName: string;
  currentStock: number;
  reorderPoint: number;
  suggestedQuantity: number;
  vendorName?: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  reason: string;
}

const priorityColor: Record<string, string> = {
  critical: 'bg-red-100 text-red-800',
  high: 'bg-orange-100 text-orange-800',
  medium: 'bg-yellow-100 text-yellow-800',
  low: 'bg-green-100 text-green-800',
};

/**
 * Reorder suggestions for items at or below their reorder point (item master
 * levels against stock). Approve & Order raises a purchase requisition.
 */
export default function AutomatedReplenishment() {
  const { toast } = useToast();
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ordered, setOrdered] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<{ id: string; qty: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSuggestions(((await inventoryService.getReorderSuggestions()) ?? []) as Suggestion[]);
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to load reorder suggestions'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleOrder = async (s: Suggestion, quantity?: number) => {
    if (quantity !== undefined && !(quantity > 0)) {
      toast({ title: 'Enter a quantity above zero', variant: 'destructive' });
      return;
    }
    setBusy(s.id);
    try {
      const { prId } = await inventoryService.createPurchaseRequisition(s.id, quantity ?? s.suggestedQuantity);
      setOrdered((o) => ({ ...o, [s.id]: prId }));
      setEditing(null);
      toast({
        title: `Requisition raised for ${s.itemCode}`,
        description: `${quantity ?? s.suggestedQuantity} to order; procurement turns it into a purchase order.`,
        variant: 'success',
      });
    } catch (err) {
      toast({ title: `Could not order ${s.itemCode}`, description: apiErrorMessage(err), variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const stats = [
    { label: 'Reorder Suggestions', value: suggestions.length, color: 'text-blue-600' },
    { label: 'Critical', value: suggestions.filter((s) => s.priority === 'critical').length, color: 'text-red-600' },
    { label: 'Below Reorder Point', value: suggestions.filter((s) => s.currentStock < s.reorderPoint).length, color: 'text-orange-600' },
    { label: 'Requisitions Raised', value: Object.keys(ordered).length, color: 'text-green-600' },
  ];

  return (
    <div className="w-full h-full bg-white border border-gray-200 p-3">
      <div className="mb-2 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 mb-2">Automated Replenishment System</h1>
          <p className="text-gray-600">Reorder-point based suggestions from item levels and stock on hand</p>
        </div>
        <Button variant="outline" onClick={load} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-white rounded-lg p-3 border border-gray-200">
            <p className="text-sm text-gray-600 mb-1">{stat.label}</p>
            <p className={`text-xl font-semibold ${stat.color}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      {error && <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <h2 className="text-base font-semibold text-gray-900 mb-2">Replenishment Recommendations</h2>
        {!loading && suggestions.length === 0 && <p className="text-sm text-gray-600">No item is at or below its reorder point.</p>}
        <div className="space-y-2">
          {suggestions.map((s) => (
            <div key={s.id} className="bg-white rounded-lg p-3 border border-blue-200">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                  <RefreshCw className="w-4 h-4 text-blue-600" />
                  <div>
                    <h3 className="font-semibold text-gray-900">{s.itemName}</h3>
                    <p className="text-sm text-gray-600">
                      {s.itemCode}
                      {s.vendorName ? ` - ${s.vendorName}` : ''} - {s.reason}
                    </p>
                  </div>
                </div>
                <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${ordered[s.id] ? 'bg-blue-100 text-blue-800' : priorityColor[s.priority]}`}>
                  {ordered[s.id] ? 'REQUISITIONED' : (s.priority ?? '').toUpperCase()}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 mb-2">
                <div className="bg-white rounded-lg p-3">
                  <p className="text-xs text-gray-600 mb-1">Current Stock</p>
                  <p className={`text-xl font-semibold ${s.currentStock < s.reorderPoint ? 'text-red-600' : 'text-gray-900'}`}>{s.currentStock}</p>
                </div>
                <div className="bg-white rounded-lg p-3">
                  <p className="text-xs text-gray-600 mb-1">Reorder Point</p>
                  <p className="text-xl font-semibold text-orange-600">{s.reorderPoint}</p>
                </div>
                <div className="bg-primary-600 rounded-lg p-3 text-white">
                  <p className="text-xs opacity-90 mb-1">Recommended Order</p>
                  <p className="text-xl font-semibold">{s.suggestedQuantity}</p>
                </div>
              </div>

              {!ordered[s.id] && (
                <div className="flex flex-wrap items-center gap-2">
                  {editing?.id === s.id ? (
                    <>
                      <input
                        type="number"
                        min="0"
                        value={editing.qty}
                        onChange={(e) => setEditing({ id: s.id, qty: e.target.value })}
                        className="h-8 w-28 rounded border border-gray-300 px-2 text-sm"
                        aria-label="Quantity to order"
                      />
                      <Button
                        onClick={() => handleOrder(s, Number(editing.qty))}
                        disabled={busy === s.id}
                      >
                        Order this quantity
                      </Button>
                      <button onClick={() => setEditing(null)} className="text-sm text-gray-600 hover:underline">
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <Button onClick={() => handleOrder(s)} disabled={busy === s.id}>
                        Approve & Order
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => setEditing({ id: s.id, qty: String(s.suggestedQuantity) })}
                      >
                        Modify
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
