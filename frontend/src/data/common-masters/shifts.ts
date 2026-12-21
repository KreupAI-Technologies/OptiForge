export interface Shift {
  id: string;
  shiftCode: string;
  shiftName: string;
  shiftType: 'general' | 'production' | 'rotational' | 'flexible' | 'night';
  timing: {
    startTime: string;
    endTime: string;
    duration: number; // in hours
  };
  breaks: {
    type: 'lunch' | 'tea' | 'dinner';
    startTime: string;
    duration: number; // in minutes
  }[];
  workingDays: string[];
  applicableFor: 'all' | 'factory' | 'office' | 'showroom' | 'warehouse';
  allowances: {
    shiftAllowance: number;
    nightAllowance?: number;
    overtimeMultiplier: number;
  };
  attendance: {
    graceTime: number; // in minutes
    minimumHours: number;
    halfDayThreshold: number; // in hours
  };
  color: string;
  isActive: boolean;
  effectiveFrom: string;
  notes?: string;
}
