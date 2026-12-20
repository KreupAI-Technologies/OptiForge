// Individual development plans and successor readiness (NestJS
// hr/development-plans). Progress, status and spend are computed by the
// backend from the plan's activities.
import apiClient from '@/lib/api-client';

export type ActivityType = 'training' | 'course' | 'mentoring' | 'project' | 'certification' | 'job_rotation' | 'workshop' | 'leadership_program';
export type ActivityStatus = 'planned' | 'in_progress' | 'completed' | 'cancelled';
export type PlanStatus = 'not_started' | 'on_track' | 'at_risk' | 'completed' | 'cancelled';

export interface DevelopmentActivity {
  id: string;
  title: string;
  type: ActivityType;
  status: ActivityStatus;
  startDate: string | null;
  endDate: string | null;
  cost: number;
  mentorName?: string;
  /** Mentor, host department/role (rotation) or provider (programs). */
  host?: string;
  notes?: string;
  completedAt?: string | null;
}

export interface SkillGap {
  skill: string;
  currentLevel: number;
  requiredLevel: number;
  gap: number;
}

export interface DevelopmentPlan {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  currentRole: string;
  department: string;
  targetRole: string;
  successionPlanId: string | null;
  objectives: string[];
  startDate: string | null;
  targetDate: string | null;
  mentorName: string;
  mentorEmployeeId: string | null;
  budget: number;
  plannedCost: number;
  spent: number;
  overBudget: boolean;
  state: 'active' | 'completed' | 'cancelled';
  status: PlanStatus;
  progress: number;
  activities: DevelopmentActivity[];
  completedActivities: number;
  totalActivities: number;
  overdueActivities: string[];
  skillGaps: SkillGap[];
  createdBy: string;
  updatedAt: string | null;
}

export interface DevelopmentSummary {
  total: number;
  active: number;
  onTrack: number;
  atRisk: number;
  notStarted: number;
  completed: number;
  avgProgress: number;
  budget: number;
  spent: number;
}

export interface ReadinessRow {
  key: string;
  planId: string;
  targetRole: string;
  targetDepartment: string;
  criticality: string;
  employeeName: string;
  employeeCode: string;
  currentRole: string;
  department: string;
  readiness: string;
  risk: string;
  priority: number;
  performance: string | null;
  potential: string | null;
  box: string | null;
  gapAreas: string[];
  developmentPlan: {
    id: string;
    status: PlanStatus;
    progress: number;
    targetDate: string | null;
    openActivities: Array<{ title: string; status: ActivityStatus; endDate: string | null }>;
  } | null;
}

export interface PlanInput {
  employeeId?: string;
  targetRole?: string;
  successionPlanId?: string;
  startDate?: string;
  targetDate?: string;
  mentorEmployeeId?: string;
  budget?: number;
  objectives?: string[];
  skillGaps?: Array<{ skill: string; currentLevel: number; requiredLevel: number }>;
}

export interface ActivityInput {
  title?: string;
  type?: ActivityType;
  status?: ActivityStatus;
  startDate?: string;
  endDate?: string;
  cost?: number;
  host?: string;
  notes?: string;
}

export interface ActivityRow {
  planId: string;
  planState: 'active' | 'completed' | 'cancelled';
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  currentRole: string;
  department: string;
  targetRole: string;
  planMentor: string;
  activity: DevelopmentActivity;
  host: string;
  overdue: boolean;
}

function apiError(err: any, fallback: string): Error {
  const m = err?.response?.data?.message ?? err?.data?.message;
  const msg = Array.isArray(m) ? m.join('; ') : m;
  return new Error(msg || err?.message || fallback);
}

async function call<T>(fn: () => Promise<{ data: T }>, fallback: string): Promise<T> {
  try {
    return (await fn()).data;
  } catch (err) {
    throw apiError(err, fallback);
  }
}

export const HrDevelopmentService = {
  list: () => call<{ summary: DevelopmentSummary; plans: DevelopmentPlan[] }>(() => apiClient.get('/hr/development-plans'), 'Failed to load development plans'),
  activities: (type: ActivityType) =>
    call<ActivityRow[]>(() => apiClient.get(`/hr/development-plans/activities?type=${type}`), 'Failed to load activities').then((r) => (Array.isArray(r) ? r : [])),
  readiness: () => call<ReadinessRow[]>(() => apiClient.get('/hr/development-plans/readiness'), 'Failed to load readiness').then((r) => (Array.isArray(r) ? r : [])),
  create: (body: PlanInput) => call<DevelopmentPlan>(() => apiClient.post('/hr/development-plans', body), 'Failed to create the plan'),
  update: (id: string, body: PlanInput) => call<DevelopmentPlan>(() => apiClient.patch(`/hr/development-plans/${id}`, body), 'Failed to update the plan'),
  addActivity: (id: string, body: ActivityInput) => call<DevelopmentPlan>(() => apiClient.post(`/hr/development-plans/${id}/activities`, body), 'Failed to add the activity'),
  updateActivity: (id: string, activityId: string, body: ActivityInput) =>
    call<DevelopmentPlan>(() => apiClient.patch(`/hr/development-plans/${id}/activities/${activityId}`, body), 'Failed to update the activity'),
  close: (id: string, outcome: 'completed' | 'cancelled', note?: string) =>
    call<DevelopmentPlan>(() => apiClient.post(`/hr/development-plans/${id}/close`, { outcome, note }), 'Failed to close the plan'),
};
