'use client';

import { useNames } from '@/lib/names';
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { inventoryService } from '@/services/InventoryService';
import { exportToCsv } from '@/lib/export';
import {
  CheckCircle,
  FileText,
  Calendar,
  User,
  TrendingUp,
  AlertCircle,
  Download,
  Send,
  Clock,
  Banknote,
} from 'lucide-react';
import { currencySign } from '@/lib/currency';
import { dateText } from '@/lib/date-text';

interface ReconciliationAction {
  id: number;
  planId: string;
  planStatus: string;
  itemsCounted: number;
  warehouse: string;
  zone: string;
  itemCode: string;
  itemName: string;
  variance: number;
  varianceValue: number;
  uom: string;
  action: 'adjust-inventory' | 'recount' | 'investigate' | 'write-off';
  assignedTo: string;
  priority: 'high' | 'medium' | 'low';
  status: 'pending' | 'in-progress' | 'completed';
  notes: string;
  dueDate: string;
}

export default function ReconciliationPage() {
  const nameOf = useNames();
  const [reconciliationActions, setReconciliationActions] = useState<ReconciliationAction[]>([]);

  const loadReconciliation = async () => {
    try {
      const rows = await inventoryService.getCycleCounts();
      if (!Array.isArray(rows)) {
        setReconciliationActions([]);
        return;
      }
      // Reconciliation is relevant for completed/reconciled counts or any with variances found.
      const relevant = rows.filter(r =>
        r?.status === 'completed' ||
        r?.status === 'reconciled' ||
        (Number(r?.variancesFound) || 0) > 0
      );
      const source = relevant.length > 0 ? relevant : rows;

      const mapped: ReconciliationAction[] = source.map((r, idx) => {
        const variance = Number(r?.variancesFound) || 0;
        const status: ReconciliationAction['status'] =
          r?.status === 'reconciled' || r?.status === 'completed'
            ? 'completed'
            : r?.status === 'in-progress'
              ? 'in-progress'
              : 'pending';
        const priority: ReconciliationAction['priority'] =
          variance > 10 ? 'high' : variance > 0 ? 'medium' : 'low';
        return {
          id: idx + 1,
          planId: String(r?.id ?? ''),
          planStatus: r?.status ?? '',
          itemsCounted: Number(r?.itemsCounted) || 0,
          warehouse: r?.warehouse ?? '',
          zone: r?.zone ?? '',
          itemCode: r?.countNumber ?? `CC-${idx + 1}`,
          itemName: r?.title ?? [r?.warehouse, r?.zone].filter(Boolean).join(' / ') ?? 'Cycle Count',
          variance,
          varianceValue: 0,
          uom: 'Items',
          action: 'adjust-inventory',
          assignedTo: r?.assignedTo ?? '-',
          priority,
          status,
          notes: `${r?.itemsCounted ?? 0}/${r?.itemsToCount ?? 0} counted, ${variance} variance(s)`,
          dueDate: r?.scheduledDate ?? '-',
        };
      });
      setReconciliationActions(mapped);
    } catch (err) {
      console.error('Failed to load reconciliation data', err);
      setReconciliationActions([]);
    }
  };

  useEffect(() => {
    loadReconciliation();
  }, []);

  const [finalizing, setFinalizing] = useState(false);
  const [finalizeMessage, setFinalizeMessage] = useState<string | null>(null);

  /**
   * Completes every in-progress count that has counted items. Completing a
   * count turns its variances into a Cycle Count adjustment awaiting approval
   * (see Variance Analysis).
   */
  const finalizeReconciliation = async () => {
    const open = reconciliationActions.filter((a) => a.planStatus === 'in-progress' && a.itemsCounted > 0);
    if (open.length === 0) {
      setFinalizeMessage('No in-progress counts with recorded quantities to finalize.');
      return;
    }
    setFinalizing(true);
    setFinalizeMessage(null);
    const failed: string[] = [];
    for (const a of open) {
      try {
        await inventoryService.completeCycleCount(a.planId);
      } catch (err) {
        failed.push(`${a.itemCode}: ${(err as any)?.response?.data?.message ?? (err instanceof Error ? err.message : 'failed')}`);
      }
    }
    setFinalizing(false);
    setFinalizeMessage(
      failed.length
        ? `Could not finalize: ${failed.join('; ')}`
        : `Finalized ${open.length} count(s); variances are waiting for approval in Variance Analysis.`,
    );
    await loadReconciliation();
  };

  const getActionColor = (action: string) => {
    switch (action) {
      case 'adjust-inventory':
        return 'bg-blue-100 text-blue-800';
      case 'recount':
        return 'bg-yellow-100 text-yellow-800';
      case 'investigate':
        return 'bg-orange-100 text-orange-800';
      case 'write-off':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'text-red-600 bg-red-50 border-red-200';
      case 'medium':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'low':
        return 'text-blue-600 bg-blue-50 border-blue-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
        return 'text-gray-600 bg-gray-50 border-gray-200';
      case 'in-progress':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'completed':
        return 'text-green-600 bg-green-50 border-green-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const totalActions = reconciliationActions.length;
  /** One value when they all agree, else how many different ones there are. */
  const summaryOf = (values: string[]) => {
    const distinct = [...new Set(values.filter(Boolean))];
    return distinct.length === 0 ? 'Not set' : distinct.length <= 2 ? distinct.join(', ') : `${distinct.length} different`;
  };
  const scheduled = reconciliationActions.map((a) => a.dueDate).filter((d) => d && d !== '-').sort();
  const countDates = scheduled.length === 0
    ? 'Not set'
    : scheduled[0] === scheduled[scheduled.length - 1]
      ? dateText(scheduled[0])
      : `${dateText(scheduled[0])} to ${dateText(scheduled[scheduled.length - 1])}`;
  const completedActions = reconciliationActions.filter(a => a.status === 'completed').length;
  const pendingActions = reconciliationActions.filter(a => a.status === 'pending').length;
  const inProgressActions = reconciliationActions.filter(a => a.status === 'in-progress').length;
  const completionRate = totalActions > 0 ? (completedActions / totalActions) * 100 : 0;
  const totalVarianceValue = reconciliationActions.reduce((sum, a) => sum + (Number(a.varianceValue) || 0), 0);

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Reconciliation</span>
          </h1>
          <p className="text-gray-600 mt-1">Resolve variances and update inventory records</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button variant="outline" onClick={() => exportToCsv('cycle-count-reconciliation', reconciliationActions)}>
            <Download />
            <span>Export Report</span>
          </Button>
          <Button onClick={finalizeReconciliation} disabled={finalizing}>
            <Send />
            <span>Finalize Reconciliation</span>
          </Button>
        </div>
      </div>

      {finalizeMessage && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">{finalizeMessage}</div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <FileText className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalActions}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Actions</div>
          <div className="text-xs text-gray-600 mt-1">To Complete</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{completedActions}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Completed</div>
          <div className="text-xs text-gray-600 mt-1">{completionRate.toFixed(0)}% Done</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Clock className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{inProgressActions}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">In Progress</div>
          <div className="text-xs text-gray-600 mt-1">Active Tasks</div>
        </div>

        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <AlertCircle className="w-5 h-5 text-gray-600" />
            <span className="text-xl font-semibold text-gray-900">{pendingActions}</span>
          </div>
          <div className="text-sm font-medium text-gray-700">Pending</div>
          <div className="text-xs text-gray-600 mt-1">Not Started</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Banknote className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">
              {currencySign()}{Math.abs(totalVarianceValue / 1000).toFixed(1)}K
            </span>
          </div>
          <div className="text-sm font-medium text-gray-600">Net Variance</div>
          <div className="text-xs text-gray-600 mt-1">
            {totalVarianceValue >= 0 ? 'Surplus' : 'Shortage'}
          </div>
        </div>
      </div>

      {/* Action Type Distribution */}
      <div className="bg-white rounded-lg p-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Reconciliation Actions</h3>
        <div className="grid grid-cols-4 gap-2">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="text-xl font-semibold text-gray-900">
              {reconciliationActions.filter(a => a.action === 'adjust-inventory').length}
            </div>
            <div className="text-sm text-gray-600 font-medium mt-1">Inventory Adjustments</div>
            <div className="text-xs text-gray-600 mt-1">Update system records</div>
          </div>
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="text-xl font-semibold text-gray-900">
              {reconciliationActions.filter(a => a.action === 'recount').length}
            </div>
            <div className="text-sm text-gray-600 font-medium mt-1">Recount Required</div>
            <div className="text-xs text-gray-600 mt-1">Verify physical count</div>
          </div>
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="text-xl font-semibold text-gray-900">
              {reconciliationActions.filter(a => a.action === 'investigate').length}
            </div>
            <div className="text-sm text-gray-600 font-medium mt-1">Investigation</div>
            <div className="text-xs text-gray-600 mt-1">Root cause analysis</div>
          </div>
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="text-xl font-semibold text-gray-900">
              {reconciliationActions.filter(a => a.action === 'write-off').length}
            </div>
            <div className="text-sm text-gray-600 font-medium mt-1">Write-offs</div>
            <div className="text-xs text-gray-600 mt-1">Loss/damage/theft</div>
          </div>
        </div>
      </div>

      {/* Reconciliation Actions Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="px-3 py-2 border-b border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900">Action Items</h3>
        </div>
        <div className="overflow-x-auto">
          <DataGrid emptyText={null}>
            <thead>
              <tr>
                <th>Item</th>
                <th>Variance</th>
                <th>Value Impact</th>
                <th>Action Required</th>
                <th>Assigned To</th>
                <th>Due Date</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {reconciliationActions.map((action) => (
                <tr key={action.id}>
                  <td>
                    <div className="font-medium text-gray-900">{action.itemCode}</div>
                    <div className="text-gray-600">{action.itemName}</div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      {action.variance > 0 ? (
                        <TrendingUp className="w-4 h-4 text-green-600" />
                      ) : (
                        <TrendingUp className="w-4 h-4 text-red-600 rotate-180" />
                      )}
                      <span className={`font-semibold ${action.variance > 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {action.variance > 0 ? '+' : ''}{action.variance} {action.uom}
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className={`font-semibold ${action.varianceValue >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {currencySign()}{Math.abs(action.varianceValue).toLocaleString()}
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getActionColor(action.action)}`}>
                      {(action.action ?? '').split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                    </span>
                  </td>
                  <td className="text-gray-900">
                    <div className="flex items-center space-x-2">
                      <User className="w-4 h-4 text-gray-400" />
                      <span>{nameOf(action.assignedTo)}</span>
                    </div>
                  </td>
                  <td className="text-gray-600">
                    <div className="flex items-center space-x-1">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      <span>{action.dueDate}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getPriorityColor(action.priority)}`}>
                      <span className="capitalize">{action.priority}</span>
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(action.status)}`}>
                      <span className="capitalize">{(action.status ?? '').replace('-', ' ')}</span>
                    </span>
                  </td>
                  <td className="text-gray-700 max-w-xs truncate">
                    {action.notes}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Approval Summary */}
      <div className="bg-white rounded-lg p-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Reconciliation Summary</h3>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-2">
            <div className="flex justify-between py-2 border-b border-gray-200">
              <span className="text-gray-600">Cycle Counts:</span>
              <span className="font-semibold text-gray-900">{summaryOf(reconciliationActions.map((a) => a.itemCode))}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-gray-200">
              <span className="text-gray-600">Count Date:</span>
              <span className="font-semibold text-gray-900">{countDates}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-gray-200">
              <span className="text-gray-600">Total Variances:</span>
              <span className="font-semibold text-gray-900">{totalActions}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-gray-200">
              <span className="text-gray-600">Reconciliation Progress:</span>
              <span className="font-semibold text-green-600">{completionRate.toFixed(0)}%</span>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between py-2 border-b border-gray-200">
              <span className="text-gray-600">Warehouse:</span>
              <span className="font-semibold text-gray-900">{summaryOf(reconciliationActions.map((a) => a.warehouse))}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-gray-200">
              <span className="text-gray-600">Zone:</span>
              <span className="font-semibold text-gray-900">{summaryOf(reconciliationActions.map((a) => a.zone))}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-gray-200">
              <span className="text-gray-600">Reconciliation Value:</span>
              <span className={`font-semibold ${totalVarianceValue >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {currencySign()}{Math.abs(totalVarianceValue).toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-gray-200">
              <span className="text-gray-600">Status:</span>
              <span className="font-semibold text-gray-900">{totalActions === 0 ? 'No counts' : completionRate === 100 ? 'Completed' : 'In Progress'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
