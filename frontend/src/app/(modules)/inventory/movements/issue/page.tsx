'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { WarehouseOptions } from '@/components/ui/MasterOptions';
import {
  PackageMinus,
  Factory,
  Calendar,
  User,
  Package,
  MapPin,
  Search,
  Filter,
  Download,
  Eye,
  CheckCircle,
  Clock,
  AlertCircle
} from 'lucide-react';
import { stockEntryService, StockEntryType } from '@/services/stock-entry.service';
import { exportToCsv } from '@/lib/export';
import { useRouter } from 'next/navigation';
import { isToday } from '@/lib/local-day';

interface Issue {
  id: number;
  issueNumber: string;
  issueDate: string;
  issueType: 'production' | 'sales' | 'transfer' | 'project' | 'maintenance';
  destinationDocument: string;
  warehouse: string;
  issuedTo: string;
  issuedBy: string;
  itemCount: number;
  totalQuantity: number;
  status: 'pending' | 'partially-issued' | 'completed' | 'cancelled';
  priority: 'normal' | 'high' | 'urgent';
  expectedDate?: string;
}

export default function InventoryIssuePage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedWarehouse, setSelectedWarehouse] = useState('all');

  const [issues, setIssues] = useState<Issue[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        // Issues on this page are outbound stock entries. Fetch the raw
        // StockEntry ORM shape (ISSUE type) and map onto the Issue model.
        const raw = (await stockEntryService.getAllStockEntries({
          entryType: StockEntryType.ISSUE,
        })) as any[];
        const dateOnly = (v: any) => (v ? String(v).slice(0, 10) : '');
        const refToType: Record<string, Issue['issueType']> = {
          WORK_ORDER: 'production',
          SALES_ORDER: 'sales',
          STOCK_TRANSFER: 'transfer',
          PROJECT: 'project',
          MAINTENANCE: 'maintenance',
        };
        const statusMap: Record<string, Issue['status']> = {
          DRAFT: 'pending',
          SUBMITTED: 'pending',
          PENDING_POST: 'partially-issued',
          POSTED: 'completed',
          CANCELLED: 'cancelled',
        };
        const mapped: Issue[] = (raw || []).map((e, index) => {
          const refType = String(e.referenceType ?? '').toUpperCase();
          return {
            id: e.id ?? index + 1,
            issueNumber: e.entryNumber ?? '',
            issueDate: dateOnly(e.entryDate),
            issueType: refToType[refType] ?? 'production',
            destinationDocument: e.referenceNumber ?? '',
            warehouse: e.warehouseName ?? e.warehouseId ?? '',
            issuedTo: e.customerName ?? e.referenceNumber ?? '',
            issuedBy: e.createdByName ?? e.createdBy ?? '',
            itemCount: Number(e.totalItems ?? (Array.isArray(e.items) ? e.items.length : 0)),
            totalQuantity: Number(e.totalQuantity ?? 0),
            status: statusMap[String(e.status ?? '').toUpperCase()] ?? 'pending',
            priority: 'normal',
            expectedDate: e.postingDate ? dateOnly(e.postingDate) : undefined,
          };
        });
        if (!cancelled) setIssues(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load issues');
          setIssues([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'partially-issued':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'pending':
        return 'text-blue-600 bg-blue-50 border-blue-200';
      case 'cancelled':
        return 'text-red-600 bg-red-50 border-red-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'production':
        return 'text-blue-600 bg-blue-50 border-blue-200';
      case 'sales':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'transfer':
        return 'text-purple-600 bg-purple-50 border-purple-200';
      case 'project':
        return 'text-orange-600 bg-orange-50 border-orange-200';
      case 'maintenance':
        return 'text-cyan-600 bg-cyan-50 border-cyan-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent':
        return 'text-red-600 bg-red-50 border-red-200';
      case 'high':
        return 'text-orange-600 bg-orange-50 border-orange-200';
      case 'normal':
        return 'text-blue-600 bg-blue-50 border-blue-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const totalIssues = issues.length;
  const pendingIssues = issues.filter(i => i.status === 'pending').length;
  const completedToday = issues.filter(i => i.status === 'completed' && isToday(i.issueDate)).length;
  const urgentIssues = issues.filter(i => i.priority === 'urgent' && i.status !== 'completed').length;

  const filteredIssues = issues.filter(issue => {
    const matchesSearch = (issue.issueNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (issue.destinationDocument ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (issue.issuedTo ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = selectedType === 'all' || issue.issueType === selectedType;
    const matchesStatus = selectedStatus === 'all' || issue.status === selectedStatus;
    const matchesWarehouse = selectedWarehouse === 'all' || (issue.warehouse ?? '').toLowerCase().includes(selectedWarehouse.toLowerCase());
    
    return matchesSearch && matchesType && matchesStatus && matchesWarehouse;
  });

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Inventory Issues</span>
          </h1>
          <p className="text-gray-600 mt-1">Track and manage outgoing stock issues</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button variant="outline" onClick={() => exportToCsv('material-issues', filteredIssues)}>
            <Download />
            <span>Export</span>
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading issues…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <PackageMinus className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalIssues}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Issues</div>
          <div className="text-xs text-gray-600 mt-1">This Month</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Clock className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{pendingIssues}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Pending Issue</div>
          <div className="text-xs text-gray-600 mt-1">Awaiting Processing</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{completedToday}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Completed Today</div>
          <div className="text-xs text-gray-600 mt-1">Issues Processed</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <AlertCircle className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{urgentIssues}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Urgent</div>
          <div className="text-xs text-gray-600 mt-1">High Priority</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search issues..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Types</option>
            <option value="production">Production</option>
            <option value="sales">Sales</option>
            <option value="transfer">Transfer</option>
            <option value="project">Project</option>
            <option value="maintenance">Maintenance</option>
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="pending">Pending</option>
            <option value="partially-issued">Partially Issued</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select
            value={selectedWarehouse}
            onChange={(e) => setSelectedWarehouse(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Warehouses</option>
            <WarehouseOptions valueKey="name" />
          </select>
        </div>
      </div>

      {/* Issues Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Issue #</th>
                <th>Date</th>
                <th>Type</th>
                <th>Destination Doc</th>
                <th>Warehouse</th>
                <th>Issued To</th>
                <th>Items/Quantity</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredIssues.map((issue) => (
                <tr key={issue.id}>
                  <td className="font-medium text-gray-900">
                    {issue.issueNumber}
                  </td>
                  <td className="text-gray-600">
                    <div className="flex items-center space-x-1">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      <span>{issue.issueDate}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getTypeColor(issue.issueType)}`}>
                      {(issue.issueType ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td className="text-gray-900 font-medium">
                    {issue.destinationDocument}
                  </td>
                  <td className="text-gray-900">
                    <div className="flex items-center space-x-1">
                      <MapPin className="w-4 h-4 text-gray-400" />
                      <span>{issue.warehouse}</span>
                    </div>
                  </td>
                  <td className="text-gray-900">
                    <div className="flex items-center space-x-1">
                      <Factory className="w-4 h-4 text-gray-400" />
                      <span>{issue.issuedTo}</span>
                    </div>
                  </td>
                  <td className="text-gray-900">
                    <div className="flex items-center space-x-1">
                      <Package className="w-4 h-4 text-gray-400" />
                      <div>
                        <div className="font-medium">{issue.itemCount} items</div>
                        <div className="text-xs text-gray-500">{issue.totalQuantity} units</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border flex items-center space-x-1 w-fit ${getPriorityColor(issue.priority)}`}>
                      {issue.priority === 'urgent' && <AlertCircle className="w-3 h-3" />}
                      <span className="capitalize">{issue.priority}</span>
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(issue.status)}`}>
                      {(issue.status ?? '').replace('-', ' ').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <button onClick={() => router.push(`/inventory/movements/view/${issue.id}`)} className="text-blue-600 hover:text-blue-800 flex items-center space-x-1">
                      <Eye className="w-4 h-4" />
                      <span>View</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {filteredIssues.length === 0 && (
          <div className="text-center py-6">
            <PackageMinus className="w-5 h-5 text-gray-400 mb-2" />
            <p className="text-gray-500">No issues found matching your filters</p>
          </div>
        )}
      </div>
    </div>
  );
}
