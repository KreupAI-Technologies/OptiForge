'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useMemo, useEffect } from 'react';
import { CheckCircle, XCircle, Clock, Check, X, AlertCircle, Search, Filter, Calendar } from 'lucide-react';
import DataTable from '@/components/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { HrSelfServiceService } from '@/services/hr-self-service.service';
import { currencySign } from '@/lib/currency';

interface OvertimeApproval {
  id: string;
  requestId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  designation: string;
  date: string;
  shiftType: string;
  regularHours: number;
  overtimeHours: number;
  reason: string;
  requestDate: string;
  calculatedAmount: number;
  status: 'pending' | 'approved' | 'rejected';
}

export default function OTApprovalPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('all');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<OvertimeApproval | null>(null);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [decisionNote, setDecisionNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [approvalAction, setApprovalAction] = useState<'approve' | 'reject'>('approve');
  const [rows, setRows] = useState<OvertimeApproval[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadRequests = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const raw = await HrSelfServiceService.getOvertimeRequests('pending');
      const mapped: OvertimeApproval[] = raw.map((r) => ({
        id: r.id,
        requestId: r.requestId ?? '',
        employeeCode: r.employeeCode ?? '',
        employeeName: r.employeeName ?? '',
        department: r.department ?? '',
        designation: r.designation ?? '',
        date: r.date ?? '',
        shiftType: r.shiftType ?? '',
        regularHours: Number(r.regularHours ?? 0),
        overtimeHours: Number(r.overtimeHours ?? 0),
        reason: r.reason ?? '',
        requestDate: r.requestDate ?? '',
        calculatedAmount: Number(r.calculatedAmount ?? 0),
        status: (r.status as OvertimeApproval['status']) ?? 'pending',
      }));
      setRows(mapped);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load overtime approvals');
      setRows([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const handleConfirmAction = async () => {
    if (!selectedRequest) return;
    if (approvalAction === 'reject' && !decisionNote.trim()) {
      setNoteError('Give a reason for the rejection.');
      return;
    }
    setSaving(true);
    setLoadError(null);
    try {
      await HrSelfServiceService.updateOvertimeRequest(selectedRequest.id, {
        status: approvalAction === 'approve' ? 'approved' : 'rejected',
        decisionNote: decisionNote.trim() || null,
      });
      setShowApprovalModal(false);
      setSelectedRequest(null);
      await loadRequests();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to update overtime request');
    } finally {
      setSaving(false);
    }
  };

  const filteredData = useMemo(() => {
    return rows.filter(request => {
      const matchesSearch = (request.employeeName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (request.employeeCode ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (request.requestId ?? '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesDepartment = selectedDepartment === 'all' || request.department === selectedDepartment;
      return matchesSearch && matchesDepartment;
    });
  }, [searchTerm, selectedDepartment, rows]);

  const stats = {
    pending: rows.filter(r => r.status === 'pending').length,
    // Today's approved/rejected counts require a backend aggregate that is not
    // exposed yet (this view only loads pending requests). See NEEDS-BACKEND.
    approvedToday: 0,
    rejectedToday: 0,
    totalHours: rows.reduce((sum, r) => sum + (Number(r.overtimeHours) || 0), 0),
    totalAmount: rows.reduce((sum, r) => sum + (Number(r.calculatedAmount) || 0), 0)
  };

  const handleApprovalAction = (request: OvertimeApproval, action: 'approve' | 'reject') => {
    setSelectedRequest(request);
    setApprovalAction(action);
    setDecisionNote('');
    setNoteError(null);
    setShowApprovalModal(true);
  };

  const columns = [
    { key: 'requestId', label: 'Request ID', sortable: true,
      render: (v: string, row: OvertimeApproval) => (
        <div>
          <div className="font-semibold text-gray-900">{v}</div>
          <div className="text-xs text-gray-500">
            {dateText(row.requestDate, 'en-IN', { day: 'numeric', month: 'short' })}
          </div>
        </div>
      )
    },
    { key: 'employeeName', label: 'Employee', sortable: true,
      render: (v: string, row: OvertimeApproval) => (
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-indigo-100 flex items-center justify-center">
            <span className="text-indigo-600 font-semibold text-sm">{v.split(' ').map(n => n[0]).join('')}</span>
          </div>
          <div>
            <div className="font-medium text-gray-900">{v}</div>
            <div className="text-xs text-gray-500">{row.employeeCode}</div>
          </div>
        </div>
      )
    },
    { key: 'department', label: 'Department', sortable: true,
      render: (v: string, row: OvertimeApproval) => (
        <div>
          <div className="font-medium text-gray-900">{v}</div>
          <div className="text-xs text-gray-500">{row.designation}</div>
        </div>
      )
    },
    { key: 'date', label: 'OT Date', sortable: true,
      render: (v: string, row: OvertimeApproval) => (
        <div>
          <div className="font-medium text-gray-900">
            {dateText(v, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
          </div>
          <div className="text-xs text-gray-500">{row.shiftType}</div>
        </div>
      )
    },
    { key: 'overtimeHours', label: 'Hours', sortable: true,
      render: (v: number) => (
        <div className="flex items-center gap-1 text-blue-700">
          <Clock className="w-4 h-4" />
          <span className="font-semibold">{v} hrs</span>
        </div>
      )
    },
    { key: 'calculatedAmount', label: 'Amount', sortable: true,
      render: (v: number) => (
        <div className="font-semibold text-green-700">{currencySign()}{v.toLocaleString('en-IN')}</div>
      )
    },
    { key: 'reason', label: 'Reason', sortable: false,
      render: (v: string) => (
        <div className="text-sm text-gray-700 max-w-xs truncate">{v}</div>
      )
    },
    { key: 'id', label: 'Actions', sortable: false,
      render: (_: unknown, row: OvertimeApproval) => (
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => handleApprovalAction(row, 'approve')}
          >
            <Check />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => handleApprovalAction(row, 'reject')}
            className="text-red-700"
          >
            <X />
          </Button>
        </div>
      )
    }
  ];

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
          Overtime Approval
        </h1>
        <p className="text-gray-600 mt-2">Review and approve overtime requests</p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading overtime approvals…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-2">
        <div className="bg-white border-2 border-gray-200 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Pending Approval</p>
              <p className="text-xl font-semibold text-yellow-600">{stats.pending}</p>
            </div>
            <Clock className="h-5 w-5 text-yellow-400" />
          </div>
        </div>
        <div className="bg-white border-2 border-gray-200 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Approved Today</p>
              <p className="text-xl font-semibold text-green-600">{stats.approvedToday}</p>
            </div>
            <CheckCircle className="h-5 w-5 text-green-400" />
          </div>
        </div>
        <div className="bg-white border-2 border-gray-200 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Rejected Today</p>
              <p className="text-xl font-semibold text-red-600">{stats.rejectedToday}</p>
            </div>
            <XCircle className="h-5 w-5 text-red-400" />
          </div>
        </div>
        <div className="bg-white border-2 border-gray-200 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Total Hours</p>
              <p className="text-xl font-semibold text-gray-900">{stats.totalHours}</p>
            </div>
            <Clock className="h-5 w-5 text-indigo-400" />
          </div>
        </div>
        <div className="bg-white border-2 border-gray-200 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Total Amount</p>
              <p className="text-xl font-semibold text-green-600">{currencySign()}{(stats.totalAmount ?? 0).toLocaleString('en-IN')}</p>
            </div>
            <Calendar className="h-5 w-5 text-green-400" />
          </div>
        </div>
      </div>

      {/* Alert */}
      {stats.pending > 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-2">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-4 h-4 text-yellow-600" />
            <div>
              <h3 className="font-semibold text-yellow-900">Pending Approvals</h3>
              <p className="text-sm text-yellow-700">
                You have {stats.pending} overtime request{stats.pending > 1 ? 's' : ''} awaiting your approval.
                Please review and take action.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Action Bar */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col md:flex-row gap-2">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 h-4 w-4" />
            <input
              type="text"
              placeholder="Search by employee, code, or request ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center gap-2 px-4 py-2 border rounded-lg transition-colors ${
              showFilters ? 'bg-blue-50 border-blue-300 text-blue-700' : 'border-gray-300 text-gray-700 hover:bg-gray-50'
            }`}
          >
            <Filter className="h-4 w-4" />
            Filters
          </button>
        </div>

        {showFilters && (
          <div className="mt-3 pt-3 border-t">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Department</label>
              <select
                value={selectedDepartment}
                onChange={(e) => setSelectedDepartment(e.target.value)}
                className="h-8 w-full md:w-64 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Departments</option>
                <option value="Production">Production</option>
                <option value="Quality">Quality</option>
                <option value="IT">IT</option>
                <option value="HR">HR</option>
                <option value="Finance">Finance</option>
                <option value="Logistics">Logistics</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Pending Requests Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="px-3 py-2 border-b border-gray-200 bg-gray-50">
          <h3 className="text-sm font-semibold text-gray-900">Pending Requests ({filteredData.length})</h3>
        </div>
        {rows.length === 0 && !isLoading ? (
          <EmptyState
            icon={CheckCircle}
            title="No pending overtime approvals"
            description="There are no overtime requests awaiting your approval right now."
          />
        ) : (
          <DataTable data={filteredData} columns={columns} />
        )}
      </div>

      {/* Approval Modal */}
      {showApprovalModal && selectedRequest && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg max-w-md w-full mx-3">
            <div className="p-3">
              <div className="flex items-center gap-3 mb-2">
                {approvalAction === 'approve' ? (
                  <div className="flex-shrink-0 text-gray-400">
                    <Check className="h-4 w-4" />
                  </div>
                ) : (
                  <div className="flex-shrink-0 text-gray-400">
                    <X className="h-4 w-4" />
                  </div>
                )}
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">
                    {approvalAction === 'approve' ? 'Approve Request' : 'Reject Request'}
                  </h3>
                  <p className="text-sm text-gray-500">{selectedRequest.requestId}</p>
                </div>
              </div>

              <div className="space-y-2 mb-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Employee:</span>
                  <span className="font-medium text-gray-900">{selectedRequest.employeeName}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Department:</span>
                  <span className="font-medium text-gray-900">{selectedRequest.department}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">OT Hours:</span>
                  <span className="font-medium text-gray-900">{selectedRequest.overtimeHours} hours</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Amount:</span>
                  <span className="font-medium text-green-700">{currencySign()}{(selectedRequest.calculatedAmount ?? 0).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Reason:</span>
                  <span className="font-medium text-gray-900">{selectedRequest.reason}</span>
                </div>
              </div>

              <div className="mb-3">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {approvalAction === 'approve' ? 'Approval Comments (Optional)' : 'Rejection Reason'}
                </label>
                <textarea
                  rows={3}
                  value={decisionNote}
                  onChange={(e) => { setDecisionNote(e.target.value); setNoteError(null); }}
                  className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder={approvalAction === 'approve' ? 'Add any comments...' : 'Provide rejection reason...'}
                />
                {noteError && <p className="mt-1 text-sm text-red-600">{noteError}</p>}
              </div>

              <div className="flex gap-3">
                <Button
                  variant="outline"
                  onClick={() => setShowApprovalModal(false)}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <button
                  onClick={handleConfirmAction}
                  disabled={saving}
                  className={`flex-1 px-4 py-2 rounded-lg text-white disabled:opacity-50 ${
                    approvalAction === 'approve' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {approvalAction === 'approve' ? 'Approve' : 'Reject'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
