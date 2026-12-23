'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Eye, Edit, Trash2, ClipboardCheck, Factory, AlertCircle, CheckCircle, Clock, TrendingUp, Calendar, ChevronLeft, ChevronRight, Download, Users, Loader2 } from 'lucide-react';
import { ExportWorkOrdersModal } from '@/components/production/WorkOrderModals';
import { exportToCsv } from '@/lib/export';
import { loadWorkOrders, runWorkOrderAction, WorkOrderRow } from './_lib/work-order-api';
import WorkOrderActions from './_lib/WorkOrderActions';

type WorkOrder = WorkOrderRow;

const statusColors = {
  draft: 'bg-gray-100 text-gray-700',
  planned: 'bg-blue-100 text-blue-700',
  released: 'bg-purple-100 text-purple-700',
  in_progress: 'bg-yellow-100 text-yellow-700',
  on_hold: 'bg-orange-100 text-orange-700',
  completed: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-700',
};

const statusLabels = {
  draft: 'Draft',
  planned: 'Submitted',
  released: 'Released',
  in_progress: 'In Progress',
  on_hold: 'On Hold',
  completed: 'Completed',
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

export default function WorkOrdersPage() {
  const router = useRouter();
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);

  // Links from a sales handover open the list filtered to its order (?search=SO-...).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('search');
    if (q) setSearchQuery(q);
  }, []);

  // Work orders from production/work-order.
  useEffect(() => {
    async function fetchWorkOrders() {
      setLoading(true);
      setError(null);
      try {
        setWorkOrders(await loadWorkOrders());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load work orders. Please try again.');
      } finally {
        setLoading(false);
      }
    }

    fetchWorkOrders();
  }, [reloadKey]);

  const filteredWOs = workOrders.filter((wo) => {
    const matchesSearch =
      (wo.woNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (wo.productName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (wo.productCode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (wo.customer ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (wo.salesOrder ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || wo.status === statusFilter;
    const matchesPriority = priorityFilter === 'all' || wo.priority === priorityFilter;
    return matchesSearch && matchesStatus && matchesPriority;
  });


  const stats = {
    totalOrders: workOrders.length,
    inProgress: workOrders.filter((wo) => wo.status === 'in_progress').length,
    completed: workOrders.filter((wo) => wo.status === 'completed').length,
    delayed: workOrders.filter((wo) => {
      const today = new Date();
      const dueDate = new Date(wo.dueDate);
      return dueDate < today && wo.status !== 'completed';
    }).length,
  };

  // Only draft work orders can be deleted (backend rule); others are cancelled.
  const handleDelete = async (wo: WorkOrder) => {
    setActionError(null);
    try {
      if (await runWorkOrderAction(wo, wo.rawStatus === 'Draft' ? 'delete' : 'cancel')) {
        setReloadKey((k) => k + 1);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleExport = (format: string, options: any) => {
    exportToCsv('work-orders', filteredWOs as unknown as Record<string, unknown>[]);
  };

  // Show loading state
  if (loading) {
    return (
      <div className="w-full h-full px-3 py-2 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-5 h-5 text-blue-600 animate-spin mb-2" />
          <p className="text-gray-600">Loading work orders...</p>
        </div>
      </div>
    );
  }

  // Show error state
  if (error) {
    return (
      <div className="w-full h-full px-3 py-2 flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-5 h-5 text-red-600 mb-2" />
          <p className="text-gray-900 font-semibold mb-2">Error Loading Work Orders</p>
          <p className="text-gray-600">{error}</p>
          <Button
            onClick={() => setReloadKey((k) => k + 1)}
            className="mt-3"
          >
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3">
      {actionError && (
        <div className="mb-2 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} className="text-red-500 hover:text-red-800">Dismiss</button>
        </div>
      )}
      {/* Stats */}
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Orders</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalOrders}</p>
              </div>
              <ClipboardCheck className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">In Progress</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.inProgress}</p>
              </div>
              <Factory className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Completed</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.completed}</p>
              </div>
              <CheckCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Delayed</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.delayed}</p>
              </div>
              <AlertCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        <Button
          onClick={() => router.push('/production/work-orders/add')}
          className="flex-shrink-0"
        >
          <Plus />
          <span>Create WO</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by WO number, product, customer, sales order..."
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
          <option value="planned">Planned</option>
          <option value="released">Released</option>
          <option value="in_progress">In Progress</option>
          <option value="on_hold">On Hold</option>
          <option value="completed">Completed</option>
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
          onClick={() => setIsExportModalOpen(true)}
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
                <th>WO Details</th>
                <th>Product</th>
                <th>Quantity</th>
                <th>Dates</th>
                <th>Completion</th>
                <th>Assignment</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredWOs.map((wo) => (
                <tr key={wo.id}>
                  <td>
                    <div className="flex items-start space-x-3">
                      <div>
                        <div className="font-semibold text-gray-900">{wo.woNumber}</div>
                        <div className="text-xs text-gray-500">{wo.salesOrder}</div>
                        <div className="text-xs text-blue-600 mt-0.5">{wo.customer}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="font-medium text-gray-900">{wo.productName}</div>
                    <div className="text-gray-500">{wo.productCode}</div>
                    <div className="text-xs text-gray-400 mt-0.5">{wo.bomReference}</div>
                  </td>
                  <td>
                    <div className="text-base font-semibold text-gray-900">
                      {wo.quantity} {wo.unit}
                    </div>
                  </td>
                  <td>
                    <div className="space-y-1">
                      <div className="flex items-center text-xs text-gray-600">
                        <Calendar className="h-3 w-3 mr-1" />
                        <span>Start: {wo.startDate}</span>
                      </div>
                      <div className="flex items-center text-xs text-blue-600">
                        <Clock className="h-3 w-3 mr-1" />
                        <span>Due: {wo.dueDate}</span>
                      </div>
                      {wo.completionDate && (
                        <div className="flex items-center text-xs text-green-600">
                          <CheckCircle className="h-3 w-3 mr-1" />
                          <span>Done: {wo.completionDate}</span>
                        </div>
                      )}
                    </div>
                  </td>
                  <td>
                    <div className="w-full">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-gray-700">{wo.completionPercentage}%</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full ${wo.completionPercentage === 100
                              ? 'bg-green-500'
                              : wo.completionPercentage >= 50
                                ? 'bg-blue-500'
                                : 'bg-yellow-500'
                            }`}
                          style={{ width: `${wo.completionPercentage}%` }}
                        ></div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Users className="h-4 w-4 text-gray-400" />
                      <span className="font-medium text-gray-900">{wo.workCenter || 'Not assigned'}</span>
                    </div>
                    <div className="text-xs text-gray-500 mt-1">{wo.bomReference && `BOM ${wo.bomReference}`}</div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${priorityColors[wo.priority]}`}>
                      {priorityLabels[wo.priority]}
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[wo.status]}`}>
                      {statusLabels[wo.status]}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => router.push(`/production/work-orders/view/${wo.id}`)}
                      >
                        <Eye />
                        <span>View</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => router.push(`/production/work-orders/edit/${wo.id}`)}
                      >
                        <Edit />
                        <span>Edit</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDelete(wo)}
                        disabled={wo.rawStatus === 'Completed' || wo.rawStatus === 'Closed' || wo.rawStatus === 'Cancelled'}
                        title={wo.rawStatus === 'Draft' ? 'Delete draft' : 'Cancel work order'}
                        className="text-red-700"
                      >
                        <Trash2 />
                        <span>{wo.rawStatus === 'Draft' ? 'Delete' : 'Cancel'}</span>
                      </Button>
                      <WorkOrderActions
                        workOrder={wo}
                        only={['submit', 'release', 'start', 'hold', 'resume', 'complete', 'close']}
                        onChanged={() => setReloadKey((k) => k + 1)}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {/* Pagination */}
      </div>

      {/* Export Modal */}
      <ExportWorkOrdersModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        onExport={handleExport}
      />
    </div>
  );
}
