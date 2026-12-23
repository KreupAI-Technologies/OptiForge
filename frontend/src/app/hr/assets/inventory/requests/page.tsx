'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useMemo, useEffect } from 'react';
import { ShoppingBag, User, Calendar, Package, CheckCircle, Clock, XCircle, AlertCircle } from 'lucide-react';
import { HrAssetsService } from '@/services/hr-assets.service';

interface AssetRequest {
  id: string;
  requestId: string;
  requestDate: string;
  requester: string;
  employeeCode: string;
  department: string;
  assetType: 'laptop' | 'desktop' | 'mobile' | 'monitor' | 'furniture' | 'other';
  assetName: string;
  quantity: number;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  purpose: string;
  status: 'pending' | 'approved' | 'rejected' | 'fulfilled';
  approver?: string;
  approvalDate?: string;
  fulfillmentDate?: string;
  remarks?: string;
}

const emptyCreateForm = {
  assetName: '',
  assetType: 'laptop' as AssetRequest['assetType'],
  quantity: '1',
  priority: 'medium' as AssetRequest['priority'],
  purpose: '',
  department: '',
  requester: '',
  employeeCode: '',
};

export default function Page() {
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedPriority, setSelectedPriority] = useState('all');
  const [selectedDepartment, setSelectedDepartment] = useState('all');

  const [mockRequests, setMockRequests] = useState<AssetRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [detailRequest, setDetailRequest] = useState<AssetRequest | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createForm, setCreateForm] = useState(emptyCreateForm);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const refresh = () => setReloadKey((k) => k + 1);

  const handleCreate = async () => {
    setIsCreating(true);
    setCreateError(null);
    try {
      await HrAssetsService.createAssetRequest({
        assetName: createForm.assetName,
        assetCategory: createForm.assetType,
        quantity: Number(createForm.quantity) || 1,
        priority: createForm.priority,
        purpose: createForm.purpose,
        department: createForm.department,
        requester: createForm.requester,
        employeeCode: createForm.employeeCode,
        requestDate: new Date().toISOString().split('T')[0],
        status: 'pending',
        requestId: `REQ-${Date.now()}`,
      });
      setCreateForm(emptyCreateForm);
      setShowCreateForm(false);
      refresh();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create request');
    } finally {
      setIsCreating(false);
    }
  };

  const run = async (request: AssetRequest, fn: () => Promise<unknown>) => {
    setBusyId(request.id);
    setActionError(null);
    try {
      await fn();
      refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleApprove = (request: AssetRequest) => run(request, () => HrAssetsService.approveAssetRequest(request.id));

  const handleReject = (request: AssetRequest) => {
    const reason = window.prompt(`Why is ${request.requestId ?? 'this request'} rejected?`);
    if (!reason?.trim()) return;
    return run(request, () => HrAssetsService.rejectAssetRequest(request.id, reason));
  };

  // Handing over goes through asset custody: name the tag(s) of the asset(s) given.
  const handleFulfill = (request: AssetRequest) => {
    const tags = window.prompt('Tag(s) of the asset(s) handed over, separated by commas');
    if (!tags?.trim()) return;
    return run(request, () => HrAssetsService.fulfilAssetRequestByTags(request.id, tags.split(/[,\s]+/)));
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const rows = await HrAssetsService.getAssetRequests();
        if (cancelled) return;
        {
          setMockRequests(
            rows.map((r) => ({
              id: r.id,
              requestId: r.requestId || '',
              requestDate: r.requestDate || '',
              requester: r.requester || '',
              employeeCode: r.employeeCode || '',
              department: r.department || '',
              assetType: (r.assetCategory as AssetRequest['assetType']) || 'other',
              assetName: r.assetName || '',
              quantity: Number(r.quantity ?? 0),
              priority: (r.priority as AssetRequest['priority']) || 'medium',
              purpose: r.purpose || '',
              status: (r.status as AssetRequest['status']) || 'pending',
              approver: r.approver || undefined,
              approvalDate: r.approvalDate || undefined,
              fulfillmentDate: r.fulfillmentDate || undefined,
              remarks: r.remarks || undefined,
            })),
          );
        }
      } catch (err) {
        if (!cancelled)
          setLoadError(err instanceof Error ? err.message : 'Failed to load requests');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const filteredRequests = mockRequests.filter(r => {
    const statusMatch = selectedStatus === 'all' || r.status === selectedStatus;
    const priorityMatch = selectedPriority === 'all' || r.priority === selectedPriority;
    const deptMatch = selectedDepartment === 'all' || r.department === selectedDepartment;
    return statusMatch && priorityMatch && deptMatch;
  });

  const stats = useMemo(() => ({
    total: mockRequests.length,
    pending: mockRequests.filter(r => r.status === 'pending').length,
    approved: mockRequests.filter(r => r.status === 'approved').length,
    fulfilled: mockRequests.filter(r => r.status === 'fulfilled').length
  }), [mockRequests]);

  const statusColors = {
    pending: 'bg-yellow-100 text-yellow-700',
    approved: 'bg-blue-100 text-blue-700',
    rejected: 'bg-red-100 text-red-700',
    fulfilled: 'bg-green-100 text-green-700'
  };

  const priorityColors = {
    low: 'bg-gray-100 text-gray-700',
    medium: 'bg-blue-100 text-blue-700',
    high: 'bg-orange-100 text-orange-700',
    urgent: 'bg-red-100 text-red-700'
  };

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Asset Requests</h1>
        <p className="text-sm text-gray-600 mt-1">Manage employee asset requests</p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading requests…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}
      {actionError && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {actionError}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Total Requests</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Pending</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.pending}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Approved</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.approved}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Fulfilled</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.fulfilled}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Status</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="fulfilled">Fulfilled</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
            <select value={selectedPriority} onChange={(e) => setSelectedPriority(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Priorities</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
            <select value={selectedDepartment} onChange={(e) => setSelectedDepartment(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Departments</option>
              <option value="Sales">Sales</option>
              <option value="IT">IT</option>
              <option value="HR">HR</option>
              <option value="Marketing">Marketing</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button onClick={() => setShowCreateForm(true)} className="w-full">
              <ShoppingBag />
              New Request
            </Button>
          </div>
        </div>
      </div>

      {/* Requests List */}
      <div className="space-y-2">
        {filteredRequests.map(request => (
          <div key={request.id} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex-shrink-0 text-gray-400">
                    <Package className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">{request.assetName}</h3>
                    <p className="text-sm text-gray-600">Request ID: {request.requestId}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`px-2 py-1 text-xs font-semibold rounded ${priorityColors[request.priority]}`}>
                    {(request.priority ?? '').charAt(0).toUpperCase() + (request.priority ?? '').slice(1)} Priority
                  </span>
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[request.status]}`}>
                    {(request.status ?? '').charAt(0).toUpperCase() + (request.status ?? '').slice(1)}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-500 font-medium mb-1">Quantity</p>
                <p className="text-xl font-semibold text-gray-900">{request.quantity}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2 py-3 border-y border-gray-200">
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Requester</p>
                <p className="text-sm font-semibold text-gray-900 flex items-center gap-1">
                  <User className="h-4 w-4" />
                  {request.requester}
                </p>
                <p className="text-xs text-gray-600">{request.employeeCode} • {request.department}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Request Date</p>
                <p className="text-sm font-semibold text-gray-900 flex items-center gap-1">
                  <Calendar className="h-4 w-4" />
                  {dateText(request.requestDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Asset Type</p>
                <p className="text-sm font-semibold text-gray-900">{(request.assetType ?? '').charAt(0).toUpperCase() + (request.assetType ?? '').slice(1)}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Purpose</p>
                <p className="text-sm text-gray-700">{request.purpose}</p>
              </div>
            </div>

            {(request.approver || request.remarks) && (
              <div className="bg-gray-50 rounded-lg p-3 mb-2">
                {request.approver && (
                  <div className="mb-2">
                    <p className="text-xs text-gray-500 font-medium mb-1">Approval Details</p>
                    <p className="text-sm text-gray-700">
                      Approved by: {request.approver} on {request.approvalDate && dateText(request.approvalDate, 'en-IN')}
                    </p>
                    {request.fulfillmentDate && (
                      <p className="text-sm text-green-600">
                        Fulfilled on: {dateText(request.fulfillmentDate, 'en-IN')}
                      </p>
                    )}
                  </div>
                )}
                {request.remarks && (
                  <div>
                    <p className="text-xs text-gray-500 font-medium mb-1">Remarks</p>
                    <p className="text-sm text-gray-700">{request.remarks}</p>
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setDetailRequest(request)}
              >
                View Details
              </Button>
              {request.status === 'pending' && (
                <>
                  <Button
                    onClick={() => handleApprove(request)}
                    disabled={busyId === request.id}
                  >
                    {busyId === request.id ? 'Working…' : 'Approve'}
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => handleReject(request)}
                    disabled={busyId === request.id}
                  >
                    Reject
                  </Button>
                </>
              )}
              {request.status === 'approved' && (
                <Button
                  onClick={() => handleFulfill(request)}
                  disabled={busyId === request.id}
                >
                  {busyId === request.id ? 'Working…' : 'Mark as Fulfilled'}
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      {showCreateForm && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 px-3 py-2 flex items-center justify-between rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
              <h2 className="text-base font-semibold">New Asset Request</h2>
              <button onClick={() => setShowCreateForm(false)} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
                <XCircle className="h-4 w-4" />
              </button>
            </div>
            <div className="p-3 space-y-3">
              {createError && (
                <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  <AlertCircle className="h-4 w-4" />
                  {createError}
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Asset Name</label>
                  <input value={createForm.assetName} onChange={(e) => setCreateForm({ ...createForm, assetName: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" placeholder="e.g. Dell Laptop" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Asset Type</label>
                  <select value={createForm.assetType} onChange={(e) => setCreateForm({ ...createForm, assetType: e.target.value as AssetRequest['assetType'] })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                    <option value="laptop">Laptop</option>
                    <option value="desktop">Desktop</option>
                    <option value="mobile">Mobile</option>
                    <option value="monitor">Monitor</option>
                    <option value="furniture">Furniture</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Quantity</label>
                  <input type="number" min="1" value={createForm.quantity} onChange={(e) => setCreateForm({ ...createForm, quantity: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
                  <select value={createForm.priority} onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value as AssetRequest['priority'] })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Requester</label>
                  <input value={createForm.requester} onChange={(e) => setCreateForm({ ...createForm, requester: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Employee Code</label>
                  <input value={createForm.employeeCode} onChange={(e) => setCreateForm({ ...createForm, employeeCode: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                  <select value={createForm.department} onChange={(e) => setCreateForm({ ...createForm, department: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                    <option value="">Select Department</option>
                    <option value="Sales">Sales</option>
                    <option value="IT">IT</option>
                    <option value="HR">HR</option>
                    <option value="Marketing">Marketing</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Purpose</label>
                  <input value={createForm.purpose} onChange={(e) => setCreateForm({ ...createForm, purpose: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" placeholder="Reason for request" />
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <Button onClick={handleCreate} disabled={isCreating} className="flex-1">
                  {isCreating ? 'Submitting…' : 'Submit Request'}
                </Button>
                <Button variant="outline" onClick={() => { setShowCreateForm(false); setCreateError(null); setCreateForm(emptyCreateForm); }}>
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {detailRequest && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3" onClick={() => setDetailRequest(null)}>
          <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 px-3 py-2 flex items-center justify-between rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
              <h2 className="text-base font-semibold">Request Details</h2>
              <button onClick={() => setDetailRequest(null)} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
                <XCircle className="h-4 w-4" />
              </button>
            </div>
            <div className="p-3 space-y-2">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">{detailRequest.assetName}</h3>
                <p className="text-sm text-gray-600">Request ID: {detailRequest.requestId}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div><p className="text-xs text-gray-500">Requester</p><p className="font-medium text-gray-900">{detailRequest.requester} ({detailRequest.employeeCode})</p></div>
                <div><p className="text-xs text-gray-500">Department</p><p className="font-medium text-gray-900">{detailRequest.department}</p></div>
                <div><p className="text-xs text-gray-500">Asset Type</p><p className="font-medium text-gray-900 capitalize">{detailRequest.assetType}</p></div>
                <div><p className="text-xs text-gray-500">Quantity</p><p className="font-medium text-gray-900">{detailRequest.quantity}</p></div>
                <div><p className="text-xs text-gray-500">Priority</p><p className="font-medium text-gray-900 capitalize">{detailRequest.priority}</p></div>
                <div><p className="text-xs text-gray-500">Status</p><p className="font-medium text-gray-900 capitalize">{detailRequest.status}</p></div>
                <div><p className="text-xs text-gray-500">Request Date</p><p className="font-medium text-gray-900">{detailRequest.requestDate}</p></div>
                {detailRequest.approver && <div><p className="text-xs text-gray-500">Approver</p><p className="font-medium text-gray-900">{detailRequest.approver}</p></div>}
              </div>
              <div><p className="text-xs text-gray-500">Purpose</p><p className="text-sm text-gray-700">{detailRequest.purpose}</p></div>
              {detailRequest.remarks && <div><p className="text-xs text-gray-500">Remarks</p><p className="text-sm text-gray-700">{detailRequest.remarks}</p></div>}
              <button onClick={() => setDetailRequest(null)} className="w-full bg-gray-600 text-white py-3 rounded-lg hover:bg-gray-700 font-semibold">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
