'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import {
  UserPlus,
  Users,
  CheckCircle,
  Clock,
  XCircle,
  TrendingUp,
  AlertCircle,
  X,
  Eye,
  ThumbsUp,
  ThumbsDown,
  Pause,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { HrSelfServiceService } from '@/services/hr-self-service.service';
import { EmptyState } from '@/components/ui/EmptyState';
import { compactMoney, currencySign } from '@/lib/currency';

interface RehireCandidate {
  id: string;
  employeeCode: string;
  name: string;
  previousDesignation: string;
  department: string;
  exitDate: string;
  exitReason: string;
  tenure: string;
  proposedDesignation: string;
  proposedDepartment: string;
  proposedCTC: number;
  requestedBy: string;
  requestDate: string;
  status: 'pending' | 'approved' | 'rejected' | 'on_hold';
  eligibilityScore: number;
  performanceRating: string;
  noticePeriodServed: boolean;
  pendingDues: boolean;
  backgroundCheckStatus: 'pending' | 'cleared' | 'issues';
  comments?: string;
}

export default function Page() {
  const { toast } = useToast();
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [showHoldModal, setShowHoldModal] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<RehireCandidate | null>(null);
  const [approveFormData, setApproveFormData] = useState({
    joiningDate: '',
    offerCTC: 0,
    approvalRemarks: ''
  });
  const [rejectFormData, setRejectFormData] = useState({
    rejectionReason: '',
    detailedRemarks: ''
  });
  const [holdFormData, setHoldFormData] = useState({
    holdReason: '',
    expectedResolutionDate: '',
    remarks: ''
  });
  const [rows, setRows] = useState<RehireCandidate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = await HrSelfServiceService.getAlumni({ kind: 'rehire' });
        const mapped: RehireCandidate[] = raw.map((r) => ({
          id: r.id,
          employeeCode: r.employeeCode ?? '',
          name: r.name ?? '',
          previousDesignation: r.previousDesignation ?? '',
          department: r.department ?? '',
          exitDate: r.exitDate ?? '',
          exitReason: r.reasonForLeaving ?? '',
          tenure: r.tenure ?? '',
          proposedDesignation: r.proposedDesignation ?? '',
          proposedDepartment: r.proposedDepartment ?? '',
          proposedCTC: Number(r.proposedCTC ?? 0),
          requestedBy: r.requestedBy ?? '',
          requestDate: r.requestDate ?? '',
          status: (r.status as RehireCandidate['status']) ?? 'pending',
          eligibilityScore: Number(r.eligibilityScore ?? 0),
          performanceRating: r.performanceRating ?? '',
          noticePeriodServed: false,
          pendingDues: false,
          backgroundCheckStatus: (r.backgroundCheckStatus as RehireCandidate['backgroundCheckStatus']) ?? 'pending',
          comments: r.comments ?? undefined,
        }));
        if (!cancelled) setRows(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load rehire candidates');
          setRows([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const filteredCandidates = rows.filter(c =>
    selectedStatus === 'all' || c.status === selectedStatus
  );

  const stats = {
    total: rows.length,
    pending: rows.filter(c => c.status === 'pending').length,
    approved: rows.filter(c => c.status === 'approved').length,
    rejected: rows.filter(c => c.status === 'rejected').length,
    avgEligibilityScore: rows.length
      ? Math.round(rows.reduce((sum, c) => sum + (Number(c.eligibilityScore) || 0), 0) / (rows.length || 1))
      : 0
  };

  const statusColors = {
    pending: 'bg-yellow-100 text-yellow-700',
    approved: 'bg-green-100 text-green-700',
    rejected: 'bg-red-100 text-red-700',
    on_hold: 'bg-orange-100 text-orange-700'
  };

  const getEligibilityColor = (score: number) => {
    if (score >= 90) return 'text-green-600';
    if (score >= 75) return 'text-blue-600';
    if (score >= 60) return 'text-orange-600';
    return 'text-red-600';
  };

  const handleViewDetails = (candidate: RehireCandidate) => {
    setSelectedCandidate(candidate);
    setShowDetailsModal(true);
  };

  const handleApprove = (candidate: RehireCandidate) => {
    setSelectedCandidate(candidate);
    setApproveFormData({
      joiningDate: '',
      offerCTC: candidate.proposedCTC,
      approvalRemarks: ''
    });
    setShowApproveModal(true);
  };

  const handleReject = (candidate: RehireCandidate) => {
    setSelectedCandidate(candidate);
    setRejectFormData({
      rejectionReason: '',
      detailedRemarks: ''
    });
    setShowRejectModal(true);
  };

  const handleHold = (candidate: RehireCandidate) => {
    setSelectedCandidate(candidate);
    setHoldFormData({
      holdReason: '',
      expectedResolutionDate: '',
      remarks: ''
    });
    setShowHoldModal(true);
  };

  const submitApproval = async () => {
    if (!selectedCandidate) return;
    if (!approveFormData.joiningDate || !approveFormData.approvalRemarks.trim()) {
      toast({ title: 'Missing details', description: 'Enter joining date and approval remarks.', variant: 'destructive' });
      return;
    }
    setSubmitting(true);
    try {
      await HrSelfServiceService.updateAlumni(selectedCandidate.id, {
        status: 'approved',
        proposedCTC: approveFormData.offerCTC,
        comments: approveFormData.approvalRemarks,
        details: { joiningDate: approveFormData.joiningDate, offerCTC: approveFormData.offerCTC },
      });
      toast({ title: 'Rehire Approved', description: `${selectedCandidate.name}'s rehire request has been approved.` });
      setShowApproveModal(false);
      setReloadKey((k) => k + 1);
    } catch (err) {
      toast({ title: 'Approval failed', description: err instanceof Error ? err.message : 'Could not approve request.', variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  };

  const submitRejection = async () => {
    if (!selectedCandidate) return;
    if (!rejectFormData.rejectionReason || !rejectFormData.detailedRemarks.trim()) {
      toast({ title: 'Missing details', description: 'Select a reason and enter remarks.', variant: 'destructive' });
      return;
    }
    setSubmitting(true);
    try {
      await HrSelfServiceService.updateAlumni(selectedCandidate.id, {
        status: 'rejected',
        comments: `${rejectFormData.rejectionReason}: ${rejectFormData.detailedRemarks}`,
      });
      toast({ title: 'Rehire Rejected', description: `${selectedCandidate.name}'s rehire request has been rejected.` });
      setShowRejectModal(false);
      setReloadKey((k) => k + 1);
    } catch (err) {
      toast({ title: 'Rejection failed', description: err instanceof Error ? err.message : 'Could not reject request.', variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  };

  const submitHold = async () => {
    if (!selectedCandidate) return;
    if (!holdFormData.holdReason || !holdFormData.expectedResolutionDate || !holdFormData.remarks.trim()) {
      toast({ title: 'Missing details', description: 'Fill in all hold fields.', variant: 'destructive' });
      return;
    }
    setSubmitting(true);
    try {
      await HrSelfServiceService.updateAlumni(selectedCandidate.id, {
        status: 'on_hold',
        comments: `${holdFormData.holdReason}: ${holdFormData.remarks}`,
        details: { expectedResolutionDate: holdFormData.expectedResolutionDate },
      });
      toast({ title: 'Request On Hold', description: `${selectedCandidate.name}'s rehire request has been put on hold.` });
      setShowHoldModal(false);
      setReloadKey((k) => k + 1);
    } catch (err) {
      toast({ title: 'Hold failed', description: err instanceof Error ? err.message : 'Could not hold request.', variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-3">
      {/* Header */}
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Alumni Rehire Process</h1>
        <p className="text-sm text-gray-600 mt-1">Manage rehiring requests for former employees</p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading rehire candidates…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Requests</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Pending</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.pending}</p>
            </div>
            <Clock className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Approved</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.approved}</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Rejected</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.rejected}</p>
            </div>
            <XCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Score</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.avgEligibilityScore}</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="flex gap-2">
          {['all', 'pending', 'approved', 'on_hold', 'rejected'].map(status => (
            <button
              key={status}
              onClick={() => setSelectedStatus(status)}
              className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
                selectedStatus === status
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {status === 'all' ? 'All Requests' : status.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Rehire Requests Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid emptyText={null}>
            <thead>
              <tr>
                <th>
                  Candidate
                </th>
                <th>
                  Previous Role
                </th>
                <th>
                  Proposed Role
                </th>
                <th>
                  Eligibility
                </th>
                <th>
                  Status
                </th>
                <th>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredCandidates.map(candidate => (
                <tr key={candidate.id}>
                  <td>
                    <div>
                      <div className="font-semibold text-gray-900">{candidate.name}</div>
                      <div className="text-gray-600">{candidate.employeeCode}</div>
                      <div className="text-xs text-gray-500">Exit: {candidate.exitDate}</div>
                    </div>
                  </td>
                  <td>
                    <div>
                      <div className="font-medium text-gray-900">{candidate.previousDesignation}</div>
                      <div className="text-xs text-gray-600">{candidate.department}</div>
                      <div className="text-xs text-gray-500">Tenure: {candidate.tenure}</div>
                    </div>
                  </td>
                  <td>
                    <div>
                      <div className="font-medium text-gray-900">{candidate.proposedDesignation}</div>
                      <div className="text-xs text-gray-600">{candidate.proposedDepartment}</div>
                      <div className="text-xs text-gray-900 font-semibold">
                        {compactMoney(Number(candidate.proposedCTC) || 0)}
                      </div>
                    </div>
                  </td>
                  <td>
                    <div>
                      <div className={`text-xl font-semibold ${getEligibilityColor(candidate.eligibilityScore)}`}>
                        {candidate.eligibilityScore}
                      </div>
                      <div className="text-xs text-gray-600">{candidate.performanceRating}</div>
                      <div className="flex gap-1 mt-1">
                        {candidate.noticePeriodServed && (
                          <span className="px-2 py-0.5 bg-green-100 text-green-700 text-xs rounded">
                            Notice Served
                          </span>
                        )}
                        {candidate.pendingDues && (
                          <span className="px-2 py-0.5 bg-red-100 text-red-700 text-xs rounded">
                            Dues Pending
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[candidate.status]}`}>
                      {(candidate.status ?? '').split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleViewDetails(candidate)}
                        className="h-7 w-7"
                        title="View Details"
                      >
                        <Eye />
                      </Button>
                      {candidate.status === 'pending' && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleApprove(candidate)}
                            className="h-7 w-7"
                            title="Approve"
                          >
                            <ThumbsUp />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleHold(candidate)}
                            className="h-7 w-7"
                            title="Put On Hold"
                          >
                            <Pause />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleReject(candidate)}
                            className="h-7 w-7"
                            title="Reject"
                          >
                            <ThumbsDown />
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
      </div>

      {filteredCandidates.length === 0 && !isLoading && (
        <div className="bg-white rounded-lg border border-gray-200 mt-3">
          <EmptyState
            icon={UserPlus}
            title={rows.length === 0 ? 'No rehire requests yet' : 'No rehire requests found'}
            description={rows.length === 0 ? 'Rehire requests will appear here once submitted.' : 'No requests match the selected filter.'}
          />
        </div>
      )}

      {/* Eligibility Criteria Info */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mt-3">
        <div className="flex items-start gap-3">
          <AlertCircle className="h-4 w-4 text-blue-600 mt-0.5" />
          <div>
            <h4 className="font-semibold text-blue-900 mb-2">Rehire Eligibility Criteria</h4>
            <ul className="text-sm text-blue-800 space-y-1">
              <li>• Minimum eligibility score: 70/100</li>
              <li>• Notice period must be served (full/buyout)</li>
              <li>• No pending dues or clearances</li>
              <li>• Performance rating: Good or above</li>
              <li>• Background verification clearance required</li>
              <li>• Cooling period: Minimum 6 months from exit date</li>
            </ul>
          </div>
        </div>
      </div>

      {/* View Details Modal */}
      {showDetailsModal && selectedCandidate && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="sticky top-0 px-3 py-2 flex items-center justify-between rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
              <div>
                <h2 className="text-base font-semibold">Rehire Request Details</h2>
                <p className="text-sm text-gray-600 mt-1">{selectedCandidate.employeeCode}</p>
              </div>
              <button
                onClick={() => setShowDetailsModal(false)}
                className="text-gray-900 hover:bg-gray-100 rounded-lg p-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-3 space-y-2">
              {/* Candidate Information */}
              <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                <h3 className="font-semibold text-gray-900 mb-2">Candidate Information</h3>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-sm text-gray-600">Name</p>
                    <p className="font-semibold text-gray-900">{selectedCandidate.name}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Employee Code</p>
                    <p className="font-semibold text-gray-900">{selectedCandidate.employeeCode}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Exit Date</p>
                    <p className="font-semibold text-gray-900">{selectedCandidate.exitDate}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Exit Reason</p>
                    <p className="font-semibold text-gray-900">{selectedCandidate.exitReason}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Total Tenure</p>
                    <p className="font-semibold text-gray-900">{selectedCandidate.tenure}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Performance Rating</p>
                    <p className="font-semibold text-green-600">{selectedCandidate.performanceRating}</p>
                  </div>
                </div>
              </div>

              {/* Previous vs Proposed Role */}
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                  <h3 className="font-semibold text-blue-900 mb-2 flex items-center gap-2">
                    Previous Role
                  </h3>
                  <div className="space-y-2">
                    <div>
                      <p className="text-sm text-blue-600">Designation</p>
                      <p className="font-semibold text-blue-900">{selectedCandidate.previousDesignation}</p>
                    </div>
                    <div>
                      <p className="text-sm text-blue-600">Department</p>
                      <p className="font-semibold text-blue-900">{selectedCandidate.department}</p>
                    </div>
                  </div>
                </div>

                <div className="bg-green-50 rounded-lg p-3 border border-green-200">
                  <h3 className="font-semibold text-green-900 mb-2 flex items-center gap-2">
                    Proposed Role
                  </h3>
                  <div className="space-y-2">
                    <div>
                      <p className="text-sm text-green-600">Designation</p>
                      <p className="font-semibold text-green-900">{selectedCandidate.proposedDesignation}</p>
                    </div>
                    <div>
                      <p className="text-sm text-green-600">Department</p>
                      <p className="font-semibold text-green-900">{selectedCandidate.proposedDepartment}</p>
                    </div>
                    <div>
                      <p className="text-sm text-green-600">Proposed CTC</p>
                      <p className="font-semibold text-green-900 text-base">
                        {compactMoney(Number(selectedCandidate.proposedCTC) || 0)} per annum
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Eligibility Assessment */}
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <h3 className="font-semibold text-gray-600 mb-2">Eligibility Assessment</h3>
                <div className="grid grid-cols-3 gap-2">
                  <div className="text-center">
                    <p className="text-sm text-gray-600 mb-1">Eligibility Score</p>
                    <p className={`text-xl font-semibold ${getEligibilityColor(selectedCandidate.eligibilityScore)}`}>
                      {selectedCandidate.eligibilityScore}/100
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-sm text-gray-600 mb-1">Notice Period</p>
                    <p className={`text-base font-semibold ${selectedCandidate.noticePeriodServed ? 'text-gray-600' : 'text-gray-600'}`}>
                      {selectedCandidate.noticePeriodServed ? '✓ Served' : '✗ Not Served'}
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-sm text-gray-600 mb-1">Pending Dues</p>
                    <p className={`text-base font-semibold ${!selectedCandidate.pendingDues ? 'text-gray-600' : 'text-gray-600'}`}>
                      {!selectedCandidate.pendingDues ? '✓ Clear' : '✗ Pending'}
                    </p>
                  </div>
                </div>
                <div className="mt-3">
                  <p className="text-sm text-gray-600 mb-1">Background Check Status</p>
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${
                    selectedCandidate.backgroundCheckStatus === 'cleared' ? 'bg-gray-100 text-gray-600' :
                    selectedCandidate.backgroundCheckStatus === 'pending' ? 'bg-gray-100 text-gray-600' :
                    'bg-gray-100 text-gray-600'
                  }`}>
                    {(selectedCandidate.backgroundCheckStatus ?? '').charAt(0).toUpperCase() + (selectedCandidate.backgroundCheckStatus ?? '').slice(1)}
                  </span>
                </div>
              </div>

              {/* Request Details */}
              <div className="bg-orange-50 rounded-lg p-3 border border-orange-200">
                <h3 className="font-semibold text-orange-900 mb-2">Request Details</h3>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-sm text-orange-600">Requested By</p>
                    <p className="font-semibold text-orange-900">{selectedCandidate.requestedBy}</p>
                  </div>
                  <div>
                    <p className="text-sm text-orange-600">Request Date</p>
                    <p className="font-semibold text-orange-900">{selectedCandidate.requestDate}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-sm text-orange-600">Comments</p>
                    <p className="font-semibold text-orange-900">{selectedCandidate.comments || 'No comments provided'}</p>
                  </div>
                </div>
              </div>

              {/* Current Status */}
              <div className="flex items-center justify-between p-3 bg-gray-100 rounded-lg">
                <span className="text-gray-700 font-medium">Current Status:</span>
                <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[selectedCandidate.status]}`}>
                  {(selectedCandidate.status ?? '').split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
                </span>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="sticky bottom-0 bg-gray-50 px-3 py-2 flex justify-end gap-3 rounded-b-lg border-t">
              {selectedCandidate.status === 'pending' && (
                <>
                  <Button
                    onClick={() => {
                      setShowDetailsModal(false);
                      handleApprove(selectedCandidate);
                    }}
                  >
                    <ThumbsUp />
                    Approve
                  </Button>
                  <Button
                    onClick={() => {
                      setShowDetailsModal(false);
                      handleHold(selectedCandidate);
                    }}
                  >
                    <Pause />
                    Put On Hold
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => {
                      setShowDetailsModal(false);
                      handleReject(selectedCandidate);
                    }}
                  >
                    <ThumbsDown />
                    Reject
                  </Button>
                </>
              )}
              <Button
                variant="outline"
                onClick={() => setShowDetailsModal(false)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Approve Modal */}
      {showApproveModal && selectedCandidate && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="sticky top-0 px-3 py-2 flex items-center justify-between rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
              <div>
                <h2 className="text-base font-semibold">Approve Rehire Request</h2>
                <p className="text-sm text-gray-600 mt-1">{selectedCandidate.name} - {selectedCandidate.employeeCode}</p>
              </div>
              <button
                onClick={() => setShowApproveModal(false)}
                className="text-gray-900 hover:bg-gray-100 rounded-lg p-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-3 space-y-3">
              {/* Proposed Position Summary */}
              <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                <h3 className="font-semibold text-green-900 mb-2">Proposed Position</h3>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-sm text-green-600">Designation</p>
                    <p className="font-semibold text-green-900">{selectedCandidate.proposedDesignation}</p>
                  </div>
                  <div>
                    <p className="text-sm text-green-600">Department</p>
                    <p className="font-semibold text-green-900">{selectedCandidate.proposedDepartment}</p>
                  </div>
                </div>
              </div>

              {/* Approval Form */}
              <div className="space-y-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Expected Joining Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={approveFormData.joiningDate}
                    onChange={(e) => setApproveFormData({...approveFormData, joiningDate: e.target.value})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Offer CTC ({currencySign()} per annum) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    value={approveFormData.offerCTC}
                    onChange={(e) => setApproveFormData({...approveFormData, offerCTC: Number(e.target.value)})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    required
                  />
                  <p className="text-sm text-gray-500 mt-1">
                    Proposed CTC: {compactMoney(Number(selectedCandidate.proposedCTC) || 0)}
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Approval Remarks <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={approveFormData.approvalRemarks}
                    onChange={(e) => setApproveFormData({...approveFormData, approvalRemarks: e.target.value})}
                    className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                    rows={4}
                    placeholder="Enter approval remarks, special conditions, or notes..."
                    required
                  />
                </div>
              </div>

              {/* Info Box */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <div className="flex items-start gap-3">
                  <AlertCircle className="h-4 w-4 text-blue-600 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-blue-900 mb-1">Next Steps After Approval</p>
                    <ul className="text-sm text-blue-800 space-y-1">
                      <li>• Offer letter will be generated automatically</li>
                      <li>• HR will coordinate with the candidate for joining formalities</li>
                      <li>• Background verification (if pending) must be completed before joining</li>
                      <li>• All pending dues (if any) must be cleared before joining</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="sticky bottom-0 bg-gray-50 px-3 py-2 flex justify-end gap-3 rounded-b-lg border-t">
              <Button
                variant="outline"
                onClick={() => setShowApproveModal(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={submitApproval}
                disabled={submitting}
              >
                <CheckCircle />
                {submitting ? 'Saving…' : 'Confirm Approval'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {showRejectModal && selectedCandidate && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="sticky top-0 px-3 py-2 flex items-center justify-between rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
              <div>
                <h2 className="text-base font-semibold">Reject Rehire Request</h2>
                <p className="text-sm text-gray-600 mt-1">{selectedCandidate.name} - {selectedCandidate.employeeCode}</p>
              </div>
              <button
                onClick={() => setShowRejectModal(false)}
                className="text-gray-900 hover:bg-gray-100 rounded-lg p-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-3 space-y-3">
              {/* Candidate Summary */}
              <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                <h3 className="font-semibold text-gray-900 mb-2">Candidate Summary</h3>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-sm text-gray-600">Previous Designation</p>
                    <p className="font-semibold text-gray-900">{selectedCandidate.previousDesignation}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Proposed Designation</p>
                    <p className="font-semibold text-gray-900">{selectedCandidate.proposedDesignation}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Eligibility Score</p>
                    <p className={`font-semibold ${getEligibilityColor(selectedCandidate.eligibilityScore)}`}>
                      {selectedCandidate.eligibilityScore}/100
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Performance Rating</p>
                    <p className="font-semibold text-gray-900">{selectedCandidate.performanceRating}</p>
                  </div>
                </div>
              </div>

              {/* Rejection Form */}
              <div className="space-y-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Rejection Reason <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={rejectFormData.rejectionReason}
                    onChange={(e) => setRejectFormData({...rejectFormData, rejectionReason: e.target.value})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    required
                  >
                    <option value="">Select rejection reason</option>
                    <option value="eligibility_score">Low Eligibility Score</option>
                    <option value="performance_concerns">Performance Concerns</option>
                    <option value="notice_period">Notice Period Not Served</option>
                    <option value="pending_dues">Pending Dues/Clearances</option>
                    <option value="background_check">Background Check Issues</option>
                    <option value="position_filled">Position Already Filled</option>
                    <option value="exit_circumstances">Exit Circumstances</option>
                    <option value="other">Other Reasons</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Detailed Remarks <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={rejectFormData.detailedRemarks}
                    onChange={(e) => setRejectFormData({...rejectFormData, detailedRemarks: e.target.value})}
                    className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                    rows={4}
                    placeholder="Provide detailed explanation for the rejection..."
                    required
                  />
                </div>
              </div>

              {/* Warning Box */}
              <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                <div className="flex items-start gap-3">
                  <AlertCircle className="h-4 w-4 text-red-600 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-red-900 mb-1">Important Notice</p>
                    <ul className="text-sm text-red-800 space-y-1">
                      <li>• This action cannot be undone</li>
                      <li>• The candidate and requesting manager will be notified</li>
                      <li>• Detailed remarks are required for record-keeping</li>
                      <li>• Future rehire requests may be affected</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="sticky bottom-0 bg-gray-50 px-3 py-2 flex justify-end gap-3 rounded-b-lg border-t">
              <Button
                variant="outline"
                onClick={() => setShowRejectModal(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={submitRejection}
                disabled={submitting}
              >
                <XCircle />
                {submitting ? 'Saving…' : 'Confirm Rejection'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Hold Modal */}
      {showHoldModal && selectedCandidate && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="sticky top-0 px-3 py-2 flex items-center justify-between rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
              <div>
                <h2 className="text-base font-semibold">Put Rehire Request On Hold</h2>
                <p className="text-sm text-gray-600 mt-1">{selectedCandidate.name} - {selectedCandidate.employeeCode}</p>
              </div>
              <button
                onClick={() => setShowHoldModal(false)}
                className="text-gray-900 hover:bg-gray-100 rounded-lg p-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-3 space-y-3">
              {/* Candidate Summary */}
              <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                <h3 className="font-semibold text-gray-900 mb-2">Candidate Summary</h3>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-sm text-gray-600">Name</p>
                    <p className="font-semibold text-gray-900">{selectedCandidate.name}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Proposed Role</p>
                    <p className="font-semibold text-gray-900">{selectedCandidate.proposedDesignation}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Request Date</p>
                    <p className="font-semibold text-gray-900">{selectedCandidate.requestDate}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Requested By</p>
                    <p className="font-semibold text-gray-900">{selectedCandidate.requestedBy}</p>
                  </div>
                </div>
              </div>

              {/* Hold Form */}
              <div className="space-y-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Hold Reason <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={holdFormData.holdReason}
                    onChange={(e) => setHoldFormData({...holdFormData, holdReason: e.target.value})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    required
                  >
                    <option value="">Select hold reason</option>
                    <option value="background_verification">Awaiting Background Verification</option>
                    <option value="clearance_pending">Clearance Pending</option>
                    <option value="budget_approval">Budget Approval Pending</option>
                    <option value="position_review">Position Under Review</option>
                    <option value="reference_check">Reference Check in Progress</option>
                    <option value="additional_info">Additional Information Required</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Expected Resolution Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={holdFormData.expectedResolutionDate}
                    onChange={(e) => setHoldFormData({...holdFormData, expectedResolutionDate: e.target.value})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    required
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Estimated date by which the hold reason will be resolved
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Additional Remarks <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={holdFormData.remarks}
                    onChange={(e) => setHoldFormData({...holdFormData, remarks: e.target.value})}
                    className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                    rows={4}
                    placeholder="Provide additional context or action items..."
                    required
                  />
                </div>
              </div>

              {/* Info Box */}
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-3">
                <div className="flex items-start gap-3">
                  <AlertCircle className="h-4 w-4 text-orange-600 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-orange-900 mb-1">While On Hold</p>
                    <ul className="text-sm text-orange-800 space-y-1">
                      <li>• The request will be marked as "On Hold"</li>
                      <li>• Both the candidate and requesting manager will be notified</li>
                      <li>• You can resume processing once the hold reason is resolved</li>
                      <li>• Regular follow-ups will be sent before the expected resolution date</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="sticky bottom-0 bg-gray-50 px-3 py-2 flex justify-end gap-3 rounded-b-lg border-t">
              <Button
                variant="outline"
                onClick={() => setShowHoldModal(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={submitHold}
                disabled={submitting}
              >
                <Pause />
                {submitting ? 'Saving…' : 'Put On Hold'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
