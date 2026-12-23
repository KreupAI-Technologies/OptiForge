'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { commonMastersService } from '@/services/common-masters.service';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Plus, Filter, Calendar, Package, CheckCircle, Clock, AlertTriangle, Eye, ThumbsUp, ArrowRight } from 'lucide-react';
import {
  CreatePlannedOrderModal,
  type CreatePlannedOrderData,
  ViewPlannedOrderModal,
  ApproveOrderModal,
  ConvertToPOModal,
  PlannedOrder as PlannedOrderType
} from '@/components/production/PlannedOrderModals';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { exportToCsv } from '@/lib/export';

interface PlannedOrder {
  id: string;
  plannedOrderNumber: string;
  materialCode: string;
  materialName: string;
  category: string;
  quantity: number;
  uom: string;
  plannedReleaseDate: string;
  plannedReceiptDate: string;
  leadTimeDays: number;
  supplier: string;
  estimatedCost: number;
  priority: 'urgent' | 'high' | 'medium' | 'low';
  orderType: 'purchase' | 'production' | 'transfer';
  status: 'pending-approval' | 'approved' | 'released' | 'converted';
  sourceRequirements: string[];
  notes: string;
}

/** The API ranks orders 1 (first) to 10; the form offers four levels. */
const PRIORITY_NUMBER: Record<PlannedOrder['priority'], number> = { urgent: 1, high: 3, medium: 5, low: 8 };

