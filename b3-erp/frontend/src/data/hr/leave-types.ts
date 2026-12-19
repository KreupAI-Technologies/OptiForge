export interface LeaveType {
  id: string;
  code: string;
  name: string;
  shortName: string;
  description: string;
  maxDaysPerYear: number;
  maxConsecutiveDays?: number;
  carryForward: boolean;
  carryForwardLimit?: number;
  encashable: boolean;
  encashmentLimit?: number;
  paidLeave: boolean;
  requiresApproval: boolean;
  advanceNoticeDays: number;
  applicableFor: 'all' | 'permanent' | 'contract' | 'probation';
  color: string;
  icon: string;
  isActive: boolean;
  accrualType: 'monthly' | 'yearly' | 'none';
  accrualRate?: number;
  minServiceMonths?: number;
  createdAt: string;
  updatedAt: string;
}
