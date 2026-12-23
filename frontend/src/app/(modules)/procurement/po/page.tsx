'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Search,
  Eye,
  Edit,
  Trash2,
  ShoppingCart,
  Package,
  Clock,
  CheckCircle,
  DollarSign,
  Calendar,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  Download,
  AlertCircle,
} from 'lucide-react';
import { purchaseOrderService } from '@/services/purchase-order.service';
import { exportToCsv } from '@/lib/export';

interface PurchaseOrder {
  id: string;
  poNumber: string;
  vendorName: string;
  vendorCode: string;
  poDate: string;
  expectedDelivery: string;
  actualDelivery?: string;
  status: 'draft' | 'pending_approval' | 'approved' | 'sent_to_vendor' | 'partially_received' | 'fully_received' | 'cancelled';
  totalAmount: number;
  taxAmount: number;
  grandTotal: number;
  itemsCount: number;
  receivedItems: number;
  paymentTerms: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  createdBy: string;
  approvedBy?: string;
  notes: string;
  currency: string;
}

// Map the backend PO status (title-case, e.g. "Fully Received") to the
// page's snake_case status union.
const PO_STATUS_MAP: Record<string, PurchaseOrder['status']> = {
  'Draft': 'draft',
  'Pending Approval': 'pending_approval',
  'Approved': 'approved',
  'Sent to Vendor': 'sent_to_vendor',
  'Partially Received': 'partially_received',
  'Fully Received': 'fully_received',
  'Closed': 'fully_received',
  'Cancelled': 'cancelled',
};

const PO_PRIORITY_MAP: Record<string, PurchaseOrder['priority']> = {
  low: 'low',
  medium: 'medium',
  high: 'high',
  urgent: 'urgent',
};

// Defensive transform from the raw API/ORM PurchaseOrder shape to the page model.
function mapPurchaseOrder(raw: any): PurchaseOrder {
  const items: any[] = Array.isArray(raw?.items) ? raw.items : [];
  const itemsCount = raw?.itemsCount != null ? Number(raw.itemsCount) : items.length;
  const receivedItems =
    raw?.receivedItems != null
      ? Number(raw.receivedItems)
      : items.filter((it) => Number(it?.receivedQuantity ?? 0) >= Number(it?.quantity ?? 0) && Number(it?.quantity ?? 0) > 0).length;
  const subtotal = Number(raw?.subtotal ?? raw?.totalAmount ?? 0);
  const taxAmount = Number(raw?.taxAmount ?? 0);
  const grandTotal = Number(raw?.totalAmount ?? subtotal + taxAmount);
  const rawStatus = String(raw?.status ?? '');
  const rawPriority = String(raw?.priority ?? '').toLowerCase();

  return {
    id: String(raw?.id ?? ''),
    poNumber: raw?.poNumber ?? '',
    vendorName: raw?.vendorName ?? '',
    vendorCode: raw?.vendorCode ?? '',
    poDate: raw?.orderDate ?? raw?.poDate ?? '',
    expectedDelivery: raw?.deliveryDate ?? raw?.expectedDelivery ?? '',
    actualDelivery: raw?.actualDelivery ?? undefined,
    status: PO_STATUS_MAP[rawStatus] ?? 'draft',
    totalAmount: subtotal,
    taxAmount,
    grandTotal,
    itemsCount,
    receivedItems,
    paymentTerms: raw?.paymentTerms ?? '',
    priority: PO_PRIORITY_MAP[rawPriority] ?? 'medium',
    createdBy: raw?.createdBy ?? '',
    approvedBy: raw?.approvedBy ?? undefined,
    notes: raw?.notes ?? '',
    currency: raw?.currency ?? 'USD',
  };
}

const statusColors = {
  draft: 'bg-gray-100 text-gray-700',
  pending_approval: 'bg-yellow-100 text-yellow-700',
  approved: 'bg-blue-100 text-blue-700',
  sent_to_vendor: 'bg-purple-100 text-purple-700',
  partially_received: 'bg-orange-100 text-orange-700',
  fully_received: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-700',
};

const statusLabels = {
  draft: 'Draft',
  pending_approval: 'Pending Approval',
  approved: 'Approved',
  sent_to_vendor: 'Sent to Vendor',
  partially_received: 'Partially Received',
  fully_received: 'Fully Received',
  cancelled: 'Cancelled',
};

const priorityColors = {
  low: 'bg-gray-100 text-gray-600',
  medium: 'bg-blue-100 text-blue-600',
  high: 'bg-orange-100 text-orange-600',
  urgent: 'bg-red-100 text-red-600',
};

const priorityLabels = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

