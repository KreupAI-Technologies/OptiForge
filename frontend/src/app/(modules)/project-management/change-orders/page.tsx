'use client';

import { useNames } from '@/lib/names';
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect, useCallback } from 'react';
import { exportToCsv } from '@/lib/export';
import { changeOrdersService, ChangeOrderRecord } from '@/services/project-change-orders.service';
import { FileEdit, Plus, CheckCircle, Clock, XCircle, AlertTriangle, Banknote, Calendar, Eye, Download, Edit, History, Upload, TrendingUp, Settings, Users, BarChart3 } from 'lucide-react';
import {
 CreateChangeOrderModal,
 EditChangeOrderModal,
 ApprovalModal,
 ImpactAnalysisModal,
 ImplementationTrackingModal,
 ChangeOrderHistoryModal,
 BulkChangeOrderModal,
 AttachmentManagementModal,
 FinancialImpactDashboardModal,
 ScheduleImpactAnalysisModal,
 ExportChangeOrdersModal,
 StakeholderNotificationModal,
} from '@/components/project-management/ChangeOrderModals';
import { compactMoney, currencySign } from '@/lib/currency';

type ChangeOrder = ChangeOrderRecord;

export default function ChangeOrdersPage() {
 const nameOf = useNames();
 const [searchQuery, setSearchQuery] = useState('');
 const [filterStatus, setFilterStatus] = useState<string>('all');
 const [filterPriority, setFilterPriority] = useState<string>('all');
 const [showAddModal, setShowAddModal] = useState(false);
 const [selectedOrder, setSelectedOrder] = useState<ChangeOrder | null>(null);

 // Modal states
 const [showCreateModal, setShowCreateModal] = useState(false);
 const [showEditModal, setShowEditModal] = useState(false);
 const [showApprovalModal, setShowApprovalModal] = useState(false);
 const [showImpactAnalysis, setShowImpactAnalysis] = useState(false);
 const [showImplementationTracking, setShowImplementationTracking] = useState(false);
 const [showHistory, setShowHistory] = useState(false);
 const [showBulkActions, setShowBulkActions] = useState(false);
 const [showAttachments, setShowAttachments] = useState(false);
 const [showFinancialDashboard, setShowFinancialDashboard] = useState(false);
 const [showScheduleAnalysis, setShowScheduleAnalysis] = useState(false);
 const [showExport, setShowExport] = useState(false);
 const [showNotification, setShowNotification] = useState(false);

 const [changeOrders, setChangeOrders] = useState<ChangeOrder[]>([]);
 const [loading, setLoading] = useState(true);
 const [error, setError] = useState<string | null>(null);

 const [notice, setNotice] = useState<string | null>(null);

 const reload = useCallback(async () => {
  try {
   setLoading(true);
   setError(null);
   setChangeOrders(await changeOrdersService.list());
  } catch (e) {
   setError((e as Error).message || 'Failed to load change orders');
   setChangeOrders([]);
  } finally {
   setLoading(false);
  }
 }, []);

 useEffect(() => {
  reload();
  // /project-management/change-orders?new=1 opens the create dialog (linked from execution pages).
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('new') === '1') {
   setShowCreateModal(true);
  }
 }, [reload]);

 /** Replaces one row (and the open dialog's copy) after an action. */
 const replace = (row: ChangeOrder) => {
  setChangeOrders((prev) => prev.map((o) => (o.id === row.id ? row : o)));
  setSelectedOrder((prev) => (prev && prev.id === row.id ? row : prev));
 };

 const stats = {
  totalOrders: changeOrders.length,
  pending: changeOrders.filter(o => o.status === 'Draft').length,
  underReview: changeOrders.filter(o => o.status === 'Submitted').length,
  approved: changeOrders.filter(o => o.status === 'Approved').length,
  rejected: changeOrders.filter(o => o.status === 'Rejected').length,
  totalCostImpact: changeOrders.reduce((sum, o) => sum + (Number(o.impactOnCost) || 0), 0),
  avgScheduleImpact: (changeOrders.length > 0
   ? changeOrders.reduce((sum, o) => sum + Math.abs(o.impactOnSchedule), 0) / (changeOrders.length || 1)
   : 0).toFixed(1),
 };

 const filteredOrders = changeOrders.filter((order) => {
  const matchesSearch =
   (order.changeOrderNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
   (order.projectName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
   (order.title ?? '').toLowerCase().includes(searchQuery.toLowerCase());
  const matchesStatus = filterStatus === 'all' || order.status === filterStatus;
  const matchesPriority = filterPriority === 'all' || order.priority === filterPriority;
  return matchesSearch && matchesStatus && matchesPriority;
 });


 const getStatusColor = (status: string) => {
  switch (status) {
   case 'Draft':
    return 'bg-yellow-100 text-yellow-800';
   case 'Submitted':
    return 'bg-blue-100 text-blue-800';
   case 'Approved':
    return 'bg-green-100 text-green-800';
   case 'Rejected':
    return 'bg-red-100 text-red-800';
   case 'In Progress':
    return 'bg-purple-100 text-purple-800';
   case 'Completed':
    return 'bg-gray-100 text-gray-800';
   default:
    return 'bg-gray-100 text-gray-800';
  }
 };

 const getPriorityColor = (priority: string) => {
  switch (priority) {
   case 'Critical':
    return 'bg-red-100 text-red-800';
   case 'High':
    return 'bg-orange-100 text-orange-800';
   case 'Medium':
    return 'bg-yellow-100 text-yellow-800';
   case 'Low':
    return 'bg-green-100 text-green-800';
   default:
    return 'bg-gray-100 text-gray-800';
  }
 };

 const getStatusIcon = (status: string) => {
  switch (status) {
   case 'Approved':
   case 'Completed':
    return <CheckCircle className="h-4 w-4 text-green-600" />;
   case 'Rejected':
    return <XCircle className="h-4 w-4 text-red-600" />;
   case 'Submitted':
   case 'Draft':
    return <Clock className="h-4 w-4 text-blue-600" />;
   case 'In Progress':
    return <AlertTriangle className="h-4 w-4 text-purple-600" />;
   default:
    return null;
  }
 };

 // Modal handlers: each calls the change-order API and refreshes the row.
 const handleCreateOrder = async (data: Parameters<typeof changeOrdersService.create>[0]) => {
  const row = await changeOrdersService.create(data);
  setChangeOrders((prev) => [row, ...prev]);
  setNotice(`${row.changeOrderNumber} ${row.status === 'Submitted' ? 'submitted for approval' : 'saved as draft'}`);
 };

 const handleUpdateOrder = async (id: string, data: Parameters<typeof changeOrdersService.update>[1]) => {
  replace(await changeOrdersService.update(id, data));
 };

 const handleSubmitOrder = async (id: string) => {
  replace(await changeOrdersService.submit(id));
 };

 const handleApproval = async (id: string, decision: 'Approved' | 'Rejected', remarks: string) => {
  const row = decision === 'Approved'
   ? await changeOrdersService.approve(id, remarks)
   : await changeOrdersService.reject(id, remarks);
  replace(row);
  setNotice(decision === 'Approved'
   ? `${row.changeOrderNumber} approved: project budget is now ${currencySign()}${(row.revisedBudget ?? 0).toLocaleString('en-IN')}`
   : `${row.changeOrderNumber} rejected`);
 };

 const handleImplementationUpdate = async (id: string, progress: number, notes: string) => {
  replace(await changeOrdersService.implementation(id, progress, notes));
 };

 const handleBulkAction = async (action: 'submit' | 'approve' | 'reject' | 'delete', ids: string[], remarks: string) => {
  const res = await changeOrdersService.bulk(action, ids, remarks);
  await reload();
  const num = (id: string) => changeOrders.find((o) => o.id === id)?.changeOrderNumber ?? id;
  return [
   `${(res.done ?? []).length} done.`,
   ...res.failed.map((f) => `${num(f.id)}: ${f.error}`),
  ].join('\n');
 };

 const handleExport = (format: string, options: any) => {
  exportToCsv('change-orders', filteredOrders.map(({ history, ...o }) => o) as unknown as Record<string, unknown>[]);
 };

 const handleSendNotification = async (id: string, data: { recipients: string[]; subject: string; message: string; includeDetails: boolean }) => {
  const res = await changeOrdersService.notify(id, data);
  replace(await changeOrdersService.get(id));
  return (res.failed ?? []).length
   ? `Sent to ${(res.sent ?? []).length}; could not send to ${(res.failed ?? []).join(', ')} (check the mail settings).`
   : `Sent to ${(res.sent ?? []).join(', ')}.`;
 };

 // Helper functions to open modals with specific order
 const openEditModal = (order: ChangeOrder) => {
  setSelectedOrder(order);
  setShowEditModal(true);
 };

 const openApprovalModal = (order: ChangeOrder) => {
  setSelectedOrder(order);
  setShowApprovalModal(true);
 };

 const openImpactAnalysis = (order: ChangeOrder) => {
  setSelectedOrder(order);
  setShowImpactAnalysis(true);
 };

 const openImplementationTracking = (order: ChangeOrder) => {
  setSelectedOrder(order);
  setShowImplementationTracking(true);
 };

 const openHistory = (order: ChangeOrder) => {
  setSelectedOrder(order);
  setShowHistory(true);
 };

 const openAttachments = (order: ChangeOrder) => {
  setSelectedOrder(order);
  setShowAttachments(true);
 };

 const openNotification = (order: ChangeOrder) => {
  setSelectedOrder(order);
  setShowNotification(true);
 };

 return (
  <div className="w-full h-screen overflow-y-auto overflow-x-hidden">
   <div className="px-3 py-2 space-y-2">
    {loading && (
     <div className="text-sm text-gray-500">Loading change orders…</div>
    )}
    {error && (
     <div className="text-sm text-red-600">{error}</div>
    )}
    {notice && (
     <div className="flex justify-between text-sm bg-green-50 border border-green-200 text-green-800 rounded px-3 py-2">
      <span>{notice}</span>
      <button onClick={() => setNotice(null)} className="text-green-700">✕</button>
     </div>
    )}
    {/* Header Actions */}
    <div className="flex justify-between mb-2">
     <div className="flex gap-2">
      <Button
       variant="outline"
       onClick={() => setShowFinancialDashboard(true)}
      >
       <BarChart3 />
       <span>Financial Dashboard</span>
      </Button>
      <Button
       variant="outline"
       onClick={() => setShowScheduleAnalysis(true)}
      >
       <Calendar />
       <span>Schedule Analysis</span>
      </Button>
      <Button
       variant="outline"
       onClick={() => setShowBulkActions(true)}
      >
       <FileEdit />
       <span>Bulk Actions</span>
      </Button>
      <Button
       variant="outline"
       onClick={() => setShowExport(true)}
      >
       <Download />
       <span>Export</span>
      </Button>
     </div>
     <Button
      onClick={() => setShowCreateModal(true)}
     >
      <Plus />
      <span>New Change Order</span>
     </Button>
    </div>

    {/* Statistics Cards */}
   <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Total Orders</p>
       <p className="text-xl font-semibold text-gray-900">{stats.totalOrders}</p>
      </div>
      <FileEdit className="h-5 w-5 text-blue-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Drafts</p>
       <p className="text-xl font-semibold text-yellow-600">{stats.pending}</p>
      </div>
      <Clock className="h-5 w-5 text-yellow-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Awaiting Approval</p>
       <p className="text-xl font-semibold text-gray-900">{stats.underReview}</p>
      </div>
      <AlertTriangle className="h-5 w-5 text-blue-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Approved</p>
       <p className="text-xl font-semibold text-green-600">{stats.approved}</p>
      </div>
      <CheckCircle className="h-5 w-5 text-green-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Rejected</p>
       <p className="text-xl font-semibold text-red-600">{stats.rejected}</p>
      </div>
      <XCircle className="h-5 w-5 text-red-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Cost Impact</p>
       <p className="text-xl font-semibold text-gray-900">{compactMoney(Number(stats.totalCostImpact) || 0)}</p>
      </div>
      <Banknote className="h-5 w-5 text-purple-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Avg Delay</p>
       <p className="text-xl font-semibold text-orange-600">{stats.avgScheduleImpact}d</p>
      </div>
      <Calendar className="h-5 w-5 text-orange-600" />
     </div>
    </div>
   </div>

   {/* Filters */}
   <div className="bg-white p-3 rounded-lg border border-gray-200">
    <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
     <div className="md:col-span-2">
      <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
      <input
       type="text"
       placeholder="Search by number, project, title..."
       value={searchQuery}
       onChange={(e) => setSearchQuery(e.target.value)}
       className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
      />
     </div>
     <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
      <select
       value={filterStatus}
       onChange={(e) => setFilterStatus(e.target.value)}
       className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
      >
       <option value="all">All Status</option>
       <option value="Draft">Draft</option>
       <option value="Submitted">Submitted</option>
       <option value="Approved">Approved</option>
       <option value="Rejected">Rejected</option>
       <option value="In Progress">In Progress</option>
       <option value="Completed">Completed</option>
      </select>
     </div>
     <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
      <select
       value={filterPriority}
       onChange={(e) => setFilterPriority(e.target.value)}
       className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
      >
       <option value="all">All Priority</option>
       <option value="Critical">Critical</option>
       <option value="High">High</option>
       <option value="Medium">Medium</option>
       <option value="Low">Low</option>
      </select>
     </div>
    </div>
   </div>

   {/* Change Orders Table */}
   <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
    <div className="overflow-x-auto">
     <DataGrid search={false}>
      <thead>
       <tr>
        <th>
         Change Order
        </th>
        <th>
         Project / Title
        </th>
        <th>
         Type / Priority
        </th>
        <th className="text-right">
         Cost Impact
        </th>
        <th className="text-center">
         Schedule Impact
        </th>
        <th>
         Status
        </th>
        <th className="text-center">
         Actions
        </th>
       </tr>
      </thead>
      <tbody>
       {filteredOrders.map((order) => (
        <tr key={order.id}>
         <td>
          <div>
           <div className="font-medium text-gray-900">{order.changeOrderNumber}</div>
           <div className="text-xs text-gray-500">{order.requestDate}</div>
           <div className="text-xs text-gray-500">{order.requestedBy}</div>
          </div>
         </td>
         <td>
          <div className="font-medium text-gray-900">{nameOf(order.projectId)}</div>
          <div className="text-gray-600">{order.projectName}</div>
          <div className="text-xs text-gray-500">{order.title}</div>
         </td>
         <td>
          <div className="text-gray-900 mb-1">{order.changeType}</div>
          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getPriorityColor(order.priority)}`}>
           {order.priority}
          </span>
         </td>
         <td className="text-right">
          <div className="font-medium text-gray-900">
           {compactMoney(Number(order.impactOnCost) || 0)}
          </div>
         </td>
         <td className="text-center">
          <div className={`font-semibold ${
           order.impactOnSchedule > 0 ? 'text-red-600' :
           order.impactOnSchedule < 0 ? 'text-green-600' :
           'text-gray-600'
          }`}>
           {order.impactOnSchedule > 0 ? '+' : ''}{order.impactOnSchedule} days
          </div>
         </td>
         <td>
          <div className="flex items-center space-x-2">
           {getStatusIcon(order.status)}
           <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(order.status)}`}>
            {order.status}
           </span>
          </div>
         </td>
         <td className="text-center">
          <div className="flex items-center justify-center gap-2">
           <button
            onClick={() => setSelectedOrder(order)}
            className="text-blue-600 hover:text-blue-800"
            title="View Details"
           >
            <Eye className="h-4 w-4" />
           </button>
           <button
            onClick={() => openEditModal(order)}
            className="text-green-600 hover:text-green-800"
            title="Edit"
           >
            <Edit className="h-4 w-4" />
           </button>
           <button
            onClick={() => openApprovalModal(order)}
            className="text-purple-600 hover:text-purple-800"
            title="Approve/Reject"
           >
            <CheckCircle className="h-4 w-4" />
           </button>
           <button
            onClick={() => openImpactAnalysis(order)}
            className="text-orange-600 hover:text-orange-800"
            title="Impact Analysis"
           >
            <TrendingUp className="h-4 w-4" />
           </button>
           <button
            onClick={() => openImplementationTracking(order)}
            className="text-indigo-600 hover:text-indigo-800"
            title="Implementation"
           >
            <Settings className="h-4 w-4" />
           </button>
           <button
            onClick={() => openHistory(order)}
            className="text-teal-600 hover:text-teal-800"
            title="History"
           >
            <History className="h-4 w-4" />
           </button>
           <button
            onClick={() => openAttachments(order)}
            className="text-pink-600 hover:text-pink-800"
            title="Attachments"
           >
            <Upload className="h-4 w-4" />
           </button>
           <button
            onClick={() => openNotification(order)}
            className="text-cyan-600 hover:text-cyan-800"
            title="Notify Stakeholders"
           >
            <Users className="h-4 w-4" />
           </button>
          </div>
         </td>
        </tr>
       ))}
      </tbody>
     </DataGrid>
    </div>

    {/* Pagination */}
   </div>

   {/* View Details Modal */}
   {selectedOrder && (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
     <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-y-auto">
      <div className="sticky top-0 bg-white border-b border-gray-200 px-3 py-2 flex justify-between items-center">
       <div>
        <h2 className="text-base font-semibold text-gray-900">{selectedOrder.changeOrderNumber}</h2>
        <p className="text-sm text-gray-600">{selectedOrder.projectName}</p>
       </div>
       <button
        onClick={() => setSelectedOrder(null)}
        className="text-gray-400 hover:text-gray-600"
       >
        ✕
       </button>
      </div>

      <div className="p-3 space-y-2">
       {/* Status & Priority */}
       <div className="flex items-center space-x-3">
        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(selectedOrder.status)}`}>
         {selectedOrder.status}
        </span>
        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getPriorityColor(selectedOrder.priority)}`}>
         {selectedOrder.priority} Priority
        </span>
        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
         {selectedOrder.changeType}
        </span>
       </div>

       {/* Title & Description */}
       <div>
        <h3 className="text-sm font-semibold text-gray-900 mb-2">{selectedOrder.title}</h3>
        <p className="text-gray-700">{selectedOrder.description}</p>
       </div>

       {/* Reason */}
       <div className="bg-yellow-50 border border-yellow-200 p-3 rounded-lg">
        <p className="text-sm font-semibold text-gray-900 mb-1">Reason for Change:</p>
        <p className="text-sm text-gray-700">{selectedOrder.reason}</p>
       </div>

       {/* Impact Analysis */}
       <div className="grid grid-cols-2 gap-2">
        <div>
         <h4 className="text-sm font-semibold text-gray-900 mb-2">Cost Impact</h4>
         <div className="space-y-2">
          <div className="flex justify-between text-sm">
           <span className="text-gray-600">Original Budget:</span>
           <span className="font-medium">{compactMoney(Number(selectedOrder.originalBudget) || 0)}</span>
          </div>
          <div className="flex justify-between text-sm">
           <span className="text-gray-600">Revised Budget:</span>
           <span className="font-medium">{compactMoney(Number(selectedOrder.revisedBudget) || 0)}</span>
          </div>
          <div className="flex justify-between text-sm border-t pt-2">
           <span className="text-gray-900 font-semibold">Impact:</span>
           <span className="font-semibold text-red-600">+{compactMoney(Number(selectedOrder.impactOnCost) || 0)}</span>
          </div>
         </div>
        </div>
        <div>
         <h4 className="text-sm font-semibold text-gray-900 mb-2">Schedule Impact</h4>
         <div className="space-y-2">
          <div className="flex justify-between text-sm">
           <span className="text-gray-600">Original End Date:</span>
           <span className="font-medium">{selectedOrder.originalEndDate}</span>
          </div>
          <div className="flex justify-between text-sm">
           <span className="text-gray-600">Revised End Date:</span>
           <span className="font-medium">{selectedOrder.revisedEndDate}</span>
          </div>
          <div className="flex justify-between text-sm border-t pt-2">
           <span className="text-gray-900 font-semibold">Impact:</span>
           <span className={`font-semibold ${
            selectedOrder.impactOnSchedule > 0 ? 'text-red-600' :
            selectedOrder.impactOnSchedule < 0 ? 'text-green-600' :
            'text-gray-600'
           }`}>
            {selectedOrder.impactOnSchedule > 0 ? '+' : ''}{selectedOrder.impactOnSchedule} days
           </span>
          </div>
         </div>
        </div>
       </div>

       {/* Timeline */}
       {selectedOrder.approvalDate && (
        <div className="bg-gray-50 p-3 rounded-lg">
         <h4 className="text-sm font-semibold text-gray-900 mb-2">Timeline</h4>
         <div className="space-y-2 text-sm">
          <div className="flex items-center space-x-2">
           <CheckCircle className="h-4 w-4 text-green-600" />
           <span className="text-gray-600">Requested:</span>
           <span className="font-medium">{selectedOrder.requestDate}</span>
          </div>
          {selectedOrder.approvalDate && (
           <div className="flex items-center space-x-2">
            <CheckCircle className="h-4 w-4 text-green-600" />
            <span className="text-gray-600">Approved by {selectedOrder.approvedBy}:</span>
            <span className="font-medium">{selectedOrder.approvalDate}</span>
           </div>
          )}
          {selectedOrder.implementationDate && (
           <div className="flex items-center space-x-2">
            <CheckCircle className="h-4 w-4 text-blue-600" />
            <span className="text-gray-600">Implementation Started:</span>
            <span className="font-medium">{selectedOrder.implementationDate}</span>
           </div>
          )}
          {selectedOrder.completionDate && (
           <div className="flex items-center space-x-2">
            <CheckCircle className="h-4 w-4 text-green-600" />
            <span className="text-gray-600">Completed:</span>
            <span className="font-medium">{selectedOrder.completionDate}</span>
           </div>
          )}
         </div>
        </div>
       )}

       {/* Remarks */}
       <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg">
        <p className="text-sm font-semibold text-gray-900 mb-1">Remarks:</p>
        <p className="text-sm text-gray-700">{selectedOrder.remarks}</p>
       </div>

       {/* Actions */}
       <div className="flex justify-end space-x-3 pt-3 border-t border-gray-200">
        <Button
         variant="outline"
         onClick={() => openAttachments(selectedOrder)}
        >
         <Download />
         <span>Download ({selectedOrder.attachments})</span>
        </Button>
        <Button
         onClick={() => setSelectedOrder(null)}
        >
         Close
        </Button>
       </div>
      </div>
     </div>
    </div>
   )}

   {/* All Modals */}
   <CreateChangeOrderModal
    isOpen={showCreateModal}
    onClose={() => setShowCreateModal(false)}
    onCreate={handleCreateOrder}
   />

   <EditChangeOrderModal
    isOpen={showEditModal}
    onClose={() => setShowEditModal(false)}
    order={selectedOrder}
    onUpdate={handleUpdateOrder}
   />

   <ApprovalModal
    isOpen={showApprovalModal}
    onClose={() => setShowApprovalModal(false)}
    order={selectedOrder}
    onSubmit={handleSubmitOrder}
    onDecide={handleApproval}
   />

   <ImpactAnalysisModal
    isOpen={showImpactAnalysis}
    onClose={() => setShowImpactAnalysis(false)}
    order={selectedOrder}
   />

   <ImplementationTrackingModal
    isOpen={showImplementationTracking}
    onClose={() => setShowImplementationTracking(false)}
    order={selectedOrder}
    onUpdateStatus={handleImplementationUpdate}
   />

   <ChangeOrderHistoryModal
    isOpen={showHistory}
    onClose={() => setShowHistory(false)}
    order={selectedOrder}
   />

   <BulkChangeOrderModal
    isOpen={showBulkActions}
    onClose={() => setShowBulkActions(false)}
    orders={changeOrders}
    onBulkAction={handleBulkAction}
   />

   <AttachmentManagementModal
    isOpen={showAttachments}
    onClose={() => setShowAttachments(false)}
    order={selectedOrder}
    onChanged={async () => selectedOrder && replace(await changeOrdersService.get(selectedOrder.id))}
   />

   <FinancialImpactDashboardModal
    isOpen={showFinancialDashboard}
    onClose={() => setShowFinancialDashboard(false)}
    orders={changeOrders}
   />

   <ScheduleImpactAnalysisModal
    isOpen={showScheduleAnalysis}
    onClose={() => setShowScheduleAnalysis(false)}
    orders={changeOrders}
   />

   <ExportChangeOrdersModal
    isOpen={showExport}
    onClose={() => setShowExport(false)}
    onExport={handleExport}
   />

   <StakeholderNotificationModal
    isOpen={showNotification}
    onClose={() => setShowNotification(false)}
    order={selectedOrder}
    onSendNotification={handleSendNotification}
   />
   </div>
  </div>
 );
}
