export interface Grade {
  id: string;
  gradeCode: string;
  gradeName: string;
  level: number;
  category: 'executive' | 'management' | 'supervisory' | 'staff' | 'worker';
  salaryRange: {
    minSalary: number;
    maxSalary: number;
    currency: string;
  };
  benefits: {
    pfApplicable: boolean;
    esiApplicable: boolean;
    gratuityApplicable: boolean;
    bonusApplicable: boolean;
    medicalInsurance: boolean;
  };
  leaveEntitlement: {
    earnedLeave: number;
    casualLeave: number;
    sickLeave: number;
  };
  perks: string[];
  probationPeriod: number; // in months
  noticePeriod: number; // in months
  appraisalCycle: 'quarterly' | 'half-yearly' | 'annual';
  eligibleDesignations: string[];
  description: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
