'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { WarehouseOptions } from '@/components/ui/MasterOptions';
import { inventoryService } from '@/services/InventoryService';
import {
  AlertTriangle,
  Trash2,
  Package,
  Warehouse,
  Calendar,
  User,
  FileText,
  Search,
  Filter,
  Download,
  Eye,
  TrendingDown,
  BarChart3
} from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { useRouter } from 'next/navigation';

interface WriteOff {
  id: number;
  writeOffNumber: string;
  date: string;
  warehouse: string;
  itemCode: string;
  itemName: string;
  category: string;
  quantity: number;
  unitValue: number;
  totalValue: number;
  reason: 'damaged' | 'obsolete' | 'expired' | 'lost' | 'other';
  reasonDetails: string;
  createdBy: string;
  status: 'draft' | 'pending-approval' | 'approved' | 'rejected';
  approvedBy?: string;
  approvedDate?: string;
  batchNumber?: string;
}

export default function WriteOffsPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWarehouse, setSelectedWarehouse] = useState('all');
  const [selectedReason, setSelectedReason] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');

  const [writeOffs, setWriteOffs] = useState<WriteOff[]>([]);

  useEffect(() => {
    const mapReason = (raw: string): WriteOff['reason'] => {
      const r = (raw || '').toLowerCase();
      if (r.includes('damage')) return 'damaged';
      if (r.includes('obsolete')) return 'obsolete';
      if (r.includes('expire')) return 'expired';
      if (r.includes('lost') || r.includes('theft')) return 'lost';
      return 'other';
    };
    const mapStatus = (raw: string): WriteOff['status'] => {
      const s = (raw || '').toLowerCase();
      if (s === 'approved') return 'approved';
      if (s === 'rejected') return 'rejected';
      if (s === 'draft') return 'draft';
      return 'pending-approval';
    };
    const load = async () => {
      try {
        const records = await inventoryService.getStockAdjustments();
        if (!Array.isArray(records)) {
          setWriteOffs([]);
          return;
        }
        // Write-off adjustments only
        const mapped: WriteOff[] = records
          .filter((r: any) => r?.adjustmentType === 'Write Off')
          .map((r: any, idx: number) => {
            const line = Array.isArray(r?.lines) && (r.lines ?? []).length > 0 ? r.lines[0] : {};
            const systemQty = Number(line?.systemQuantity ?? 0);
            const physicalQty = Number(line?.physicalQuantity ?? 0);
            const quantity = Math.abs(systemQty - physicalQty) || systemQty;
            const totalValue = Math.abs(Number(r?.totalAdjustmentValue ?? r?.negativeAdjustmentValue ?? 0));
            const unitValue = quantity > 0 ? totalValue / quantity : Number(line?.unitCost ?? 0);
            return {
              id: r?.id ?? idx,
              writeOffNumber: r?.adjustmentNumber ?? '',
              date: r?.adjustmentDate ? String(r.adjustmentDate).slice(0, 10) : '',
              warehouse: r?.warehouseName ?? r?.warehouseId ?? '',
              itemCode: line?.itemCode ?? '',
              itemName: line?.itemName ?? '',
              category: line?.category ?? '',
              quantity,
              unitValue,
              totalValue,
              reason: mapReason(r?.reason ?? line?.adjustmentReason ?? ''),
              reasonDetails: r?.remarks ?? line?.remarks ?? r?.reason ?? '',
              createdBy: r?.approvedBy ?? '',
              status: mapStatus(r?.status ?? ''),
              approvedBy: r?.approvedBy ?? undefined,
              approvedDate: r?.approvedAt ? String(r.approvedAt).slice(0, 10) : undefined,
              batchNumber: line?.batchNumber ?? undefined,
            };
          });
        setWriteOffs(mapped);
      } catch (error) {
        console.error('Failed to load write-offs', error);
        setWriteOffs([]);
      }
    };
    load();
  }, []);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'pending-approval':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'rejected':
        return 'text-red-600 bg-red-50 border-red-200';
      case 'draft':
        return 'text-gray-600 bg-gray-50 border-gray-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getReasonColor = (reason: string) => {
    switch (reason) {
      case 'damaged':
        return 'text-red-600 bg-red-50 border-red-200';
      case 'obsolete':
        return 'text-orange-600 bg-orange-50 border-orange-200';
      case 'expired':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'lost':
        return 'text-purple-600 bg-purple-50 border-purple-200';
      case 'other':
        return 'text-gray-600 bg-gray-50 border-gray-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const totalWriteOffs = writeOffs.length;
  const pendingApproval = writeOffs.filter(w => w.status === 'pending-approval').length;
  const totalValue = writeOffs.reduce((sum, w) => sum + (Number(w.totalValue) || 0), 0);
  const approvedThisMonth = writeOffs.filter(w => w.status === 'approved').length;

  const filteredWriteOffs = writeOffs.filter(wo => {
    const matchesSearch = (wo.writeOffNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (wo.itemName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (wo.itemCode ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesWarehouse = selectedWarehouse === 'all' || (wo.warehouse ?? '').toLowerCase().includes(selectedWarehouse.toLowerCase());
    const matchesReason = selectedReason === 'all' || wo.reason === selectedReason;
    const matchesStatus = selectedStatus === 'all' || wo.status === selectedStatus;
    
    return matchesSearch && matchesWarehouse && matchesReason && matchesStatus;
  });

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Inventory Write-Offs</span>
          </h1>
          <p className="text-gray-600 mt-1">Manage inventory write-offs and disposals</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button variant="outline" onClick={() => exportToCsv('write-offs', filteredWriteOffs)}>
            <Download />
            <span>Export</span>
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Trash2 className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalWriteOffs}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Write-Offs</div>
          <div className="text-xs text-gray-600 mt-1">This Month</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <AlertTriangle className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{pendingApproval}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Pending Approval</div>
          <div className="text-xs text-gray-600 mt-1">Awaiting Review</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingDown className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">₹{(totalValue / 100000).toFixed(1)}L</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Value Loss</div>
          <div className="text-xs text-gray-600 mt-1">All Write-Offs</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <BarChart3 className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{approvedThisMonth}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Approved</div>
          <div className="text-xs text-gray-600 mt-1">This Month</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search write-offs..."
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
            value={selectedReason}
            onChange={(e) => setSelectedReason(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Reasons</option>
            <option value="damaged">Damaged</option>
            <option value="obsolete">Obsolete</option>
            <option value="expired">Expired</option>
            <option value="lost">Lost/Theft</option>
            <option value="other">Other</option>
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="draft">Draft</option>
            <option value="pending-approval">Pending Approval</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      {/* Write-Offs Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Write-Off #</th>
                <th>Date</th>
                <th>Item Details</th>
                <th>Warehouse</th>
                <th>Quantity</th>
                <th>Total Value</th>
                <th>Reason</th>
                <th>Reason Details</th>
                <th>Created By</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredWriteOffs.map((wo) => (
                <tr key={wo.id}>
                  <td className="font-medium text-gray-900">
                    {wo.writeOffNumber}
                  </td>
                  <td className="text-gray-600">
                    <div className="flex items-center space-x-1">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      <span>{wo.date}</span>
                    </div>
                  </td>
                  <td className="text-gray-900">
                    <div className="font-medium">{wo.itemName}</div>
                    <div className="text-xs text-gray-500">{wo.itemCode}</div>
                    {wo.batchNumber && (
                      <div className="text-xs text-blue-600 mt-1">Batch: {wo.batchNumber}</div>
                    )}
                  </td>
                  <td className="text-gray-900">
                    <div className="flex items-center space-x-1">
                      <Warehouse className="w-4 h-4 text-gray-400" />
                      <span>{wo.warehouse}</span>
                    </div>
                  </td>
                  <td className="text-gray-900">
                    <div className="flex items-center space-x-1">
                      <Package className="w-4 h-4 text-gray-400" />
                      <span className="font-medium">{wo.quantity}</span>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1 text-red-600 font-semibold">
                      <TrendingDown className="w-4 h-4" />
                      <span>₹{((Number(wo.totalValue) || 0) / 1000).toFixed(1)}K</span>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getReasonColor(wo.reason)}`}>
                      {(wo.reason ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td className="text-gray-900 max-w-xs">
                    <div className="flex items-start space-x-1">
                      <FileText className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
                      <span className="line-clamp-2">{wo.reasonDetails}</span>
                    </div>
                  </td>
                  <td className="text-gray-900">
                    <div className="flex items-center space-x-1">
                      <User className="w-4 h-4 text-gray-400" />
                      <span>{wo.createdBy}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(wo.status)}`}>
                      {(wo.status ?? '').replace('-', ' ').toUpperCase()}
                    </span>
                    {wo.approvedBy && (
                      <div className="text-xs text-gray-500 mt-1">
                        By {wo.approvedBy}
                      </div>
                    )}
                  </td>
                  <td>
                    <button onClick={() => router.push(`/inventory/adjustments/view/${wo.id}`)} className="text-blue-600 hover:text-blue-800 flex items-center space-x-1">
                      <Eye className="w-4 h-4" />
                      <span>View</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {filteredWriteOffs.length === 0 && (
          <div className="text-center py-6">
            <Trash2 className="w-5 h-5 text-gray-400 mb-2" />
            <p className="text-gray-500">No write-offs found matching your filters</p>
          </div>
        )}
      </div>
    </div>
  );
}
