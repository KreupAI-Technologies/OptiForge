import { apiClient } from './api/client';

export interface LeaveGroup {
  name: string;
  days: number;
  applications: number;
  employees: number;
}

/** GET /hr/leave-analytics?fy= (fy = start year of the April-March financial year). */
export interface LeaveAnalytics {
  financialYear: string;
  period: { from: string; to: string };
  kpis: {
    applications: number;
    daysTaken: number;
    pending: number;
    approvalRate: number | null;
    utilisation: number | null;
    avgDecisionDays: number | null;
    decidedWithin2DaysPct: number | null;
    avgDaysPerEmployee: number | null;
    headcount: number;
  };
  years: { label: string; applications: number; daysTaken: number }[];
  monthly: { month: string; days: number; applications: number }[];
  peakMonths: string[];
  quietMonths: string[];
  byType: LeaveGroup[];
  byDepartment: LeaveGroup[];
  balanceHealth: {
    employees: number;
    hoarding: { count: number; pct: number | null };
    healthy: { count: number; pct: number | null };
    exhausted: { count: number; pct: number | null };
  };
  bradford: { employeeId: string; name: string; department: string | null; spells: number; days: number; score: number }[];
  upcoming: { employees: number; byDepartment: { name: string; employees: number }[] };
  encashment: { requests: number; days: number; amount: number };
}

export const LeaveAnalyticsService = {
  async get(fyStart: number): Promise<LeaveAnalytics> {
    const res = await apiClient.get<LeaveAnalytics>(`/hr/leave-analytics?fy=${fyStart}`);
    return res.data;
  },
};
