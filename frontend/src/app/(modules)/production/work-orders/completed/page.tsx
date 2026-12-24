'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { exportToCsv } from '@/lib/export';
import { loadWorkOrders, WorkOrderRow } from '../_lib/work-order-api';
import WorkOrderActions from '../_lib/WorkOrderActions';

const DAY = 86400000;
const daysBetween = (a: string, b: string) =>
  a && b ? Math.max(0, Math.ceil((new Date(b).getTime() - new Date(a).getTime()) / DAY)) : 0;

// Completed and closed work orders from production/work-order.
function toCompleted(wo: WorkOrderRow): CompletedWorkOrder {
  const planned = daysBetween(wo.startDate, wo.dueDate);
  const actual = daysBetween(wo.actualStartDate || wo.startDate, wo.completionDate || wo.updatedAt);
  const good = wo.acceptedQuantity || Math.max(0, wo.producedQuantity - wo.rejectedQuantity);
  return {
    id: wo.id,
    workOrderNumber: wo.woNumber,
    productCode: wo.productCode,
    productName: wo.productName,
    category: wo.bomReference ? `BOM ${wo.bomReference}` : '',
    quantity: wo.quantity,
    unit: wo.unit,
    produced: wo.producedQuantity,
    rejected: wo.rejectedQuantity,
    successRate: wo.producedQuantity > 0 ? Math.round((good / wo.producedQuantity) * 1000) / 10 : 0,
    priority: wo.priority,
    salesOrderNumber: wo.salesOrder,
    customerName: wo.customer,
    startDate: wo.actualStartDate || wo.startDate,
    completionDate: wo.completionDate || wo.updatedAt.slice(0, 10),
    dueDate: wo.dueDate,
    plannedDuration: planned,
    actualDuration: actual,
    varianceDays: actual - planned,
    plannedCost: wo.estimatedCost,
    actualCost: wo.actualCost,
    costVariance: wo.actualCost - wo.estimatedCost,
    assignedTeam: wo.workCenter,
    completedBy: '',
    deliveryStatus: wo.rawStatus === 'Closed' ? 'delivered' : 'ready-for-shipment',
    qualityRating: 0,
    remarks: wo.notes,
    rawStatus: wo.rawStatus,
  };
}
import {
  ArrowLeft,
  Search,
  CheckCircle2,
  Package,
  Clock,
  TrendingUp,
  TrendingDown,
  Eye,
  Download,
  Award,
  AlertTriangle,
} from 'lucide-react';
import { currencySign } from '@/lib/currency';

interface CompletedWorkOrder {
  id: string;
  workOrderNumber: string;
  productCode: string;
  productName: string;
  category: string;
  quantity: number;
  unit: string;
  produced: number;
  rejected: number;
  successRate: number;
  priority: 'urgent' | 'high' | 'medium' | 'low';
  salesOrderNumber: string;
  customerName: string;
  startDate: string;
  completionDate: string;
  dueDate: string;
  plannedDuration: number;
  actualDuration: number;
  varianceDays: number;
  plannedCost: number;
  actualCost: number;
  costVariance: number;
  assignedTeam: string;
  completedBy: string;
  deliveryStatus: 'delivered' | 'ready-for-shipment' | 'in-transit' | 'pending-qc';
  qualityRating: number;
  remarks: string;
  rawStatus: WorkOrderRow['rawStatus'];
}

