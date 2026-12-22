'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Search, Package, AlertTriangle, TrendingUp, Clock, Plus, RefreshCw, FileText } from 'lucide-react';
import { inventoryService } from '@/services/InventoryService';
import { useToast } from '@/hooks/use-toast';
import { apiErrorMessage } from '@/services/warehouse-task.service';
import { replenishmentCounts, replenishmentRows, type ReplenishmentRow } from '@/components/inventory/replenishment-board';

export default function ReplenishmentPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [rows, setRows] = useState<ReplenishmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyItem, setBusyItem] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterPriority, setFilterPriority] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [suggestions, open] = await Promise.all([
        inventoryService.getReorderSuggestions(),
        inventoryService.getOpenReplenishment(),
      ]);
      setRows(replenishmentRows(suggestions ?? [], open ?? []));
    } catch (err) {
      setLoadError(apiErrorMessage(err));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const raise = async (row: ReplenishmentRow) => {
    setBusyItem(row.itemId);
    try {
      const pr = await inventoryService.createPurchaseRequisition(row.itemId, row.suggestedQty || undefined);
      toast({
        title: pr.created ? `Requisition ${pr.prNumber} raised` : `Already on ${pr.prNumber}`,
        description: pr.created ? 'Procurement approves it and turns it into a purchase order.' : undefined,
        variant: pr.created ? 'success' : undefined,
      });
      await load();
    } catch (err) {
      toast({ title: `No requisition for ${row.itemCode}`, description: apiErrorMessage(err), variant: 'destructive' });
    } finally {
      setBusyItem(null);
    }
  };

  const counts = replenishmentCounts(rows);
  const q = searchQuery.toLowerCase();
  const filteredRequests = rows.filter((req) => {
    const matchesSearch =
      (req.itemCode ?? '').toLowerCase().includes(q) ||
      (req.itemName ?? '').toLowerCase().includes(q) ||
      (req.supplier ?? '').toLowerCase().includes(q) ||
      (req.prNumber ?? '').toLowerCase().includes(q);
    const matchesPriority = filterPriority === 'all' || req.priority === filterPriority;
    const matchesStatus = filterStatus === 'all' || req.status === filterStatus;
    return matchesSearch && matchesPriority && matchesStatus;
  });

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'critical': return 'bg-red-100 text-red-700 border-red-200';
      case 'high': return 'bg-orange-100 text-orange-700 border-orange-200';
      case 'medium': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'low': return 'bg-green-100 text-green-700 border-green-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const getStockHealthColor = (current: number, min: number, reorder: number) => {
    if (current < min) return 'text-red-600';
    if (current <= reorder) return 'text-orange-600';
    return 'text-green-600';
  };

  if (loading && !rows.length) {
    return <div className="p-8 text-center">Loading replenishment…</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-2">
      <div className="mb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Inventory Replenishment</h1>
            <p className="text-sm text-gray-500 mt-1">Items at or below their reorder point and the requisitions covering them</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => router.push('/inventory/replenishment/suggestions')}
            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2"
          >
            <TrendingUp className="w-4 h-4" />
            <span>Suggestions</span>
          </button>
          <button
            onClick={() => router.push('/inventory/replenishment/create')}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>New Request</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{loadError}</div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
        <div className="bg-gradient-to-br from-red-50 to-red-100 rounded-xl p-3 border border-red-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-red-600">Critical</p>
              <p className="text-3xl font-bold text-red-900 mt-1">{counts.critical}</p>
            </div>
            <AlertTriangle className="w-6 h-6 text-red-700" />
          </div>
        </div>
        <div className="bg-gradient-to-br from-yellow-50 to-yellow-100 rounded-xl p-3 border border-yellow-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-yellow-600">Needs requisition</p>
              <p className="text-3xl font-bold text-yellow-900 mt-1">{counts.needsRequisition}</p>
            </div>
            <Clock className="w-6 h-6 text-yellow-700" />
          </div>
        </div>
        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-xl p-3 border border-purple-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-purple-600">On requisition</p>
              <p className="text-3xl font-bold text-purple-900 mt-1">{counts.requisitioned}</p>
            </div>
            <Package className="w-6 h-6 text-purple-700" />
          </div>
        </div>
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-xl p-3 border border-blue-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-blue-600">Below reorder point</p>
              <p className="text-3xl font-bold text-blue-900 mt-1">{counts.total}</p>
            </div>
            <RefreshCw className="w-6 h-6 text-blue-700" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
        <div className="md:col-span-2 bg-white rounded-xl border border-gray-200 p-3 flex items-center gap-3 cursor-pointer hover:bg-gray-50"
          onClick={() => router.push('/inventory/replenishment/min-max')}>
          <div className="bg-blue-100 p-3 rounded-lg">
            <TrendingUp className="w-6 h-6 text-blue-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-600">Min-Max Settings</p>
            <p className="text-xs text-gray-500 mt-1">Configure reorder points and stock levels</p>
          </div>
        </div>

        <div className="md:col-span-2 bg-white rounded-xl border border-gray-200 p-3 flex items-center gap-3 cursor-pointer hover:bg-gray-50"
          onClick={() => router.push('/inventory/replenishment/auto')}>
          <div className="bg-purple-100 p-3 rounded-lg">
            <RefreshCw className="w-6 h-6 text-purple-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-600">Auto Replenishment</p>
            <p className="text-xs text-gray-500 mt-1">Enable automated replenishment rules</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="relative">
            <Search className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 transform -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by item, code, supplier or PR..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
          <select
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="all">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="all">All Status</option>
            <option value="needs-requisition">Needs requisition</option>
            <option value="requisitioned">On requisition</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Item</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Current</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Min/Max</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Suggested Qty</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Supplier</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Lead Time</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Needed By</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Priority</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Requisition</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredRequests.map((req) => (
                <tr key={req.itemId} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="text-sm font-semibold text-gray-900">{req.itemCode}</div>
                    <div className="text-xs text-gray-500">{req.itemName}</div>
                    {req.category && <div className="text-xs text-gray-400 mt-1">{req.category}</div>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className={`text-sm font-bold ${getStockHealthColor(req.currentStock, req.minLevel, req.reorderPoint)}`}>
                      {req.currentStock} {req.uom}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="text-xs text-gray-600">
                      <div>Safety: {req.minLevel || '—'}</div>
                      <div>Max: {req.maxLevel || '—'}</div>
                      <div className="text-orange-600 font-semibold">ROP: {req.reorderPoint}</div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="text-sm font-bold text-blue-600">
                      {req.suggestedQty} {req.uom}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-700">{req.supplier || '—'}</td>
                  <td className="px-4 py-3 text-center">
                    <span className="text-sm font-medium text-gray-900">{req.leadTime} days</span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">{req.expectedBy || '—'}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium border ${getPriorityColor(req.priority)}`}>
                      {req.priority}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    {req.status === 'requisitioned' ? (
                      <button
                        onClick={() => router.push(`/procurement/requisitions/view/${req.prId}`)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium border bg-purple-100 text-purple-700 border-purple-200 hover:bg-purple-200"
                        title={`${req.onOrderQty ?? ''} ${req.uom} requested`}
                      >
                        <FileText className="w-3 h-3" />
                        {req.prNumber} · {req.prStatus}
                      </button>
                    ) : (
                      <button
                        onClick={() => raise(req)}
                        disabled={busyItem === req.itemId || !req.suggestedQty}
                        className="px-3 py-1 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        {busyItem === req.itemId ? 'Raising…' : 'Raise requisition'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredRequests.length === 0 && (
          <div className="text-center py-12">
            <p className="text-gray-500">{rows.length ? 'No items match these filters' : 'No item is at or below its reorder point'}</p>
          </div>
        )}
      </div>

      <div className="mt-6 bg-blue-50 border border-blue-200 rounded-xl p-3">
        <h3 className="text-sm font-semibold text-blue-900 mb-2">How replenishment works</h3>
        <ul className="text-sm text-blue-700 space-y-1 list-disc list-inside">
          <li>An item is listed when its available stock is at or below the reorder point in the item master.</li>
          <li>Raising a requisition creates a draft purchase requisition; an item has at most one open replenishment requisition.</li>
          <li>Auto replenishment raises these on a schedule or when stock falls, and can send them straight for approval.</li>
        </ul>
      </div>
    </div>
  );
}
