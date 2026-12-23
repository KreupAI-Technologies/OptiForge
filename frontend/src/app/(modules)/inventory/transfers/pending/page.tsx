'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Clock,
  CheckCircle,
  XCircle,
  Eye,
  TruckIcon,
  Package,
  MapPin,
  User,
  Calendar,
  Search,
  Filter,
  Download,
  AlertCircle
} from 'lucide-react';
import { stockTransferService } from '@/services/stock-transfer.service';
import { exportToCsv } from '@/lib/export';

interface PendingTransfer {
  id: string;
  transferNumber: string;
  fromWarehouse: string;
  toWarehouse: string;
  requestedBy: string;
  requestDate: string;
  itemCount: number;
  totalQuantity: number;
  status: 'pending-approval' | 'approved' | 'in-transit' | 'ready-to-ship';
  priority: 'normal' | 'urgent';
  approver: string;
}

export default function PendingTransfersPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');

  const [pendingTransfers, setPendingTransfers] = useState<PendingTransfer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Approve / reject action state
  const [actionId, setActionId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PendingTransfer | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  const refreshTransfers = React.useCallback(async () => {
    const raw = (await stockTransferService.getAllTransfers()) as any[];
    const dateOnly = (v: any) => (v ? String(v).slice(0, 10) : '');
    const statusMap: Record<string, PendingTransfer['status']> = {
      DRAFT: 'pending-approval',
      SUBMITTED: 'pending-approval',
      APPROVED: 'approved',
      DISPATCHED: 'ready-to-ship',
      IN_TRANSIT: 'in-transit',
    };
    const mapped: PendingTransfer[] = (raw || [])
      .filter((t) => statusMap[String(t?.status ?? '').toUpperCase().replace(/\s+/g, '_')])
      .map((t, index) => {
        const s = String(t.status ?? '').toUpperCase().replace(/\s+/g, '_');
        const prio = String(t.priority ?? '').toUpperCase();
        return {
          id: String(t.id ?? index + 1),
          transferNumber: t.transferNumber ?? '',
          fromWarehouse: t.sourceWarehouseName ?? t.fromWarehouseName ?? t.sourceWarehouseId ?? t.fromWarehouseId ?? '',
          toWarehouse: t.targetWarehouseName ?? t.toWarehouseName ?? t.targetWarehouseId ?? t.toWarehouseId ?? '',
          requestedBy: t.requestedByName ?? t.requestedBy ?? '',
          requestDate: dateOnly(t.requestDate ?? t.transferDate),
          itemCount: Number(t.totalItems ?? (Array.isArray(t.items) || Array.isArray(t.lines) ? (t.items?.length ?? t.lines?.length) : 0)),
          totalQuantity: Number(t.totalRequestedQuantity ?? 0),
          status: statusMap[s] ?? 'pending-approval',
          priority: prio === 'HIGH' || prio === 'URGENT' ? 'urgent' : 'normal',
          approver: t.approvedByName ?? t.approvedBy ?? '',
        };
      });
    setPendingTransfers(mapped);
  }, []);

  const handleApprove = async (transfer: PendingTransfer) => {
    setActionError(null);
    setActionSuccess(null);
    setActionId(transfer.id);
    try {
      await stockTransferService.approveTransfer(transfer.id);
      setActionSuccess(`Transfer ${transfer.transferNumber} approved.`);
      await refreshTransfers();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to approve transfer');
    } finally {
      setActionId(null);
    }
  };

  const openReject = (transfer: PendingTransfer) => {
    setActionError(null);
    setActionSuccess(null);
    setRejectReason('');
    setRejectTarget(transfer);
  };

  const submitReject = async () => {
    if (!rejectTarget) return;
    setRejectSubmitting(true);
    setActionError(null);
    try {
      await stockTransferService.rejectTransfer(rejectTarget.id, rejectReason.trim() || undefined);
      setActionSuccess(`Transfer ${rejectTarget.transferNumber} rejected.`);
      setRejectTarget(null);
      setRejectReason('');
      await refreshTransfers();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to reject transfer');
    } finally {
      setRejectSubmitting(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        // Backend returns the raw StockTransfer ORM shape. Keep only the
        // active (not completed/cancelled/rejected) transfers and map the
        // backend status enum to this page's status union.
        if (!cancelled) await refreshTransfers();
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load pending transfers');
          setPendingTransfers([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [refreshTransfers]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending-approval':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'approved':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'ready-to-ship':
        return 'text-blue-600 bg-blue-50 border-blue-200';
      case 'in-transit':
        return 'text-purple-600 bg-purple-50 border-purple-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending-approval':
        return <Clock className="w-4 h-4" />;
      case 'approved':
        return <CheckCircle className="w-4 h-4" />;
      case 'ready-to-ship':
        return <Package className="w-4 h-4" />;
      case 'in-transit':
        return <TruckIcon className="w-4 h-4" />;
      default:
        return null;
    }
  };

  const getPriorityColor = (priority: string) => {
    return priority === 'urgent'
      ? 'text-red-600 bg-red-50 border-red-200'
      : 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const totalTransfers = pendingTransfers.length;
  const pendingApproval = pendingTransfers.filter(t => t.status === 'pending-approval').length;
  const inTransit = pendingTransfers.filter(t => t.status === 'in-transit').length;
  const approved = pendingTransfers.filter(t => t.status === 'approved').length;

  const filteredTransfers = pendingTransfers.filter(transfer => {
    const matchesSearch = (transfer.transferNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (transfer.fromWarehouse ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (transfer.toWarehouse ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = selectedStatus === 'all' || transfer.status === selectedStatus;
    
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Pending Transfers</span>
          </h1>
          <p className="text-gray-600 mt-1">Monitor and manage active stock transfers</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button variant="outline" onClick={() => exportToCsv('pending-transfers', filteredTransfers)}>
            <Download />
            <span>Export</span>
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading pending transfers…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {actionSuccess && (
        <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
          <CheckCircle className="h-4 w-4" />
          {actionSuccess}
        </div>
      )}
      {actionError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {actionError}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TruckIcon className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalTransfers}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Pending</div>
          <div className="text-xs text-gray-600 mt-1">Active Transfers</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Clock className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{pendingApproval}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Pending Approval</div>
          <div className="text-xs text-gray-600 mt-1">Awaiting Review</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{approved}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Approved</div>
          <div className="text-xs text-gray-600 mt-1">Ready to Process</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TruckIcon className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{inTransit}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">In Transit</div>
          <div className="text-xs text-gray-600 mt-1">On the Move</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search transfers..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="pending-approval">Pending Approval</option>
            <option value="approved">Approved</option>
            <option value="ready-to-ship">Ready to Ship</option>
            <option value="in-transit">In Transit</option>
          </select>
        </div>
      </div>

      {/* Pending Transfers Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Transfer #</th>
                <th>From → To</th>
                <th>Requested By</th>
                <th>Date</th>
                <th>Items</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Approver</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredTransfers.map((transfer) => (
                <tr key={transfer.id}>
                  <td className="font-medium text-gray-900">
                    {transfer.transferNumber}
                  </td>
                  <td className="text-gray-900">
                    <div className="flex items-center space-x-2">
                      <div>
                        <div className="font-medium">{transfer.fromWarehouse}</div>
                        <div className="text-xs text-gray-500">↓</div>
                        <div className="font-medium">{transfer.toWarehouse}</div>
                      </div>
                    </div>
                  </td>
                  <td className="text-gray-900">
                    <div className="flex items-center space-x-2">
                      <User className="w-4 h-4 text-gray-400" />
                      <span>{transfer.requestedBy}</span>
                    </div>
                  </td>
                  <td className="text-gray-600">
                    <div className="flex items-center space-x-1">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      <span>{transfer.requestDate}</span>
                    </div>
                  </td>
                  <td className="text-gray-900">
                    <div className="flex items-center space-x-2">
                      <Package className="w-4 h-4 text-gray-400" />
                      <span>{transfer.itemCount} items</span>
                    </div>
                    <div className="text-xs text-gray-500">{transfer.totalQuantity} units</div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getPriorityColor(transfer.priority)}`}>
                      <span className="capitalize">{transfer.priority}</span>
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border flex items-center space-x-1 w-fit ${getStatusColor(transfer.status)}`}>
                      {getStatusIcon(transfer.status)}
                      <span className="capitalize">{(transfer.status ?? '').replace('-', ' ')}</span>
                    </span>
                  </td>
                  <td className="text-gray-600">
                    {transfer.approver}
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        onClick={() => router.push(`/inventory/transfers/view/${transfer.id}`)}
                        className="text-blue-600 hover:text-blue-800 flex items-center space-x-1"
                      >
                        <Eye className="w-4 h-4" />
                        <span>View</span>
                      </button>
                      {transfer.status === 'pending-approval' && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            type="button"
                            onClick={() => handleApprove(transfer)}
                            disabled={actionId === transfer.id}
                          >
                            <CheckCircle />
                            <span className="text-green-600">
                              {actionId === transfer.id ? 'Approving…' : 'Approve'}
                            </span>
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            type="button"
                            onClick={() => openReject(transfer)}
                            disabled={actionId === transfer.id}
                          >
                            <XCircle />
                            <span className="text-red-600">Reject</span>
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

        {!isLoading && !loadError && filteredTransfers.length === 0 && (
          <div className="text-center py-6">
            <Clock className="w-5 h-5 text-gray-400 mb-2 mx-auto" />
            <p className="text-gray-500">No pending transfers found matching your filters</p>
          </div>
        )}
      </div>

      {/* Reject Transfer Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-md rounded-lg bg-white">
            <div className="flex items-center gap-2 border-b border-gray-200 px-3 py-3">
              <XCircle className="h-4 w-4 text-red-600" />
              <h2 className="text-base font-semibold text-gray-900">Reject Transfer</h2>
            </div>
            <div className="space-y-3 px-3 py-3">
              <p className="text-sm text-gray-600">
                Rejecting transfer{' '}
                <span className="font-medium text-gray-900">{rejectTarget.transferNumber}</span>{' '}
                ({rejectTarget.fromWarehouse} → {rejectTarget.toWarehouse}).
              </p>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Reason for rejection
                </label>
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  rows={3}
                  placeholder="Optional — e.g. insufficient stock at source warehouse"
                  className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              {actionError && (
                <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  <AlertCircle className="h-4 w-4" />
                  {actionError}
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-gray-200 px-3 py-3">
              <Button
                variant="outline"
                type="button"
                onClick={() => {
                  setRejectTarget(null);
                  setRejectReason('');
                }}
                disabled={rejectSubmitting}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                type="button"
                onClick={submitReject}
                disabled={rejectSubmitting}
              >
                <XCircle />
                {rejectSubmitting ? 'Rejecting…' : 'Reject Transfer'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
