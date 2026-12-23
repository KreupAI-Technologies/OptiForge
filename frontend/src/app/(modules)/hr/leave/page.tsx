'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { exportToCsv } from '@/lib/export';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import { Search, Filter, Download, CalendarDays, CheckCircle, Clock, XCircle, Loader2 } from 'lucide-react';
import {
  LeaveService,
  LeaveApplication,
  LeaveApplicationStatus,
  LeaveTypeCode
} from '@/services/leave.service';
import { lookup } from '@/lib/lookup';

interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  leaveType: 'sick' | 'casual' | 'annual' | 'maternity' | 'paternity' | 'unpaid' | 'comp_off' | 'other';
  leaveTypeName: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: 'draft' | 'pending' | 'approved' | 'rejected' | 'cancelled';
  appliedOn: string;
  approvedBy: string | null;
  approvedOn: string | null;
  rejectionReason: string | null;
}

// Transform service leave application to page format
const ymd = (v: unknown): string => {
  if (!v) return '';
  const d = new Date(v as string);
  return Number.isFinite(d.getTime()) ? d.toISOString().split('T')[0] : '';
};

const transformLeaveApplication = (leave: LeaveApplication): LeaveRequest => {
  const statusMap: Record<LeaveApplicationStatus, LeaveRequest['status']> = {
    [LeaveApplicationStatus.DRAFT]: 'draft',
    [LeaveApplicationStatus.SUBMITTED]: 'pending',
    [LeaveApplicationStatus.ON_HOLD]: 'pending',
    [LeaveApplicationStatus.APPROVED]: 'approved',
    [LeaveApplicationStatus.REJECTED]: 'rejected',
    [LeaveApplicationStatus.CANCELLED]: 'cancelled',
  };

  const leaveTypeMap: Record<LeaveTypeCode, LeaveRequest['leaveType']> = {
    [LeaveTypeCode.SICK]: 'sick',
    [LeaveTypeCode.CASUAL]: 'casual',
    [LeaveTypeCode.ANNUAL]: 'annual',
    [LeaveTypeCode.MATERNITY]: 'maternity',
    [LeaveTypeCode.PATERNITY]: 'paternity',
    [LeaveTypeCode.UNPAID]: 'unpaid',
    [LeaveTypeCode.COMPENSATORY]: 'comp_off',
    [LeaveTypeCode.BEREAVEMENT]: 'casual',
    [LeaveTypeCode.STUDY]: 'casual',
    [LeaveTypeCode.MARRIAGE]: 'casual',
  };

  return {
    id: leave.id,
    employeeId: leave.employeeCode || leave.employeeId,
    employeeName: leave.employeeName || 'Unknown',
    department: leave.departmentName || 'Unknown',
    leaveType: leave.leaveTypeCode ? leaveTypeMap[leave.leaveTypeCode] : 'other',
    leaveTypeName: leave.leaveTypeName || '',
    startDate: ymd(leave.startDate),
    endDate: ymd(leave.endDate),
    totalDays: leave.totalDays,
    reason: leave.reason,
    status: statusMap[leave.status] ?? 'pending',
    appliedOn: ymd(leave.appliedAt),
    approvedBy: leave.approverName || null,
    approvedOn: leave.approvedAt ? ymd(leave.approvedAt) || null : null,
    rejectionReason: leave.rejectionReason || null,
  };
};

