export interface LeaveBalance {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department: string;
  designation: string;
  leaveTypeId: string;
  leaveTypeCode: string;
  leaveTypeName: string;
  leaveTypeIcon: string;
  leaveTypeColor: string;
  totalEntitlement: number;
  opening: number;
  accrued: number;
  taken: number;
  pending: number;
  balance: number;
  carryForward: number;
  encashable: number;
  year: number;
  lastUpdated: string;
}

// Mock data for current user's leave balances

export interface LeaveTransaction {
  id: string;
  employeeId: string;
  employeeName?: string;
  leaveTypeCode: string;
  leaveTypeName: string;
  leaveTypeIcon?: string;
  fromDate: string;
  toDate: string;
  days: number;
  durationType?: 'full-day' | 'half-day-first' | 'half-day-second';
  reason: string;
  status: 'approved' | 'pending' | 'rejected' | 'cancelled' | 'withdrawn';
  appliedOn: string;
  approvedBy?: string;
  approvedOn?: string;
  rejectedBy?: string;
  rejectedOn?: string;
  rejectionReason?: string;
  cancelledOn?: string;
  emergencyContact?: string;
  hasAttachment?: boolean;
}


// Team member summary for supervisor view
export interface TeamMemberLeaveSummary {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department: string;
  designation: string;
  shift?: string;
  totalEntitlement: number;
  totalTaken: number;
  totalPending: number;
  totalBalance: number;
  lastLeaveDate?: string;
  upcomingLeave?: {
    fromDate: string;
    toDate: string;
    leaveType: string;
    days: number;
  };
  status: 'active' | 'on-leave' | 'upcoming-leave';
}


// Pending leave applications for approval (Team member applications)

// Department-wise leave summary
export interface DepartmentLeaveSummary {
  id: string;
  department: string;
  departmentCode: string;
  totalEmployees: number;
  activeEmployees: number;
  onLeave: number;
  upcomingLeave: number;
  totalEntitlement: number;
  totalTaken: number;
  totalPending: number;
  totalBalance: number;
  avgUtilization: number;
  topLeaveType: string;
  criticalCount: number; // employees with low leave balance
}

