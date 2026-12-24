'use client';

import { Button } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import React, { useState } from 'react';
import {
  Shield,
  CheckCircle,
  XCircle,
  Clock,
  AlertCircle,
  ArrowRight,
  ThumbsUp,
  ThumbsDown,
  Bell,
  Eye,
  Edit,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { currencySign } from '@/lib/currency';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'escalated' | 'withdrawn';
export type ApproverRole = 'estimator' | 'lead_estimator' | 'manager' | 'director' | 'vp' | 'cfo';

export interface Approver {
  id: string;
  name: string;
  email: string;
  role: ApproverRole;
  order: number;
  status: 'pending' | 'approved' | 'rejected' | 'skipped';
  respondedAt?: string;
  comments?: string;
  declineReason?: string;
}

export interface ApprovalThreshold {
  id: string;
  name: string;
  description: string;
  condition: {
    type: 'estimate_value' | 'margin_percent' | 'risk_score' | 'custom';
    operator: 'greater_than' | 'less_than' | 'between';
    value: number | [number, number];
  };
  requiredApprovers: {
    role: ApproverRole;
    count: number;
    parallel?: boolean;
  }[];
  autoEscalateAfterHours?: number;
  priority: 'low' | 'medium' | 'high' | 'critical';
}

export interface ApprovalRequest {
  id: string;
  estimateId: string;
  estimateName: string;
  estimateValue: number;
  marginPercent: number;
  requestedBy: string;
  requestedAt: string;
  status: ApprovalStatus;
  approvers: Approver[];
  threshold: ApprovalThreshold;
  currentLevel: number;
  totalLevels: number;
  dueDate?: string;
  escalatedAt?: string;
  notes?: string;
  attachments?: string[]; currency?: string;
}

export interface WorkflowApprovalsProps {
  requests: ApprovalRequest[];
  thresholds: ApprovalThreshold[];
  currentUserRole?: ApproverRole;
  onApprove?: (requestId: string, comments?: string) => void;
  onReject?: (requestId: string, reason: string) => void;
  onEscalate?: (requestId: string) => void;
  onWithdraw?: (requestId: string) => void;
  onSendReminder?: (requestId: string, approverId: string) => void;
  onViewDetails?: (requestId: string) => void;
  onCreateThreshold?: () => void;
  onEditThreshold?: (thresholdId: string) => void;
  className?: string;
}

export const WorkflowApprovals: React.FC<WorkflowApprovalsProps> = ({
  requests,
  thresholds,
  currentUserRole,
  onApprove,
  onReject,
  onEscalate,
  onWithdraw,
  onSendReminder,
  onViewDetails,
  onCreateThreshold,
  onEditThreshold,
  className = '',
}) => {
  const [activeTab, setActiveTab] = useState<'requests' | 'thresholds'>('requests');
  const [filter, setFilter] = useState<string>('all');
  const [expandedRequests, setExpandedRequests] = useState<Set<string>>(new Set());
  const [rejectingRequest, setRejectingRequest] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const getRoleLabel = (role: ApproverRole): string => {
    const labels: Record<ApproverRole, string> = {
      estimator: 'Estimator',
      lead_estimator: 'Lead Estimator',
      manager: 'Manager',
      director: 'Director',
      vp: 'VP',
      cfo: 'CFO',
    };
    return labels[role];
  };

  const getStatusConfig = (status: ApprovalStatus) => {
    switch (status) {
      case 'pending':
        return { icon: Clock, color: 'text-yellow-600', bg: 'bg-yellow-50', border: 'border-yellow-200', label: 'Pending' };
      case 'approved':
        return { icon: CheckCircle, color: 'text-green-600', bg: 'bg-green-50', border: 'border-green-200', label: 'Approved' };
      case 'rejected':
        return { icon: XCircle, color: 'text-red-600', bg: 'bg-red-50', border: 'border-red-200', label: 'Rejected' };
      case 'escalated':
        return { icon: AlertCircle, color: 'text-orange-600', bg: 'bg-orange-50', border: 'border-orange-200', label: 'Escalated' };
      case 'withdrawn':
        return { icon: XCircle, color: 'text-gray-600', bg: 'bg-gray-50', border: 'border-gray-200', label: 'Withdrawn' };
    }
  };

  const filteredRequests = requests.filter((req) => {
    if (filter === 'all') return true;
    if (filter === 'my-approvals' && currentUserRole) {
      return (req.approvers ?? []).some((a) => a.role === currentUserRole && a.status === 'pending');
    }
    return req.status === filter;
  });

  const stats = {
    total: requests.length,
    pending: requests.filter((r) => r.status === 'pending').length,
    approved: requests.filter((r) => r.status === 'approved').length,
    rejected: requests.filter((r) => r.status === 'rejected').length,
    myPending: currentUserRole
      ? requests.filter((r) => (r.approvers ?? []).some((a) => a.role === currentUserRole && a.status === 'pending')).length
      : 0,
  };

  const toggleExpanded = (requestId: string) => {
    setExpandedRequests((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(requestId)) {
        newSet.delete(requestId);
      } else {
        newSet.add(requestId);
      }
      return newSet;
    });
  };

  const handleReject = (requestId: string) => {
    if (rejectReason.trim() && onReject) {
      onReject(requestId, rejectReason);
      setRejectingRequest(null);
      setRejectReason('');
    }
  };

  return (
    <div className={`space-y-2 ${className}`}>
      {/* Stats */}
      <div className="grid grid-cols-5 gap-2">
        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <p className="text-sm">Total Requests</p>
          <p className="text-xl font-semibold">{stats.total}</p>
        </div>
        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <p className="text-sm">Pending</p>
          <p className="text-xl font-semibold">{stats.pending}</p>
        </div>
        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <p className="text-sm">Approved</p>
          <p className="text-xl font-semibold">{stats.approved}</p>
        </div>
        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <p className="text-sm">Rejected</p>
          <p className="text-xl font-semibold">{stats.rejected}</p>
        </div>
        {currentUserRole && (
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <p className="text-sm">My Pending</p>
            <p className="text-xl font-semibold">{stats.myPending}</p>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="flex border-b border-gray-200">
          <button
            onClick={() => setActiveTab('requests')}
            className={`flex-1 px-3 py-2 font-semibold transition-colors ${
              activeTab === 'requests' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Approval Requests ({requests.length})
          </button>
          <button
            onClick={() => setActiveTab('thresholds')}
            className={`flex-1 px-3 py-2 font-semibold transition-colors ${
              activeTab === 'thresholds' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Approval Thresholds ({thresholds.length})
          </button>
        </div>

        {/* Requests Tab */}
        {activeTab === 'requests' && (
          <div className="p-3">
            {/* Filters */}
            <div className="flex items-center space-x-2 mb-2">
              {['all', 'my-approvals', 'pending', 'approved', 'rejected'].map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    filter === f ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {f === 'my-approvals' ? 'My Approvals' : f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              ))}
            </div>

            {/* Requests List */}
            <div className="space-y-2">
              {filteredRequests.map((request) => {
                const statusConfig = getStatusConfig(request.status);
                const StatusIcon = statusConfig.icon;
                const isExpanded = expandedRequests.has(request.id);
                const canApprove = currentUserRole && (request.approvers ?? []).some((a) => a.role === currentUserRole && a.status === 'pending');

                return (
                  <div key={request.id} className="bg-white border-2 border-gray-200 rounded-lg">
                    <div className="p-3">
                      <div className="flex items-start justify-between">
                        <div className="flex items-start space-x-3 flex-1">
                          <div className={`p-3 rounded-lg ${statusConfig.bg}`}>
                            <StatusIcon className={`h-6 w-6 ${statusConfig.color}`} />
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center space-x-3 mb-2">
                              <h3 className="text-sm font-semibold text-gray-900">{request.estimateName}</h3>
                              <span className={`px-1.5 py-0.5 rounded text-xs font-semibold border ${statusConfig.bg} ${statusConfig.color} ${statusConfig.border}`}>
                                {statusConfig.label}
                              </span>
                            </div>

                            <div className="grid grid-cols-3 gap-2 mb-2">
                              <div>
                                <p className="text-xs text-gray-500">Estimate Value</p>
                                <p className="text-sm font-semibold text-gray-900">{currencySign(request.currency)}{(request.estimateValue ?? 0).toLocaleString()}</p>
                              </div>
                              <div>
                                <p className="text-xs text-gray-500">Margin</p>
                                <p className="text-sm font-semibold text-green-600">{request.marginPercent}%</p>
                              </div>
                              <div>
                                <p className="text-xs text-gray-500">Progress</p>
                                <p className="text-sm font-semibold text-blue-600">
                                  {request.currentLevel}/{request.totalLevels} Levels
                                </p>
                              </div>
                            </div>

                            {/* Approval Chain */}
                            <div className="flex items-center space-x-2 mb-2">
                              {(request.approvers ?? []).map((approver, idx) => (
                                <div key={approver.id} className="flex items-center">
                                  {idx > 0 && <ArrowRight className="h-3 w-3 text-gray-400 mx-1" />}
                                  <div
                                    className={`px-2 py-1 rounded text-xs font-semibold ${
                                      approver.status === 'approved'
                                        ? 'bg-green-100 text-green-700'
                                        : approver.status === 'rejected'
                                        ? 'bg-red-100 text-red-700'
                                        : 'bg-yellow-100 text-yellow-700'
                                    }`}
                                    title={approver.name}
                                  >
                                    {getRoleLabel(approver.role)}
                                  </div>
                                </div>
                              ))}
                            </div>

                            <p className="text-xs text-gray-600">
                              Requested by {request.requestedBy} on {dateTimeText(request.requestedAt)}
                            </p>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center space-x-2 ml-4">
                          {canApprove && onApprove && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onApprove(request.id)}
                              title="Approve"
                            >
                              <ThumbsUp />
                            </Button>
                          )}
                          {canApprove && onReject && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setRejectingRequest(request.id)}
                              className="text-red-700"
                              title="Reject"
                            >
                              <ThumbsDown />
                            </Button>
                          )}
                          {onViewDetails && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onViewDetails(request.id)}
                              title="View Details"
                            >
                              <Eye />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            onClick={() => toggleExpanded(request.id)}
                          >
                            {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </Button>
                        </div>
                      </div>

                      {/* Reject Form */}
                      {rejectingRequest === request.id && (
                        <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                          <label className="block text-sm font-semibold text-red-900 mb-2">Rejection Reason (Required)</label>
                          <textarea
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            className="py-1.5 w-full border-red-300 mb-2 rounded border border-gray-300 px-2 text-sm"
                            rows={3}
                            placeholder="Please provide a reason for rejection..."
                          />
                          <div className="flex items-center space-x-2">
                            <Button
                              variant="destructive"
                              onClick={() => handleReject(request.id)}
                              disabled={!rejectReason.trim()}
                            >
                              Confirm Rejection
                            </Button>
                            <Button
                              variant="outline"
                              onClick={() => {
                                setRejectingRequest(null);
                                setRejectReason('');
                              }}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Expanded Details */}
                    {isExpanded && (
                      <div className="border-t border-gray-200 p-3 bg-gray-50">
                        <h4 className="text-sm font-semibold text-gray-900 mb-2">Approver Details</h4>
                        <div className="space-y-2">
                          {(request.approvers ?? []).map((approver) => (
                            <div key={approver.id} className="flex items-start space-x-3 bg-white p-3 rounded border border-gray-200">
                              <div
                                className={`w-8 h-8 rounded-full flex items-center justify-center ${
                                  approver.status === 'approved'
                                    ? 'bg-green-100 text-green-600'
                                    : approver.status === 'rejected'
                                    ? 'bg-red-100 text-red-600'
                                    : 'bg-yellow-100 text-yellow-600'
                                }`}
                              >
                                {approver.status === 'approved' ? (
                                  <CheckCircle className="h-4 w-4" />
                                ) : approver.status === 'rejected' ? (
                                  <XCircle className="h-4 w-4" />
                                ) : (
                                  <Clock className="h-4 w-4" />
                                )}
                              </div>
                              <div className="flex-1">
                                <p className="text-sm font-semibold text-gray-900">{approver.name}</p>
                                <p className="text-xs text-gray-600">{getRoleLabel(approver.role)}</p>
                                {approver.respondedAt && (
                                  <p className="text-xs text-gray-500 mt-1">{dateTimeText(approver.respondedAt)}</p>
                                )}
                                {approver.comments && <p className="text-xs text-gray-700 mt-1 italic">"{approver.comments}"</p>}
                                {approver.declineReason && (
                                  <p className="text-xs text-red-700 mt-1">
                                    <strong>Reason:</strong> {approver.declineReason}
                                  </p>
                                )}
                              </div>
                              {onSendReminder && approver.status === 'pending' && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => onSendReminder(request.id, approver.id)}
                                  title="Send Reminder"
                                >
                                  <Bell />
                                </Button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {filteredRequests.length === 0 && (
              <div className="text-center py-6">
                <Shield className="h-5 w-5 text-gray-400 mb-3" />
                <p className="text-gray-600">No approval requests found</p>
              </div>
            )}
          </div>
        )}

        {/* Thresholds Tab */}
        {activeTab === 'thresholds' && (
          <div className="p-3">
            <div className="flex justify-between items-center mb-2">
              <h3 className="text-sm font-semibold text-gray-900">Approval Thresholds</h3>
              {onCreateThreshold && (
                <Button
                  onClick={onCreateThreshold}
                >
                  <Shield />
                  <span>New Threshold</span>
                </Button>
              )}
            </div>

            <div className="space-y-2">
              {thresholds.map((threshold) => (
                <div key={threshold.id} className="bg-white border-2 border-gray-200 rounded-lg p-3">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <h4 className="text-sm font-semibold text-gray-900 mb-1">{threshold.name}</h4>
                      <p className="text-sm text-gray-600 mb-2">{threshold.description}</p>

                      <div className="bg-blue-50 border border-blue-200 rounded p-3 mb-2">
                        <p className="text-xs font-semibold text-blue-900">Condition:</p>
                        <p className="text-sm text-blue-800">
                          When {(threshold.condition.type ?? '').replace('_', ' ')} {(threshold.condition.operator ?? '').replace('_', ' ')}{' '}
                          {Array.isArray(threshold.condition.value)
                            ? `${threshold.condition.value[0]} and ${threshold.condition.value[1]}`
                            : threshold.condition.value}
                        </p>
                      </div>

                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-semibold text-gray-700">Required Approvers:</span>
                        {(threshold.requiredApprovers ?? []).map((req, idx) => (
                          <div key={idx} className="flex items-center space-x-1">
                            {idx > 0 && <ArrowRight className="h-3 w-3 text-gray-400" />}
                            <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded text-xs font-semibold">
                              {req.count}x {getRoleLabel(req.role)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {onEditThreshold && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => onEditThreshold(threshold.id)}
                        title="Edit"
                      >
                        <Edit />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
