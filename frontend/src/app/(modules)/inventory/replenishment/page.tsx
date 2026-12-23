'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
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
    return <div className="p-3 text-center">Loading replenishment…</div>;
  }

  return (
    <div className="p-3">
      <div className="mb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Inventory Replenishment</h1>
            <p className="text-sm text-gray-500 mt-1">Items at or below their reorder point and the requisitions covering them</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => router.push('/inventory/replenishment/suggestions')}
          >
            <TrendingUp />
            <span>Suggestions</span>
          </Button>
          <Button
            onClick={() => router.push('/inventory/replenishment/create')}
          >
            <Plus />
            <span>New Request</span>
          </Button>
        </div>
      </div>

      {loadError && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Critical</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{counts.critical}</p>
            </div>
            <AlertTriangle className="h-4 w-4 text-gray-400" />
          </div>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Needs requisition</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{counts.needsRequisition}</p>
            </div>
            <Clock className="h-4 w-4 text-gray-400" />
          </div>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">On requisition</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{counts.requisitioned}</p>
            </div>
            <Package className="h-4 w-4 text-gray-400" />
          </div>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Below reorder point</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{counts.total}</p>
            </div>
            <RefreshCw className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="md:col-span-2 bg-white rounded-lg border border-gray-200 p-3 flex items-center gap-3 cursor-pointer hover:bg-gray-50"
          onClick={() => router.push('/inventory/replenishment/min-max')}>
          <div className="flex-shrink-0 text-gray-400">
            <TrendingUp className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-600">Min-Max Settings</p>
            <p className="text-xs text-gray-500 mt-1">Configure reorder points and stock levels</p>
          </div>
        </div>

        <div className="md:col-span-2 bg-white rounded-lg border border-gray-200 p-3 flex items-center gap-3 cursor-pointer hover:bg-gray-50"
          onClick={() => router.push('/inventory/replenishment/auto')}>
          <div className="flex-shrink-0 text-gray-400">
            <RefreshCw className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-600">Auto Replenishment</p>
            <p className="text-xs text-gray-500 mt-1">Enable automated replenishment rules</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by item, code, supplier or PR..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <select
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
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
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="needs-requisition">Needs requisition</option>
            <option value="requisitioned">On requisition</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Item</th>
                <th className="text-right">Current</th>
                <th className="text-right">Min/Max</th>
                <th className="text-right">Suggested Qty</th>
                <th>Supplier</th>
                <th className="text-center">Lead Time</th>
                <th>Needed By</th>
                <th className="text-center">Priority</th>
                <th className="text-center">Requisition</th>
              </tr>
            </thead>
            <tbody>
              {filteredRequests.map((req) => (
                <tr key={req.itemId}>
                  <td>
                    <div className="font-semibold text-gray-900">{req.itemCode}</div>
                    <div className="text-xs text-gray-500">{req.itemName}</div>
                    {req.category && <div className="text-xs text-gray-400 mt-1">{req.category}</div>}
                  </td>
                  <td className="text-right">
                    <div className={`font-semibold ${getStockHealthColor(req.currentStock, req.minLevel, req.reorderPoint)}`}>
                      {req.currentStock} {req.uom}
                    </div>
                  </td>
                  <td className="text-right">
                    <div className="text-xs text-gray-600">
                      <div>Safety: {req.minLevel || '—'}</div>
                      <div>Max: {req.maxLevel || '—'}</div>
                      <div className="text-orange-600 font-semibold">ROP: {req.reorderPoint}</div>
                    </div>
                  </td>
                  <td className="text-right">
                    <div className="font-semibold text-blue-600">
                      {req.suggestedQty} {req.uom}
                    </div>
                  </td>
                  <td className="text-gray-700">{req.supplier || '—'}</td>
                  <td className="text-center">
                    <span className="font-medium text-gray-900">{req.leadTime} days</span>
                  </td>
                  <td className="text-gray-600">{req.expectedBy || '—'}</td>
                  <td className="text-center">
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium border ${getPriorityColor(req.priority)}`}>
                      {req.priority}
                    </span>
                  </td>
                  <td className="text-center">
                    {req.status === 'requisitioned' ? (
                      <button
                        onClick={() => router.push(`/procurement/requisitions/view/${req.prId}`)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium border bg-purple-100 text-purple-700 border-purple-200 hover:bg-purple-200"
                        title={`${req.onOrderQty ?? ''} ${req.uom} requested`}
                      >
                        <FileText className="w-3 h-3" />
                        {req.prNumber} · {req.prStatus}
                      </button>
                    ) : (
                      <Button
                        size="sm"
                        onClick={() => raise(req)}
                        disabled={busyItem === req.itemId || !req.suggestedQty}
                      >
                        {busyItem === req.itemId ? 'Raising…' : 'Raise requisition'}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {filteredRequests.length === 0 && (
          <div className="text-center py-6">
            <p className="text-gray-500">{rows.length ? 'No items match these filters' : 'No item is at or below its reorder point'}</p>
          </div>
        )}
      </div>

      <div className="mt-3 bg-blue-50 border border-blue-200 rounded-lg p-3">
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
