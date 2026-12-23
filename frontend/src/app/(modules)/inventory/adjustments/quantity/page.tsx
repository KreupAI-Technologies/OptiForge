'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { WarehouseOptions } from '@/components/ui/MasterOptions';
import { inventoryService, AdjustmentReason } from '@/services/InventoryService';
import {
  TrendingUp,
  TrendingDown,
  Package,
  Warehouse,
  Calendar,
  User,
  FileText,
  Search,
  Filter,
  Download,
  Eye,
  BarChart3,
  AlertCircle
} from 'lucide-react';
import { exportToCsv } from '@/lib/export';

interface QuantityAdjustment {
  id: number;
  adjustmentNumber: string;
  date: string;
  warehouse: string;
  itemCode: string;
  itemName: string;
  category: string;
  currentQty: number;
  adjustedQty: number;
  adjustment: number;
  adjustmentType: 'increase' | 'decrease';
  unitValue: number;
  valueImpact: number;
  reason: string;
  createdBy: string;
  status: 'draft' | 'approved' | 'rejected';
  batchNumber?: string;
}

export default function QuantityAdjustmentsPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWarehouse, setSelectedWarehouse] = useState('all');
  const [selectedType, setSelectedType] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [reasons, setReasons] = useState<AdjustmentReason[]>([]);
  const [submittingId, setSubmittingId] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const list = await inventoryService.getAdjustmentReasons({ status: 'Active' });
        setReasons(Array.isArray(list) ? list : []);
      } catch (e) {
        console.error('Failed to load adjustment reasons', e);
        setReasons([]);
      }
    })();
  }, []);

  // Resolve a fetched reason code by (case-insensitive) name; fall back to the raw name.
  const resolveReasonCode = (name: string): string => {
    if (!reasons || reasons.length === 0) return name;
    const match = reasons.find(
      (r) => r.name?.toLowerCase() === name?.toLowerCase() || r.code?.toLowerCase() === name?.toLowerCase()
    );
    return match?.code ?? name;
  };

  // Create a real stock adjustment for a single quantity-adjustment row.
  const handleCreateAdjustment = async (adj: QuantityAdjustment) => {
    if (submittingId !== null) return;
    setSubmittingId(adj.id);
    try {
      const payload = {
        adjustmentType: 'Physical Inventory' as const,
        adjustmentDate: adj.date || new Date().toISOString().split('T')[0],
        warehouseId: adj.warehouse,
        reason: resolveReasonCode(adj.reason),
        remarks: adj.batchNumber ? `Batch: ${adj.batchNumber}` : '',
        lines: [
          {
            lineNumber: 1,
            itemId: adj.itemCode,
            itemCode: adj.itemCode,
            itemName: adj.itemName,
            systemQuantity: adj.currentQty,
            physicalQuantity: adj.adjustedQty,
            uom: '',
            adjustmentReason: resolveReasonCode(adj.reason),
            remarks: adj.batchNumber ? `Batch: ${adj.batchNumber}` : '',
          },
        ],
      };
      await inventoryService.createStockAdjustment(payload);
      await loadAdjustments();
    } catch (e) {
      console.error('Failed to create stock adjustment', e);
      alert('Failed to create stock adjustment. Please try again.');
    } finally {
      setSubmittingId(null);
    }
  };

  const [adjustments, setAdjustments] = useState<QuantityAdjustment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadAdjustments = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const raw = (await inventoryService.getStockAdjustments()) as any[];
      const statusMap: Record<string, QuantityAdjustment['status']> = {
        Draft: 'draft', DRAFT: 'draft',
        Approved: 'approved', APPROVED: 'approved', Posted: 'approved',
        Rejected: 'rejected', REJECTED: 'rejected',
      };
      const toDate = (d: any): string => (d ? String(d).split('T')[0] : '');
      // Flatten each adjustment's lines into one row per item.
      const rows: QuantityAdjustment[] = [];
      let seq = 0;
      for (const a of raw) {
        const lines: any[] = Array.isArray(a.lines) ? a.lines : Array.isArray(a.items) ? a.items : [];
        const header = {
          adjustmentNumber: a.adjustmentNumber ?? '',
          date: toDate(a.adjustmentDate),
          warehouse: a.warehouseName ?? a.warehouseId ?? '-',
          createdBy: a.createdByName ?? a.createdBy ?? '-',
          status: statusMap[a.status] ?? 'draft',
          reason: a.referenceType ?? '-',
        };
        if (lines.length === 0) continue;
        for (const l of lines) {
          const current = Number(l.systemQuantity ?? l.currentQuantity ?? 0);
          const adjusted = Number(l.physicalQuantity ?? l.adjustedQuantity ?? 0);
          const adjustment = Number(l.adjustmentQuantity ?? l.difference ?? adjusted - current);
          const unitValue = Number(l.unitValue ?? l.unitCost ?? 0);
          const valueImpact = Number(l.costImpact ?? l.adjustmentValue ?? adjustment * unitValue);
          rows.push({
            id: ++seq,
            adjustmentNumber: header.adjustmentNumber,
            date: header.date,
            warehouse: header.warehouse,
            itemCode: l.itemCode ?? '',
            itemName: l.itemName ?? '',
            category: l.category ?? '-',
            currentQty: current,
            adjustedQty: adjusted,
            adjustment,
            adjustmentType: adjustment < 0 ? 'decrease' : 'increase',
            unitValue,
            valueImpact,
            reason: l.adjustmentReason ?? header.reason,
            createdBy: header.createdBy,
            status: header.status,
            batchNumber: l.batchNumber ?? l.batchNo ?? undefined,
          });
        }
      }
      setAdjustments(rows);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load quantity adjustments');
      setAdjustments([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAdjustments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'rejected':
        return 'text-red-600 bg-red-50 border-red-200';
      case 'draft':
        return 'text-gray-600 bg-gray-50 border-gray-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const totalAdjustments = adjustments.length;
  const totalIncreases = adjustments.filter(a => a.adjustmentType === 'increase').reduce((sum, a) => sum + (Number(a.adjustment) || 0), 0);
  const totalDecreases = adjustments.filter(a => a.adjustmentType === 'decrease').reduce((sum, a) => sum + Math.abs(a.adjustment), 0);
  const netValueImpact = adjustments.reduce((sum, a) => sum + (Number(a.valueImpact) || 0), 0);

  const filteredAdjustments = adjustments.filter(adj => {
    const matchesSearch = (adj.adjustmentNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (adj.itemName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (adj.itemCode ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesWarehouse = selectedWarehouse === 'all' || (adj.warehouse ?? '').toLowerCase().includes(selectedWarehouse.toLowerCase());
    const matchesType = selectedType === 'all' || adj.adjustmentType === selectedType;
    const matchesStatus = selectedStatus === 'all' || adj.status === selectedStatus;
    
    return matchesSearch && matchesWarehouse && matchesType && matchesStatus;
  });

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Quantity Adjustments</span>
          </h1>
          <p className="text-gray-600 mt-1">Track inventory quantity adjustments and variances</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button variant="outline" onClick={() => exportToCsv('quantity-adjustments', filteredAdjustments)}>
            <Download />
            <span>Export</span>
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading quantity adjustments…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && adjustments.length === 0 && (
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No quantity adjustments found.
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Package className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalAdjustments}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Adjustments</div>
          <div className="text-xs text-gray-600 mt-1">All Time</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">+{totalIncreases}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Increases</div>
          <div className="text-xs text-gray-600 mt-1">Units Added</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingDown className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">-{totalDecreases}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Decreases</div>
          <div className="text-xs text-gray-600 mt-1">Units Removed</div>
        </div>

        <div className={` ${netValueImpact >= 0 ? 'bg-primary-50 border-purple-200' : 'bg-orange-50 border-orange-200'} rounded-lg p-3 border`}>
          <div className="flex items-center justify-between mb-2">
            <BarChart3 className={`w-8 h-8 ${netValueImpact >= 0 ? 'text-purple-600' : 'text-orange-600'}`} />
            <span className={`text-xl font-semibold ${netValueImpact >= 0 ? 'text-purple-900' : 'text-orange-900'}`}>
              ₹{Math.abs(netValueImpact / 100000).toFixed(1)}L
            </span>
          </div>
          <div className={`text-sm font-medium ${netValueImpact >= 0 ? 'text-purple-700' : 'text-orange-700'}`}>Net Value Impact</div>
          <div className={`text-xs ${netValueImpact >= 0 ? 'text-purple-600' : 'text-orange-600'} mt-1`}>
            {netValueImpact >= 0 ? 'Increase' : 'Decrease'}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search adjustments..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          <select
            value={selectedWarehouse}
            onChange={(e) => setSelectedWarehouse(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Warehouses</option>
            <WarehouseOptions valueKey="name" />
          </select>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Types</option>
            <option value="increase">Increases Only</option>
            <option value="decrease">Decreases Only</option>
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="draft">Draft</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      {/* Adjustments Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Adjustment #</th>
                <th>Date</th>
                <th>Item Details</th>
                <th>Warehouse</th>
                <th>Current Qty</th>
                <th>Adjusted Qty</th>
                <th>Adjustment</th>
                <th>Value Impact</th>
                <th>Reason</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredAdjustments.map((adj) => (
                <tr key={adj.id}>
                  <td className="font-medium text-gray-900">
                    {adj.adjustmentNumber}
                  </td>
                  <td className="text-gray-600">
                    <div className="flex items-center space-x-1">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      <span>{adj.date}</span>
                    </div>
                  </td>
                  <td className="text-gray-900">
                    <div className="font-medium">{adj.itemName}</div>
                    <div className="text-xs text-gray-500">{adj.itemCode}</div>
                    {adj.batchNumber && (
                      <div className="text-xs text-blue-600 mt-1">Batch: {adj.batchNumber}</div>
                    )}
                  </td>
                  <td className="text-gray-900">
                    <div className="flex items-center space-x-1">
                      <Warehouse className="w-4 h-4 text-gray-400" />
                      <span>{adj.warehouse}</span>
                    </div>
                  </td>
                  <td className="text-gray-900 font-medium">
                    {adj.currentQty}
                  </td>
                  <td className="text-gray-900 font-medium">
                    {adj.adjustedQty}
                  </td>
                  <td>
                    <div className={`flex items-center space-x-1 font-semibold ${adj.adjustmentType === 'increase' ? 'text-green-600' : 'text-red-600'}`}>
                      {adj.adjustmentType === 'increase' ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                      <span>{adj.adjustment >= 0 ? '+' : ''}{adj.adjustment}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`font-medium ${adj.valueImpact >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      ₹{Math.abs((Number(adj.valueImpact) || 0) / 1000).toFixed(1)}K
                    </span>
                  </td>
                  <td className="text-gray-900">
                    <div className="flex items-center space-x-1">
                      <FileText className="w-4 h-4 text-gray-400" />
                      <span>{adj.reason}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(adj.status)}`}>
                      {(adj.status ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <button
                      onClick={() => handleCreateAdjustment(adj)}
                      disabled={submittingId === adj.id}
                      className="text-blue-600 hover:text-blue-800 flex items-center space-x-1 disabled:opacity-50"
                    >
                      <Eye className="w-4 h-4" />
                      <span>View</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {filteredAdjustments.length === 0 && (
          <div className="text-center py-6">
            <Package className="w-5 h-5 text-gray-400 mb-2" />
            <p className="text-gray-500">No quantity adjustments found matching your filters</p>
          </div>
        )}
      </div>
    </div>
  );
}
