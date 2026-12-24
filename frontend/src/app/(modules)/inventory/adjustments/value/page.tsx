'use client';

import { DataGrid } from '@/components/data-grid';
import React, { useState, useEffect } from 'react';
import { WarehouseOptions } from '@/components/ui/MasterOptions';
import { inventoryService } from '@/services/InventoryService';
import { Banknote, TrendingUp, TrendingDown, Package, Warehouse, Calendar, FileText, Search, Eye, BarChart3 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { currencySign, sharedCurrency } from '@/lib/currency';

interface ValueAdjustment {
  id: number;
  adjustmentNumber: string;
  date: string;
  warehouse: string;
  itemCode: string;
  itemName: string;
  category: string;
  quantity: number;
  currentUnitValue: number;
  adjustedUnitValue: number;
  valueChange: number;
  totalImpact: number;
  adjustmentType: 'increase' | 'decrease';
  reason: string;
  createdBy: string;
  status: 'draft' | 'approved' | 'rejected';
  priceReference?: string; currency?: string;
}

export default function ValueAdjustmentsPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWarehouse, setSelectedWarehouse] = useState('all');
  const [selectedType, setSelectedType] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');

  const [adjustments, setAdjustments] = useState<ValueAdjustment[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const records = await inventoryService.getStockAdjustments();
        if (!Array.isArray(records)) {
          setAdjustments([]);
          return;
        }
        // Value/revaluation adjustments only
        const mapped: ValueAdjustment[] = records
          .filter((r: any) => r?.adjustmentType === 'Revaluation')
          .map((r: any, idx: number) => {
            const line = Array.isArray(r?.lines) && (r.lines ?? []).length > 0 ? r.lines[0] : {};
            const totalImpact = Number(r?.totalAdjustmentValue ?? 0);
            const quantity = Number(line?.physicalQuantity ?? line?.systemQuantity ?? 0);
            // The line stores the value of the whole quantity; this screen shows it per unit.
            const perUnit = (total: unknown) => (quantity ? Number(total) / quantity : Number(total));
            const currentUnitValue = line?.systemValue != null ? perUnit(line.systemValue) : Number(line?.unitCost ?? 0);
            const adjustedUnitValue = line?.physicalValue != null ? perUnit(line.physicalValue) : Number(line?.adjustedUnitCost ?? currentUnitValue);
            const rawStatus = String(r?.status ?? '').toLowerCase();
            const status: ValueAdjustment['status'] =
              rawStatus === 'approved' ? 'approved' : rawStatus === 'rejected' ? 'rejected' : 'draft';
            return {
              id: r?.id ?? idx,
              adjustmentNumber: r?.adjustmentNumber ?? '',
              date: r?.adjustmentDate ? String(r.adjustmentDate).slice(0, 10) : '',
              warehouse: r?.warehouseName ?? r?.warehouseId ?? '',
              itemCode: line?.itemCode ?? '',
              itemName: line?.itemName ?? '',
              category: line?.category ?? '',
              quantity,
              currentUnitValue,
              adjustedUnitValue,
              valueChange: adjustedUnitValue - currentUnitValue,
              totalImpact,
              adjustmentType: totalImpact >= 0 ? 'increase' : 'decrease',
              reason: r?.reason ?? line?.adjustmentReason ?? '',
              createdBy: r?.approvedBy ?? '',
              status,
              priceReference: r?.remarks ?? undefined, currency: r?.currency,
            };
          });
        setAdjustments(mapped);
      } catch (error) {
        console.error('Failed to load value adjustments', error);
        setAdjustments([]);
      }
    };
    load();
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
  const totalIncreases = adjustments.filter(a => a.adjustmentType === 'increase').length;
  const totalDecreases = adjustments.filter(a => a.adjustmentType === 'decrease').length;
  const netValueImpact = adjustments.reduce((sum, a) => sum + (Number(a.totalImpact) || 0), 0);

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
            <span>Value Adjustments</span>
          </h1>
          <p className="text-gray-600 mt-1">Manage inventory value and price adjustments</p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Banknote className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalAdjustments}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Adjustments</div>
          <div className="text-xs text-gray-600 mt-1">All Time</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalIncreases}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Value Increases</div>
          <div className="text-xs text-gray-600 mt-1">Upward Adjustments</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingDown className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalDecreases}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Value Decreases</div>
          <div className="text-xs text-gray-600 mt-1">Downward Adjustments</div>
        </div>

        <div className={` ${netValueImpact >= 0 ? 'bg-primary-50 border-blue-200' : 'bg-orange-50 border-orange-200'} rounded-lg p-3 border`}>
          <div className="flex items-center justify-between mb-2">
            <BarChart3 className={`w-8 h-8 ${netValueImpact >= 0 ? 'text-blue-600' : 'text-orange-600'}`} />
            <span className={`text-xl font-semibold ${netValueImpact >= 0 ? 'text-blue-900' : 'text-orange-900'}`}>
              {currencySign(sharedCurrency(adjustments))}{Math.abs(netValueImpact / 1000).toFixed(1)}K
            </span>
          </div>
          <div className={`text-sm font-medium ${netValueImpact >= 0 ? 'text-blue-700' : 'text-orange-700'}`}>Net Impact</div>
          <div className={`text-xs ${netValueImpact >= 0 ? 'text-blue-600' : 'text-orange-600'} mt-1`}>
            {netValueImpact >= 0 ? 'Net Increase' : 'Net Decrease'}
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
                <th>Quantity</th>
                <th>Current Value</th>
                <th>Adjusted Value</th>
                <th>Total Impact</th>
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
                    {adj.priceReference && (
                      <div className="text-xs text-blue-600 mt-1">{adj.priceReference}</div>
                    )}
                  </td>
                  <td className="text-gray-900">
                    <div className="flex items-center space-x-1">
                      <Warehouse className="w-4 h-4 text-gray-400" />
                      <span>{adj.warehouse}</span>
                    </div>
                  </td>
                  <td className="text-gray-900">
                    <div className="flex items-center space-x-1">
                      <Package className="w-4 h-4 text-gray-400" />
                      <span className="font-medium">{adj.quantity} units</span>
                    </div>
                  </td>
                  <td className="text-gray-900">
                    {currencySign(adj.currency)}{(adj.currentUnitValue ?? 0).toLocaleString()}
                  </td>
                  <td className="text-gray-900">
                    <div className="flex flex-col">
                      <span className="font-medium">{currencySign(adj.currency)}{(adj.adjustedUnitValue ?? 0).toLocaleString()}</span>
                      <span className={`text-xs ${adj.adjustmentType === 'increase' ? 'text-green-600' : 'text-red-600'}`}>
                        ({adj.adjustmentType === 'increase' ? '+' : ''}{currencySign(adj.currency)}{(adj.valueChange ?? 0).toLocaleString()})
                      </span>
                    </div>
                  </td>
                  <td>
                    <div className={`flex items-center space-x-1 font-semibold ${adj.adjustmentType === 'increase' ? 'text-green-600' : 'text-red-600'}`}>
                      {adj.adjustmentType === 'increase' ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                      <span>{currencySign(adj.currency)}{Math.abs((Number(adj.totalImpact) || 0) / 1000).toFixed(1)}K</span>
                    </div>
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
                    <button onClick={() => router.push(`/inventory/adjustments/view/${adj.id}`)} className="text-blue-600 hover:text-blue-800 flex items-center space-x-1">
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
            <Banknote className="w-5 h-5 text-gray-400 mb-2" />
            <p className="text-gray-500">No value adjustments found matching your filters</p>
          </div>
        )}
      </div>
    </div>
  );
}