export default function MRPPlannedOrdersPage() {
  const router = useRouter();
  const [filterOrderType, setFilterOrderType] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [notice, setNotice] = useState<string | null>(null);

  // Modal state hooks
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [isApproveOpen, setIsApproveOpen] = useState(false);
  const [isConvertOpen, setIsConvertOpen] = useState(false);
  const [vendors, setVendors] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    let cancelled = false;
    commonMastersService.getAllVendors()
      .then((rows) => { if (!cancelled) setVendors(rows.map((v) => ({ id: v.id, name: v.vendorName }))); })
      .catch(() => { /* the supplier stays optional without the list */ });
    return () => { cancelled = true; };
  }, []);
  const vendorName = (id: string) => vendors.find((v) => v.id === id)?.name ?? id;
  const [selectedOrder, setSelectedOrder] = useState<PlannedOrder | null>(null);

  // Planned orders loaded from the NestJS backend (production/planned-orders).
  const [plannedOrders, setPlannedOrders] = useState<PlannedOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadPlannedOrders = React.useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
        // Backend returns raw ORM shape (orderNumber/itemCode/itemName/quantity/
        // uom/orderType/status/priority/estimatedCost/leadTimeDays/dueDate...).
        const raw = (await ProductionOrphanService.getPlannedOrders()) as any[];
        const typeMap: Record<string, PlannedOrder['orderType']> = {
          Purchase: 'purchase', purchase: 'purchase',
          Production: 'production', production: 'production',
          Transfer: 'transfer', transfer: 'transfer',
        };
        const statusMap: Record<string, PlannedOrder['status']> = {
          planned: 'pending-approval', firmed: 'approved',
          Planned: 'pending-approval', PendingApproval: 'pending-approval', 'pending-approval': 'pending-approval',
          Approved: 'approved', approved: 'approved',
          Firmed: 'approved', Released: 'released', released: 'released',
          Converted: 'converted', converted: 'converted',
        };
        const prioMap: Record<string, PlannedOrder['priority']> = {
          Urgent: 'urgent', urgent: 'urgent', High: 'high', high: 'high',
          Medium: 'medium', medium: 'medium', Low: 'low', low: 'low',
        };
        const mapped: PlannedOrder[] = (Array.isArray(raw) ? raw : []).map((o: any, i: number) => {
          const srcs: string[] = Array.isArray(o?.demandSources)
            ? (o.demandSources ?? []).map((s: any) => s?.referenceNumber ?? s?.workOrderNumber ?? String(s)).filter(Boolean)
            : Array.isArray(o?.pegging)
              ? (o.pegging ?? []).map((p: any) => p?.workOrderNumber ?? String(p)).filter(Boolean)
              : [];
          return {
            id: String(o?.id ?? i),
            plannedOrderNumber: o?.orderNumber ?? '',
            materialCode: o?.itemCode ?? '',
            materialName: o?.itemName ?? '',
            category: o?.category ?? 'Material',
            quantity: Number(o?.quantity ?? 0),
            uom: o?.uom ?? '',
            plannedReleaseDate: o?.plannedStartDate ?? '',
            plannedReceiptDate: o?.plannedEndDate ?? o?.dueDate ?? '',
            leadTimeDays: Number(o?.leadTimeDays ?? 0),
            supplier: o?.supplierName ?? o?.supplierId ?? '',
            estimatedCost: Number(o?.estimatedCost ?? 0),
            priority:
              typeof o?.priority === 'number'
                ? o.priority <= 1 ? 'urgent' : o.priority <= 3 ? 'high' : o.priority <= 6 ? 'medium' : 'low'
                : prioMap[o?.priority] ?? 'medium',
            orderType: typeMap[o?.orderType ?? o?.type] ?? 'purchase',
            status: statusMap[o?.status] ?? 'pending-approval',
            sourceRequirements: srcs,
            notes: o?.notes ?? '',
          };
        });
        setPlannedOrders(mapped);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Failed to load planned orders');
        setPlannedOrders([]);
      } finally {
        setIsLoading(false);
      }
  }, []);

  useEffect(() => {
    loadPlannedOrders();
  }, [loadPlannedOrders]);

  const filteredOrders = plannedOrders.filter(order => {
    const typeMatch = filterOrderType === 'all' || order.orderType === filterOrderType;
    const statusMatch = filterStatus === 'all' || order.status === filterStatus;
    return typeMatch && statusMatch;
  });

  const totalOrders = plannedOrders.length;
  const totalValue = plannedOrders.reduce((sum, order) => sum + (Number(order.estimatedCost) || 0), 0);
  const urgentOrders = plannedOrders.filter(order => order.priority === 'urgent').length;
  const pendingApproval = plannedOrders.filter(order => order.status === 'pending-approval').length;

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent': return 'text-red-700 bg-red-100';
      case 'high': return 'text-orange-700 bg-orange-100';
      case 'medium': return 'text-yellow-700 bg-yellow-100';
      case 'low': return 'text-green-700 bg-green-100';
      default: return 'text-gray-700 bg-gray-100';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending-approval': return 'text-yellow-700 bg-yellow-100';
      case 'approved': return 'text-blue-700 bg-blue-100';
      case 'released': return 'text-green-700 bg-green-100';
      case 'converted': return 'text-gray-700 bg-gray-100';
      default: return 'text-gray-700 bg-gray-100';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending-approval': return <Clock className="w-4 h-4" />;
      case 'approved': return <CheckCircle className="w-4 h-4" />;
      case 'released': return <Package className="w-4 h-4" />;
      case 'converted': return <CheckCircle className="w-4 h-4" />;
      default: return <Package className="w-4 h-4" />;
    }
  };

  const getOrderTypeColor = (type: string) => {
    switch (type) {
      case 'purchase': return 'text-blue-700 bg-blue-50';
      case 'production': return 'text-purple-700 bg-purple-50';
      case 'transfer': return 'text-green-700 bg-green-50';
      default: return 'text-gray-700 bg-gray-50';
    }
  };

  // Handler functions for modals
  const handleCreate = () => {
    setIsCreateOpen(true);
  };

  const handleView = (order: PlannedOrder) => {
    setSelectedOrder(order);
    setIsViewOpen(true);
  };

  const handleApprove = (order: PlannedOrder) => {
    setSelectedOrder(order);
    setIsApproveOpen(true);
  };

  const handleConvert = (order: PlannedOrder) => {
    setSelectedOrder(order);
    setIsConvertOpen(true);
  };

  const handleCreateSubmit = async (data: CreatePlannedOrderData) => {
    try {
      const days = (Date.parse(data.plannedReceiptDate) - Date.parse(data.plannedReleaseDate)) / 86_400_000;
      await ProductionOrphanService.createPlannedOrder({
        orderType: data.orderType,
        itemId: data.materialId,
        itemCode: data.materialCode,
        itemName: data.materialName,
        quantity: data.quantity,
        uom: data.uom,
        plannedStartDate: data.plannedReleaseDate,
        plannedEndDate: data.plannedReceiptDate,
        dueDate: data.plannedReceiptDate,
        leadTimeDays: Math.max(0, Math.round(days)),
        supplierId: data.supplier || undefined,
        priority: PRIORITY_NUMBER[data.priority] ?? 5,
        notes: data.notes || undefined,
      });
      await loadPlannedOrders();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to create planned order');
    } finally {
      setIsCreateOpen(false);
    }
  };

  const handleApproveSubmit = async (data: any) => {
    const order = selectedOrder;
    if (!order) {
      setIsApproveOpen(false);
      return;
    }
    try {
      // Approving a planned order firms it (MRP won't replan it); the server records who.
      void data;
      await ProductionOrphanService.firmPlannedOrder(order.id);
      setPlannedOrders(prev =>
        prev.map(o => (o.id === order.id ? { ...o, status: 'approved' } : o)),
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to approve order');
    } finally {
      setIsApproveOpen(false);
      setSelectedOrder(null);
    }
  };

  const handleConvertSubmit = async () => {
    const order = selectedOrder;
    if (!order) return;
    // Errors surface in the dialog; on success the created document is named here.
    const res = await ProductionOrphanService.releasePlannedOrder(order.id);
    const doc = res?.document;
    if (doc) {
      setNotice(
        `${order.plannedOrderNumber} released as ${doc.type === 'work_order' ? 'work order' : 'purchase requisition'} ${doc.number}`,
      );
    }
    await loadPlannedOrders();
  };

  return (
    <div className="p-3">
      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading planned orders…
        </div>
      )}
      {notice && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="text-green-700">Dismiss</button>
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && plannedOrders.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No planned orders found.
        </div>
      )}
      {/* Inline Header */}
      <div className="mb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Planned Orders</h1>
            <p className="text-sm text-gray-500 mt-1">MRP - Generated purchase and production orders</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={handleCreate}>
            <Plus />
            <span>Create Order</span>
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              exportToCsv(
                'planned-orders',
                filteredOrders.map((r: any) =>
                  Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Array.isArray(v) ? v.join(' ') : v])),
                ),
              )
            }
          >
            <Download />
            <span>Export</span>
          </Button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Planned Orders</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalOrders}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Package className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Estimated Value</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">₹{(totalValue / 100000).toFixed(1)}L</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Calendar className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Urgent Orders</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{urgentOrders}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Pending Approval</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{pendingApproval}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Clock className="h-4 w-4" />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-gray-400" />
          <select
            value={filterOrderType}
            onChange={(e) => setFilterOrderType(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Order Types</option>
            <option value="purchase">Purchase</option>
            <option value="production">Production</option>
            <option value="transfer">Transfer</option>
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="pending-approval">Pending Approval</option>
            <option value="approved">Approved</option>
            <option value="released">Released</option>
            <option value="converted">Converted</option>
          </select>
        </div>
      </div>

      {/* Planned Orders Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid emptyText={null}>
            <thead>
              <tr>
                <th>Order</th>
                <th>Material</th>
                <th className="text-center">Type</th>
                <th className="text-right">Quantity</th>
                <th>Release Date</th>
                <th>Receipt Date</th>
                <th>Supplier</th>
                <th className="text-right">Est. Cost</th>
                <th className="text-center">Priority</th>
                <th className="text-center">Status</th>
                <th className="text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.map((order) => (
                <tr key={order.id} className="cursor-pointer" onClick={() => handleView(order)}>
                  <td>
                    <div className="font-medium text-blue-600">{order.plannedOrderNumber}</div>
                  </td>
                  <td>
                    <div>
                      <div className="font-medium text-gray-900">{order.materialCode}</div>
                      <div className="text-gray-500">{order.materialName}</div>
                    </div>
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium ${getOrderTypeColor(order.orderType)}`}>
                      {order.orderType}
                    </span>
                  </td>
                  <td className="text-right">
                    <span className="font-medium text-gray-900">{(order.quantity ?? 0).toLocaleString()}</span>
                    <span className="text-xs text-gray-500 ml-1">{order.uom}</span>
                  </td>
                  <td>
                    <div className="flex items-center gap-1 text-gray-700">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      {order.plannedReleaseDate}
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center gap-1 text-gray-700">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      {order.plannedReceiptDate}
                    </div>
                  </td>
                  <td>
                    <span className="text-gray-700">{vendorName(order.supplier)}</span>
                  </td>
                  <td className="text-right">
                    <span className="font-medium text-gray-900">
                      {order.estimatedCost > 0 ? `₹${(order.estimatedCost ?? 0).toLocaleString()}` : '-'}
                    </span>
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium ${getPriorityColor(order.priority)}`}>
                      {order.priority}
                    </span>
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(order.status)}`}>
                      {getStatusIcon(order.status)}
                      {order.status}
                    </span>
                  </td>
                  <td className="text-center" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-center gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleView(order)}
                        className="h-7 w-7"
                        title="View Details"
                      >
                        <Eye />
                      </Button>
                      {order.status === 'pending-approval' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleApprove(order)}
                          className="h-7 w-7"
                          title="Approve Order"
                        >
                          <ThumbsUp />
                        </Button>
                      )}
                      {(order.status === 'approved' || order.status === 'released') && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleConvert(order)}
                          className="h-7 w-7"
                          title="Convert to PO"
                        >
                          <ArrowRight />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Modal Components */}
      <CreatePlannedOrderModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreate={handleCreateSubmit}
        vendors={vendors}
      />

      <ViewPlannedOrderModal
        isOpen={isViewOpen}
        onClose={() => {
          setIsViewOpen(false);
          setSelectedOrder(null);
        }}
        order={selectedOrder}
      />

      <ApproveOrderModal
        isOpen={isApproveOpen}
        onClose={() => {
          setIsApproveOpen(false);
          setSelectedOrder(null);
        }}
        order={selectedOrder}
        onApprove={handleApproveSubmit}
      />

      <ConvertToPOModal
        isOpen={isConvertOpen}
        onClose={() => {
          setIsConvertOpen(false);
          setSelectedOrder(null);
        }}
        order={selectedOrder}
        onConvert={handleConvertSubmit}
      />
    </div>
  );
}