export default function LeavePage() {
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [leaveTypeFilter, setLeaveTypeFilter] = useState<string>('all');
  const [stats, setStats] = useState({
    pending: 0,
    approved: 0,
    rejected: 0,
    avgLeaveDays: 0
  });

  // Load leave applications from service
  useEffect(() => {
    const loadLeaveData = async () => {
      try {
        setLoading(true);
        setError(null);

        // Fetch leave applications and statistics
        const [applications, leaveStats] = await Promise.all([
          LeaveService.getLeaveApplications(),
          LeaveService.getStatistics()
        ]);

        setLeaveRequests(applications.map(transformLeaveApplication));

        // Calculate average leave days
        const totalDays = applications.reduce((sum, app) => sum + (Number(app.totalDays) || 0), 0);
        const avgDays = applications.length > 0 ? totalDays / applications.length : 0;

        setStats({
          pending: leaveStats.pendingApplications,
          approved: leaveStats.approvedApplications,
          rejected: leaveStats.rejectedApplications,
          avgLeaveDays: Math.round(avgDays * 10) / 10
        });
      } catch (err) {
        console.error('Error loading leave data:', err);
        setError('Failed to load leave requests. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    loadLeaveData();
  }, []);

  const handleApprove = async (id: string) => {
    try {
      await LeaveService.approveLeave(id);
      // Refresh the data
      const applications = await LeaveService.getLeaveApplications();
      setLeaveRequests(applications.map(transformLeaveApplication));
    } catch (err) {
      console.error('Error approving leave:', err);
      alert('Failed to approve leave. Please try again.');
    }
  };

  const handleReject = async (id: string) => {
    const reason = prompt('Please enter the rejection reason:');
    if (reason) {
      try {
        await LeaveService.rejectLeave(id, reason);
        // Refresh the data
        const applications = await LeaveService.getLeaveApplications();
        setLeaveRequests(applications.map(transformLeaveApplication));
      } catch (err) {
        console.error('Error rejecting leave:', err);
        alert('Failed to reject leave. Please try again.');
      }
    }
  };

  const filteredLeaveRequests = leaveRequests.filter(request => {
    const matchesSearch = (request.employeeName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (request.employeeId ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (request.department ?? '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || request.status === statusFilter;
    const matchesLeaveType = leaveTypeFilter === 'all' || request.leaveType === leaveTypeFilter;
    return matchesSearch && matchesStatus && matchesLeaveType;
  });


  const getStatusBadge = (status: LeaveRequest['status']) => {
    const statusConfig = {
      draft: { label: 'Draft', color: 'bg-gray-50 text-gray-600 border-gray-200' },
      pending: { label: 'Pending', color: 'bg-yellow-100 text-yellow-800 border-yellow-200' },
      approved: { label: 'Approved', color: 'bg-green-100 text-green-800 border-green-200' },
      rejected: { label: 'Rejected', color: 'bg-red-100 text-red-800 border-red-200' },
      cancelled: { label: 'Cancelled', color: 'bg-gray-100 text-gray-800 border-gray-200' },
    };

    const config = lookup(statusConfig, status);
    return (
      <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${config.color}`}>
        {config.label}
      </span>
    );
  };

  const getLeaveTypeBadge = (leaveType: LeaveRequest['leaveType'], name?: string) => {
    const typeConfig = {
      sick: { label: 'Sick Leave', color: 'bg-red-50 text-red-700 border-red-100' },
      casual: { label: 'Casual Leave', color: 'bg-blue-50 text-blue-700 border-blue-100' },
      annual: { label: 'Annual Leave', color: 'bg-purple-50 text-purple-700 border-purple-100' },
      maternity: { label: 'Maternity', color: 'bg-pink-50 text-pink-700 border-pink-100' },
      paternity: { label: 'Paternity', color: 'bg-indigo-50 text-indigo-700 border-indigo-100' },
      unpaid: { label: 'Unpaid', color: 'bg-gray-50 text-gray-700 border-gray-100' },
      comp_off: { label: 'Comp Off', color: 'bg-green-50 text-green-700 border-green-100' },
      other: { label: 'Leave', color: 'bg-gray-50 text-gray-700 border-gray-100' },
    };

    const config = { ...typeConfig[leaveType], label: name || lookup(typeConfig, leaveType).label };
    return (
      <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${config.color}`}>
        {config.label}
      </span>
    );
  };

  const statsCards = [
    {
      title: 'Pending Requests',
      value: stats.pending.toString(),
      change: 'Awaiting approval',
      icon: Clock,
      gradient: 'bg-amber-600',
    },
    {
      title: 'Approved',
      value: stats.approved.toString(),
      change: 'This period',
      icon: CheckCircle,
      gradient: 'bg-green-600',
    },
    {
      title: 'Rejected',
      value: stats.rejected.toString(),
      change: 'This period',
      icon: XCircle,
      gradient: 'bg-red-600',
    },
    {
      title: 'Avg Leave Days',
      value: stats.avgLeaveDays.toString(),
      change: 'Per request',
      icon: CalendarDays,
      gradient: 'bg-primary-600',
    },
  ];

  // Show loading state
  if (loading) {
    return (
      <div className="w-full min-h-screen px-3 py-2 flex items-center justify-center">
        <div className="flex flex-col items-center gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          <p className="text-gray-600">Loading leave requests...</p>
        </div>
      </div>
    );
  }

  // Show error state
  if (error) {
    return (
      <div className="w-full min-h-screen px-3 py-2 flex items-center justify-center">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="text-red-500 text-base font-medium">{error}</div>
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
      <div className="w-full">
        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
          {statsCards.map((stat, index) => {
            return (
              <div
                key={index}
                className="rounded-lg border border-gray-200 bg-white p-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-600">{stat.title}</p>
                    <p className="mt-0.5 text-xl font-semibold tabular-nums text-gray-900">{stat.value}</p>
                  </div>
                  <stat.icon className="h-4 w-4 text-gray-400" />
                </div>
              </div>
            )
          })}
        </div>

        {/* Filters and Search */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <div className="md:col-span-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search by name, employee ID, or department..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>
            <div>
              <div className="relative">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-8 w-full pl-8 appearance-none rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="all">All Status</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>
            <div>
              <div className="relative">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <select
                  value={leaveTypeFilter}
                  onChange={(e) => setLeaveTypeFilter(e.target.value)}
                  className="h-8 w-full pl-8 appearance-none rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="all">All Leave Types</option>
                  <option value="sick">Sick Leave</option>
                  <option value="casual">Casual Leave</option>
                  <option value="annual">Annual Leave</option>
                  <option value="maternity">Maternity</option>
                  <option value="paternity">Paternity</option>
                  <option value="unpaid">Unpaid</option>
                  <option value="comp_off">Comp Off</option>
                </select>
              </div>
            </div>
          </div>
          <div className="flex justify-end mt-3">
            <Button
              type="button"
              onClick={() => exportToCsv('leave-requests.csv', filteredLeaveRequests)}
              disabled={!filteredLeaveRequests.length}
            >
              <Download />
              Export Report
            </Button>
          </div>
        </div>

        {/* Leave Requests Table */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-24rem)]">
            <DataGrid search={false} emptyText={null}>
              <thead>
                <tr>
                  <th>
                    Request ID
                  </th>
                  <th>
                    Employee
                  </th>
                  <th>
                    Department
                  </th>
                  <th>
                    Leave Type
                  </th>
                  <th>
                    Start Date
                  </th>
                  <th>
                    End Date
                  </th>
                  <th>
                    Days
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
                {filteredLeaveRequests.map((request) => (
                  <tr key={request.id}>
                    <td>
                      <span className="font-medium text-gray-900">{request.id}</span>
                    </td>
                    <td>
                      <div>
                        <div className="font-medium text-gray-900">{request.employeeName}</div>
                        <div className="text-xs text-gray-500">{request.employeeId}</div>
                      </div>
                    </td>
                    <td>
                      <span className="text-gray-600">{request.department}</span>
                    </td>
                    <td>
                      {getLeaveTypeBadge(request.leaveType, request.leaveTypeName)}
                    </td>
                    <td>
                      <span className="text-gray-600">{request.startDate}</span>
                    </td>
                    <td>
                      <span className="text-gray-600">{request.endDate}</span>
                    </td>
                    <td>
                      <span className="font-medium text-gray-900">{request.totalDays}</span>
                    </td>
                    <td>
                      {getStatusBadge(request.status)}
                    </td>
                    <td>
                      <Link href={`/hr/leave/view/${request.id}`} className="text-blue-600 hover:text-blue-800 font-medium mr-3">
                        View
                      </Link>
                      {request.status === 'pending' && (
                        <>
                          <button
                            onClick={() => handleApprove(request.id)}
                            className="text-green-600 hover:text-green-800 font-medium mr-3"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handleReject(request.id)}
                            className="text-red-600 hover:text-red-800 font-medium"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>

          {/* Pagination */}
        </div>
      </div>
    </div>
  );
}
