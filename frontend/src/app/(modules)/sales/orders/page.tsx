'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Eye, Edit, ShoppingCart, User, Calendar, DollarSign, TrendingUp, Package, Truck, CheckCircle, Clock, Download, ChevronLeft, ChevronRight, AlertCircle, Loader2 } from 'lucide-react';
import { salesOrderService, SalesOrder as ServiceSalesOrder } from '@/services/sales-order.service';
import { exportToCsv } from '@/lib/export';

interface SalesOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerId: string;
  orderDate: string;
  deliveryDate: string;
  status: 'draft' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
  totalAmount: number;
  paidAmount: number;
  paymentStatus: 'pending' | 'partial' | 'paid';
  items: number;
  assignedTo: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  shippingAddress: string;
}

const statusColors = {
  draft: 'bg-gray-100 text-gray-700',
  confirmed: 'bg-blue-100 text-blue-700',
  processing: 'bg-yellow-100 text-yellow-700',
  shipped: 'bg-purple-100 text-purple-700',
  delivered: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-700',
};

const statusLabels = {
  draft: 'Draft',
  confirmed: 'Confirmed',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const paymentStatusColors = {
  pending: 'bg-red-100 text-red-700',
  partial: 'bg-yellow-100 text-yellow-700',
  paid: 'bg-green-100 text-green-700',
};

const paymentStatusLabels = {
  pending: 'Pending',
  partial: 'Partial',
  paid: 'Paid',
};

const priorityColors = {
  low: 'bg-gray-100 text-gray-700',
  medium: 'bg-blue-100 text-blue-700',
  high: 'bg-orange-100 text-orange-700',
  urgent: 'bg-red-100 text-red-700',
};

export default function SalesOrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  // Opened from another page with ?q=<customer or order>: start filtered.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('q');
    if (q) setSearchQuery(q);
  }, []);
  const [statusFilter, setStatusFilter] = useState<string>('all');

  useEffect(() => {
    const loadOrders = async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await salesOrderService.getAllOrders();

        // Map service orders to page format
        const mappedOrders: SalesOrder[] = (response.data ?? []).map((order: ServiceSalesOrder) => {
          // Map status
          let pageStatus: SalesOrder['status'] = 'draft';
          const statusLower = (order.status ?? '').toLowerCase();
          if (statusLower === 'draft') pageStatus = 'draft';
          else if (statusLower === 'confirmed' || statusLower === 'approved' || statusLower === 'pending') pageStatus = 'confirmed';
          else if (statusLower === 'in production') pageStatus = 'processing';
          else if (statusLower === 'shipped') pageStatus = 'shipped';
          else if (statusLower === 'delivered') pageStatus = 'delivered';
          else if (statusLower === 'cancelled') pageStatus = 'cancelled';

          // Map payment status
          let paymentStatus: SalesOrder['paymentStatus'] = 'pending';
          const paymentLower = (order.paymentStatus ?? '').toLowerCase();
          if (paymentLower === 'paid') paymentStatus = 'paid';
          else if (paymentLower === 'partial') paymentStatus = 'partial';
          else paymentStatus = 'pending';

          return {
            id: order.id,
            orderNumber: order.orderNumber,
            customerName: order.customerName,
            customerId: order.customerId,
            orderDate: order.orderDate,
            deliveryDate: order.expectedDeliveryDate,
            status: pageStatus,
            totalAmount: order.totalAmount,
            paidAmount: order.paidAmount,
            paymentStatus: paymentStatus,
            items: (order.items ?? []).length,
            assignedTo: order.salesPersonName || 'Unassigned',
            priority: 'medium' as const,
            shippingAddress: order.shippingAddress,
          };
        });

        setOrders(mappedOrders);
      } catch (err) {
        console.error('Error loading orders:', err);
        setError('Failed to load orders. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    loadOrders();
  }, []);

  const filteredOrders = orders.filter((order) => {
    const matchesSearch =
      (order.orderNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (order.customerName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (order.customerId ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || order.status === statusFilter;
    return matchesSearch && matchesStatus;
  });


  const stats = {
    totalOrders: orders.length,
    processing: orders.filter((o) => o.status === 'processing').length,
    shipped: orders.filter((o) => o.status === 'shipped').length,
    totalValue: orders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0),
  };

  const handleExport = () => {
    exportToCsv('sales-orders', filteredOrders as unknown as Record<string, unknown>[]);
  };

  if (loading) {
    return (
      <div className="w-full h-full px-3 py-2 flex items-center justify-center">
        <div className="flex flex-col items-center gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          <p className="text-gray-600">Loading orders...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full h-full px-3 py-2 flex items-center justify-center">
        <div className="flex flex-col items-center gap-2 text-center">
          <AlertCircle className="h-5 w-5 text-red-500" />
          <p className="text-red-600 font-medium">{error}</p>
          <Button
            onClick={() => window.location.reload()}
          >
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3">
      {/* Stats */}
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Orders</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalOrders}</p>
              </div>
              <ShoppingCart className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Processing</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.processing}</p>
              </div>
              <Package className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Shipped</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.shipped}</p>
              </div>
              <Truck className="h-4 w-4 text-gray-400" />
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
          onClick={() => router.push('/sales/orders/create')}
          className="flex-shrink-0"
        >
          <Plus />
          <span>Create Order</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by order number, customer name, or ID..."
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
          <option value="confirmed">Confirmed</option>
          <option value="processing">Processing</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <Button
          variant="outline"
          onClick={handleExport}
        >
          <Download />
          <span>Export</span>
        </Button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Dates</th>
                <th>Amount</th>
                <th>Payment</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Assigned To</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.map((order) => (
                <tr key={order.id}>
                  <td>
                    <div className="flex items-start space-x-3">
                      <div>
                        <div className="font-semibold text-gray-900">{order.orderNumber}</div>
                        <div className="text-xs text-gray-500">{order.items} items</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="font-medium text-gray-900">{order.customerName}</div>
                    <div className="text-gray-500">{order.customerId}</div>
                  </td>
                  <td>
                    <div className="space-y-1">
                      <div className="flex items-center text-xs text-gray-600">
                        <Calendar className="h-3 w-3 mr-1" />
                        <span>Order: {order.orderDate}</span>
                      </div>
                      <div className="flex items-center text-xs text-blue-600">
                        <Truck className="h-3 w-3 mr-1" />
                        <span>Delivery: {order.deliveryDate}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="font-semibold text-gray-900">${(order.totalAmount ?? 0).toLocaleString()}</div>
                    <div className="text-xs text-gray-500">Paid: ${(order.paidAmount ?? 0).toLocaleString()}</div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${paymentStatusColors[order.paymentStatus]}`}>
                      {paymentStatusLabels[order.paymentStatus]}
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${priorityColors[order.priority]}`}>
                      {(order.priority ?? '').charAt(0).toUpperCase() + (order.priority ?? '').slice(1)}
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[order.status]}`}>
                      {statusLabels[order.status]}
                    </span>
                  </td>
                  <td>
                    <div className="text-gray-900">{order.assignedTo}</div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => router.push(`/sales/orders/view/${order.id}`)}
                      >
                        <Eye />
                        <span>View</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => router.push(`/sales/orders/edit/${order.id}`)}
                      >
                        <Edit />
                        <span>Edit</span>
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