export default function CompletedWorkOrdersPage() {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDelivery, setFilterDelivery] = useState<string>('all');
  const [filterPeriod, setFilterPeriod] = useState<string>('last-30-days');

  const [completedOrders, setCompletedOrders] = useState<CompletedWorkOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true); setLoadError(null);
      try {
        const all = await loadWorkOrders();
        const done = all.filter((wo) => wo.rawStatus === 'Completed' || wo.rawStatus === 'Closed').map(toCompleted);
        if (!cancelled) setCompletedOrders(done);
      } catch (err) {
        if (!cancelled) { setLoadError(err instanceof Error ? err.message : 'Failed to load'); setCompletedOrders([]); }
      } finally { if (!cancelled) setIsLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [reloadKey]);

  const periodStart = (() => {
    const now = new Date();
    if (filterPeriod === 'last-7-days') return now.getTime() - 7 * DAY;
    if (filterPeriod === 'last-30-days') return now.getTime() - 30 * DAY;
    if (filterPeriod === 'last-90-days') return now.getTime() - 90 * DAY;
    return new Date(now.getFullYear(), 0, 1).getTime();
  })();

  const deliveryStatuses = ['all', 'delivered', 'in-transit', 'ready-for-shipment', 'pending-qc'];
  const periods = ['last-7-days', 'last-30-days', 'last-90-days', 'this-year'];

  const filteredOrders = completedOrders.filter(order => {
    const matchesSearch =
      (order.workOrderNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (order.productName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (order.customerName ?? '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesDelivery = filterDelivery === 'all' || order.deliveryStatus === filterDelivery;
    const matchesPeriod = !order.completionDate || new Date(order.completionDate).getTime() >= periodStart;
    return matchesSearch && matchesDelivery && matchesPeriod;
  });

  const getDeliveryBadge = (status: string) => {
    const badges = {
      'delivered': { color: 'bg-green-100 text-green-800', icon: CheckCircle2, label: 'Delivered' },
      'in-transit': { color: 'bg-blue-100 text-blue-800', icon: Clock, label: 'In Transit' },
      'ready-for-shipment': { color: 'bg-purple-100 text-purple-800', icon: Package, label: 'Ready for Shipment' },
      'pending-qc': { color: 'bg-yellow-100 text-yellow-800', icon: AlertTriangle, label: 'Pending QC' }
    };
    return badges[status as keyof typeof badges] || badges['delivered'];
  };

  // Summary stats
  const totalCompleted = completedOrders.length;
  const avgSuccessRate = completedOrders.reduce((sum, o) => sum + (Number(o.successRate) || 0), 0) / (totalCompleted || 1);
  const onTimeDelivery = completedOrders.filter(o => o.varianceDays <= 0).length;
  const underBudget = completedOrders.filter(o => o.costVariance <= 0).length;

  const handleExportReport = () => {
    exportToCsv('completed-work-orders', filteredOrders as unknown as Record<string, unknown>[]);
  };

  const handleViewDetails = (workOrderId: string) => {
    router.push(`/production/work-orders/view/${workOrderId}`);
  };

  return (
    <div className="p-3">
      {isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700"><div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />Loading…</div>)}
      {loadError && !isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
      {/* Inline Header */}
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.back()}
            className="flex items-center gap-2 text-gray-600 hover:text-gray-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
          <div className="h-6 w-px bg-gray-300" />
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Completed Work Orders</h1>
            <p className="text-sm text-gray-600">Successfully finished production work orders</p>
          </div>
        </div>
        <Button
          onClick={handleExportReport}
        >
          <Download />
          Export Report
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Completed</span>
            <CheckCircle2 className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{totalCompleted}</div>
          <div className="text-xs text-gray-600 mt-1">Last 30 days</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Avg Success Rate</span>
            <Award className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{avgSuccessRate.toFixed(1)}%</div>
          <div className="text-xs text-gray-600 mt-1">Quality metric</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">On-Time Delivery</span>
            <Clock className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{onTimeDelivery}</div>
          <div className="text-xs text-gray-600 mt-1">{percentText(onTimeDelivery, totalCompleted, 0)}% of orders</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Under Budget</span>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{underBudget}</div>
          <div className="text-xs text-gray-600 mt-1">{percentText(underBudget, totalCompleted, 0)}% of orders</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search completed orders..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <select
            value={filterDelivery}
            onChange={(e) => setFilterDelivery(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            {deliveryStatuses.map(status => (
              <option key={status} value={status}>
                {status === 'all' ? 'All Delivery Status' : status.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
              </option>
            ))}
          </select>
          <select
            value={filterPeriod}
            onChange={(e) => setFilterPeriod(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            {periods.map(period => (
              <option key={period} value={period}>
                {period.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Work Orders Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>
                  Work Order
                </th>
                <th>
                  Product
                </th>
                <th>
                  Output
                </th>
                <th>
                  Success Rate
                </th>
                <th>
                  Duration
                </th>
                <th>
                  Cost Variance
                </th>
                <th>
                  Quality
                </th>
                <th>
                  Delivery Status
                </th>
                <th>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.map((order) => {
                const deliveryInfo = getDeliveryBadge(order.deliveryStatus);
                const DeliveryIcon = deliveryInfo.icon;
                return (
                  <tr key={order.id}>
                    <td>
                      <div>
                        <div className="font-medium text-gray-900">{order.workOrderNumber}</div>
                        <div className="text-xs text-gray-500">{order.customerName}</div>
                      </div>
                    </td>
                    <td>
                      <div>
                        <div className="font-medium text-gray-900">{order.productName}</div>
                        <div className="text-xs text-gray-500">{order.productCode}</div>
                      </div>
                    </td>
                    <td>
                      <div>
                        <div className="font-medium text-gray-900">{order.produced} {order.unit}</div>
                        <div className="text-xs text-gray-500">{order.quantity} ordered</div>
                        {order.rejected > 0 && (
                          <div className="text-xs text-red-600">{order.rejected} rejected</div>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className={`font-medium ${
                        order.successRate >= 95 ? 'text-gray-900' :
                        order.successRate >= 90 ? 'text-gray-900' :
                        'text-gray-900'
                      }`}>
                        {Number(order.successRate ?? 0).toFixed(1)}%
                      </div>
                    </td>
                    <td>
                      <div>
                        <div className="text-gray-900">{order.actualDuration} days</div>
                        <div className={`text-xs flex items-center gap-1 ${
                          order.varianceDays < 0 ? 'text-green-600' :
                          order.varianceDays === 0 ? 'text-gray-600' :
                          'text-red-600'
                        }`}>
                          {order.varianceDays < 0 ? <TrendingUp className="h-3 w-3" /> :
                           order.varianceDays > 0 ? <TrendingDown className="h-3 w-3" /> : null}
                          {order.varianceDays === 0 ? 'On time' :
                           order.varianceDays < 0 ? `${Math.abs(order.varianceDays)}d early` :
                           `${order.varianceDays}d late`}
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className={`font-medium ${order.costVariance <= 0 ? 'text-gray-900' : 'text-gray-900'}`}>
                        {order.costVariance <= 0 ? '-' : '+'}{currencySign()}{Math.abs(order.costVariance).toLocaleString()}
                      </div>
                      <div className="text-xs text-gray-500">
                        {percentText(Math.abs(order.costVariance), order.plannedCost, 1)}%
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center gap-1">
                        <Award className={`h-4 w-4 ${
                          order.qualityRating >= 4.8 ? 'text-yellow-500' :
                          order.qualityRating >= 4.5 ? 'text-blue-500' :
                          'text-gray-400'
                        }`} />
                        <span className="font-medium text-gray-900">{Number(order.qualityRating ?? 0).toFixed(1)}</span>
                      </div>
                    </td>
                    <td>
                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${deliveryInfo.color}`}>
                        <DeliveryIcon className="h-3 w-3" />
                        {deliveryInfo.label}
                      </span>
                    </td>
                    <td>
                      <button
                        onClick={() => handleViewDetails(order.id)}
                        className="text-blue-600 hover:text-blue-900"
                        title="View Details"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <WorkOrderActions
                        workOrder={{ id: order.id, woNumber: order.workOrderNumber, rawStatus: order.rawStatus, producedQuantity: order.produced, quantity: order.quantity }}
                        only={['close']}
                        onChanged={() => setReloadKey((k) => k + 1)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Footer Info */}
      <div className="mt-3 text-sm text-gray-600">
        Showing {filteredOrders.length} of {totalCompleted} completed work orders
      </div>
    </div>
  );
}