export default function PurchaseOrdersPage() {
  const router = useRouter();
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const response = (await purchaseOrderService.getAllPurchaseOrders()) as any;
        const raw: any[] = Array.isArray(response?.data)
          ? response.data
          : Array.isArray(response)
            ? response
            : [];
        const mapped = raw.map(mapPurchaseOrder);
        if (!cancelled) setPurchaseOrders(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load purchase orders');
          setPurchaseOrders([]);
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

  const filteredPOs = purchaseOrders.filter((po) => {
    const matchesSearch =
      (po.poNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (po.vendorName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (po.vendorCode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (po.createdBy ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || po.status === statusFilter;
    const matchesPriority = priorityFilter === 'all' || po.priority === priorityFilter;
    return matchesSearch && matchesStatus && matchesPriority;
  });


  const stats = {
    totalPOs: purchaseOrders.length,
    pendingPOs: purchaseOrders.filter((po) => po.status === 'pending_approval' || po.status === 'approved').length,
    deliveredPOs: purchaseOrders.filter((po) => po.status === 'fully_received').length,
    totalValue: purchaseOrders.reduce((sum, po) => sum + (Number(po.grandTotal) || 0), 0),
  };

  const [actionError, setActionError] = useState<string | null>(null);

  // Only draft POs can be deleted; the server refuses the rest (cancel them instead).
  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this purchase order?')) return;
    setActionError(null);
    try {
      await purchaseOrderService.deletePurchaseOrder(id);
      setPurchaseOrders((rows) => rows.filter((po) => po.id !== id));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete the purchase order');
    }
  };

  return (
    <div className="p-3">
      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading purchase orders…
        </div>
      )}
      {actionError && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && purchaseOrders.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No purchase orders found.
        </div>
      )}
      {/* Stats */}
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total POs</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalPOs}</p>
              </div>
              <ShoppingCart className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Pending</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.pendingPOs}</p>
              </div>
              <Clock className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Delivered</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.deliveredPOs}</p>
              </div>
              <CheckCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Value</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">
                  ${((Number(stats.totalValue) || 0) / 1000).toFixed(0)}K
                </p>
              </div>
              <DollarSign className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        <Button
          onClick={() => router.push('/procurement/orders/add')}
          className="flex-shrink-0"
        >
          <Plus />
          <span>Create PO</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by PO number, vendor name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Status</option>
          <option value="draft">Draft</option>
          <option value="pending_approval">Pending Approval</option>
          <option value="approved">Approved</option>
          <option value="sent_to_vendor">Sent to Vendor</option>
          <option value="partially_received">Partially Received</option>
          <option value="fully_received">Fully Received</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Priority</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </select>
        <Button
          variant="outline"
          onClick={() => exportToCsv('purchase-orders', filteredPOs as unknown as Record<string, unknown>[])}
        >
          <Download />
          <span>Export</span>
        </Button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>PO Details</th>
                <th>Vendor</th>
                <th>Dates</th>
                <th>Items</th>
                <th>Amount</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPOs.map((po) => (
                <tr key={po.id}>
                  <td>
                    <div className="flex items-start space-x-3">
                      <div>
                        <div className="font-semibold text-gray-900">{po.poNumber}</div>
                        <div className="text-xs text-gray-500">By {po.createdBy}</div>
                        {po.approvedBy && (
                          <div className="text-xs text-green-600 mt-0.5">Approved by {po.approvedBy}</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="font-medium text-gray-900">{po.vendorName}</div>
                    <div className="text-gray-500">{po.vendorCode}</div>
                    <div className="text-xs text-gray-400 mt-0.5">{po.paymentTerms}</div>
                  </td>
                  <td>
                    <div className="space-y-1">
                      <div className="flex items-center text-xs text-gray-600">
                        <Calendar className="h-3 w-3 mr-1" />
                        <span>PO: {po.poDate}</span>
                      </div>
                      <div className="flex items-center text-xs text-blue-600">
                        <Clock className="h-3 w-3 mr-1" />
                        <span>Due: {po.expectedDelivery}</span>
                      </div>
                      {po.actualDelivery && (
                        <div className="flex items-center text-xs text-green-600">
                          <CheckCircle className="h-3 w-3 mr-1" />
                          <span>Rcvd: {po.actualDelivery}</span>
                        </div>
                      )}
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Package className="h-4 w-4 text-gray-400" />
                      <span className="font-semibold text-gray-900">
                        {po.receivedItems}/{po.itemsCount}
                      </span>
                    </div>
                    <div className="text-xs text-gray-500 mt-0.5">
                      {po.itemsCount === po.receivedItems
                        ? 'Complete'
                        : po.receivedItems > 0
                          ? 'Partial'
                          : 'Pending'}
                    </div>
                  </td>
                  <td>
                    <div className="font-semibold text-green-700">${(po.grandTotal ?? 0).toLocaleString()}</div>
                    <div className="text-xs text-gray-500">Base: ${(po.totalAmount ?? 0).toLocaleString()}</div>
                    <div className="text-xs text-gray-500">Tax: ${(po.taxAmount ?? 0).toLocaleString()}</div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${priorityColors[po.priority]}`}>
                      {priorityLabels[po.priority]}
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[po.status]}`}>
                      {statusLabels[po.status]}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => router.push(`/procurement/purchase-orders/view/${po.id}`)}
                      >
                        <Eye />
                        <span>View</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => router.push(`/procurement/po/edit/${po.id}`)}
                      >
                        <Edit />
                        <span>Edit</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDelete(po.id)}
                        className="text-red-700"
                      >
                        <Trash2 />
                        <span>Delete</span>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {/* Pagination */}
      </div>
    </div>
  );
}
