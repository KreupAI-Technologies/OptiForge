'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { inventoryService } from '@/services/InventoryService';
import { exportToCsv } from '@/lib/export';
import {
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  CheckCircle,
  XCircle,
  Search,
  Download,
  MessageSquare,
  Edit,
  BarChart3,
} from 'lucide-react';
import { currencySign, sharedCurrency } from '@/lib/currency';

interface VarianceItem {
  id: string;
  adjustmentId: string;
  adjustmentNumber: string;
  adjustmentStatus: string;
  itemCode: string;
  itemName: string;
  location: string;
  systemQty: number;
  physicalQty: number;
  variance: number;
  variancePercent: number;
  unitValue: number;
  varianceValue: number;
  uom: string;
  category: string;
  reason: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  status: 'pending' | 'approved' | 'rejected'; currency?: string;
}

export default function VariancePage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSeverity, setSelectedSeverity] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');

  const [varianceItems, setVarianceItems] = useState<VarianceItem[]>([]);

  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  /**
   * Variances are the lines of the Cycle Count adjustments that completing a
   * count creates: one row per item whose physical count differs.
   */
  const loadVariances = async () => {
    try {
      const adjustments = (await inventoryService.getStockAdjustments()) as any[];
      const statusOf = (s: string): VarianceItem['status'] =>
        s === 'Approved' || s === 'Posted' ? 'approved' : s === 'Rejected' ? 'rejected' : 'pending';
      const mapped: VarianceItem[] = (Array.isArray(adjustments) ? adjustments : [])
        .filter((a) => a?.adjustmentType === 'Cycle Count' || a?.isCycleCount)
        .flatMap((a) =>
          (a.lines ?? []).map((l: any) => {
            const systemQty = Number(l.systemQuantity) || 0;
            const physicalQty = Number(l.physicalQuantity) || 0;
            const variance = Number(l.adjustmentQuantity ?? physicalQty - systemQty);
            const variancePercent = systemQty > 0 ? (variance / systemQty) * 100 : physicalQty > 0 ? 100 : 0;
            const absPct = Math.abs(variancePercent);
            return {
              id: l.id,
              adjustmentId: a.id,
              adjustmentNumber: a.adjustmentNumber,
              adjustmentStatus: a.status,
              itemCode: l.itemCode ?? '-',
              itemName: l.itemName ?? '-',
              location: a.warehouseName || a.warehouseId || '-',
              systemQty,
              physicalQty,
              variance,
              variancePercent,
              unitValue: Number(l.valuationRate) || 0,
              varianceValue: Number(l.adjustmentValue) || 0,
              uom: l.uom ?? '',
              category: a.referenceNumber ?? a.adjustmentNumber ?? '-',
              reason: a.rejectionReason || a.reason || '-',
              severity: (absPct > 15 ? 'critical' : absPct > 10 ? 'high' : absPct > 5 ? 'medium' : 'low') as VarianceItem['severity'],
              status: statusOf(a.status), currency: a.currency,
            };
          }),
        );
      setVarianceItems(mapped);
    } catch (err) {
      console.error('Failed to load variances', err);
      setVarianceItems([]);
    }
  };

  const apiError = (err: unknown) =>
    (err as any)?.response?.data?.message ?? (err instanceof Error ? err.message : 'The action failed');

  /** Approves a count's adjustment and posts it, so stock matches the count. */
  const approveAndPost = async (adjustmentId: string, status: string) => {
    if (status === 'Submitted') await inventoryService.approveStockAdjustment(adjustmentId);
    if (status === 'Submitted' || status === 'Approved') await inventoryService.postStockAdjustment(adjustmentId);
  };

  const runAction = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(null);
    try {
      await action();
    } catch (err) {
      setActionError(apiError(err));
    } finally {
      setBusy(false);
      await loadVariances();
    }
  };

  const handleApprove = (item: VarianceItem) =>
    runAction(() => approveAndPost(item.adjustmentId, item.adjustmentStatus));

  const handleApproveAll = () =>
    runAction(async () => {
      const pending = new Map<string, string>();
      varianceItems
        .filter((i) => i.adjustmentStatus === 'Submitted' || i.adjustmentStatus === 'Approved')
        .forEach((i) => pending.set(i.adjustmentId, i.adjustmentStatus));
      for (const [id, status] of pending) await approveAndPost(id, status);
    });

  const handleReject = (item: VarianceItem) => {
    const reason = window.prompt(`Reason for rejecting count adjustment ${item.adjustmentNumber}:`);
    if (reason === null) return;
    runAction(() => inventoryService.rejectStockAdjustment(item.adjustmentId, reason.trim() || undefined));
  };

  useEffect(() => {
    loadVariances();
  }, []);

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'text-red-600 bg-red-50 border-red-200';
      case 'high':
        return 'text-orange-600 bg-orange-50 border-orange-200';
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
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'approved':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'rejected':
        return 'text-red-600 bg-red-50 border-red-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const totalVariances = varianceItems.length;
  const positiveVariances = varianceItems.filter(item => item.variance > 0).length;
  const negativeVariances = varianceItems.filter(item => item.variance < 0).length;
  const totalVarianceValue = varianceItems.reduce((sum, item) => sum + (Number(item.varianceValue) || 0), 0);
  const criticalCount = varianceItems.filter(item => item.severity === 'critical').length;

  const filteredItems = varianceItems.filter(item => {
    const matchesSearch = (item.itemName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (item.itemCode ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSeverity = selectedSeverity === 'all' || item.severity === selectedSeverity;
    const matchesStatus = selectedStatus === 'all' || item.status === selectedStatus;
    
    return matchesSearch && matchesSeverity && matchesStatus;
  });

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Variance Analysis</span>
          </h1>
          <p className="text-gray-600 mt-1">Review and analyze inventory count variances</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button variant="outline" onClick={() => exportToCsv('cycle-count-variances', filteredItems)}>
            <Download />
            <span>Export Report</span>
          </Button>
          <Button onClick={handleApproveAll} disabled={busy}>
            <CheckCircle />
            <span>Approve All</span>
          </Button>
        </div>
      </div>

      {actionError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{actionError}</div>
      )}
      <p className="text-sm text-gray-500">
        Approving a variance approves its count adjustment (every item of that count) and posts it, so stock matches the physical count.
      </p>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <AlertTriangle className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalVariances}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Variances</div>
          <div className="text-xs text-gray-600 mt-1">Items with differences</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{positiveVariances}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Positive Variances</div>
          <div className="text-xs text-gray-600 mt-1">Physical {'>'} System</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingDown className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{negativeVariances}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Negative Variances</div>
          <div className="text-xs text-gray-600 mt-1">Physical {'<'} System</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <BarChart3 className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">
              {currencySign(sharedCurrency(varianceItems))}{Math.abs(totalVarianceValue / 1000).toFixed(1)}K
            </span>
          </div>
          <div className="text-sm font-medium text-gray-600">Variance Value</div>
          <div className="text-xs text-gray-600 mt-1">
            {totalVarianceValue >= 0 ? 'Surplus' : 'Shortage'}
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <XCircle className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{criticalCount}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Critical Issues</div>
          <div className="text-xs text-gray-600 mt-1">Immediate Action</div>
        </div>
      </div>

      {/* Variance Distribution */}
      <div className="bg-white rounded-lg p-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Variance by Severity</h3>
        <div className="grid grid-cols-4 gap-2">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="text-xl font-semibold text-gray-900">
              {varianceItems.filter(item => item.severity === 'critical').length}
            </div>
            <div className="text-sm text-gray-600 font-medium mt-1">Critical</div>
            <div className="text-xs text-gray-600 mt-1">{'>'} 15% variance</div>
          </div>
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="text-xl font-semibold text-gray-900">
              {varianceItems.filter(item => item.severity === 'high').length}
            </div>
            <div className="text-sm text-gray-600 font-medium mt-1">High</div>
            <div className="text-xs text-gray-600 mt-1">10-15% variance</div>
          </div>
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="text-xl font-semibold text-gray-900">
              {varianceItems.filter(item => item.severity === 'medium').length}
            </div>
            <div className="text-sm text-gray-600 font-medium mt-1">Medium</div>
            <div className="text-xs text-gray-600 mt-1">5-10% variance</div>
          </div>
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="text-xl font-semibold text-gray-900">
              {varianceItems.filter(item => item.severity === 'low').length}
            </div>
            <div className="text-sm text-gray-600 font-medium mt-1">Low</div>
            <div className="text-xs text-gray-600 mt-1">{'<'} 5% variance</div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search items..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          <select
            value={selectedSeverity}
            onChange={(e) => setSelectedSeverity(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Severity Levels</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="pending">Pending Review</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      {/* Variance Items Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Item Code</th>
                <th>Item Name</th>
                <th>Location</th>
                <th>System Qty</th>
                <th>Physical Qty</th>
                <th>Variance</th>
                <th>Value Impact</th>
                <th>Severity</th>
                <th>Reason</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => (
                <tr key={item.id}>
                  <td className="font-medium text-gray-900">
                    {item.itemCode}
                  </td>
                  <td className="text-gray-900">
                    <div>{item.itemName}</div>
                    <div className="text-xs text-gray-500">{item.category}</div>
                  </td>
                  <td className="text-gray-600">
                    {item.location}
                  </td>
                  <td className="text-gray-900">
                    {item.systemQty} {item.uom}
                  </td>
                  <td className="font-semibold text-gray-900">
                    {item.physicalQty} {item.uom}
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      {item.variance > 0 ? (
                        <TrendingUp className="w-4 h-4 text-green-600" />
                      ) : (
                        <TrendingDown className="w-4 h-4 text-red-600" />
                      )}
                      <span className={`font-semibold ${item.variance > 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {item.variance > 0 ? '+' : ''}{item.variance} {item.uom}
                      </span>
                    </div>
                    <div className="text-xs text-gray-500">
                      ({item.variancePercent > 0 ? '+' : ''}{Number(item.variancePercent ?? 0).toFixed(1)}%)
                    </div>
                  </td>
                  <td>
                    <span className={`font-semibold ${item.varianceValue >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {currencySign(item.currency)}{Math.abs(item.varianceValue).toLocaleString()}
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getSeverityColor(item.severity)}`}>
                      <span className="capitalize">{item.severity}</span>
                    </span>
                  </td>
                  <td className="text-gray-700">{item.reason}</td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(item.status)}`}>
                      <span className="capitalize">{item.status}</span>
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <Button variant="outline" size="sm" onClick={() => router.push(`/inventory/adjustments/view/${item.adjustmentId}`)}>
                        <Edit />
                        <span className="text-gray-700">Open</span>
                      </Button>
                      {item.status === 'pending' && (
                        <>
                          <Button variant="outline" size="sm" onClick={() => handleApprove(item)} disabled={busy}>
                            <CheckCircle />
                            <span className="text-green-600">Approve &amp; Post</span>
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => handleReject(item)} disabled={busy}>
                            <MessageSquare />
                            <span className="text-gray-700">Reject</span>
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>
    </div>
  );
}
