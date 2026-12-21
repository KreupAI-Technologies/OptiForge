/** Project performance (SPI/CPI, milestones, quality, issues) from GET /project-management/analytics/performance. */
import apiClient from '@/lib/api-client';

export type ProjectHealth = 'on-track' | 'at-risk' | 'critical' | 'not-started' | 'closed';

export interface ProjectPerformanceRow {
  id: string;
  projectCode: string;
  projectName: string;
  projectStatus: string;
  client: string | null;
  manager: string | null;
  start: string | null;
  end: string | null;
  progress: number;
  plannedProgress: number | null;
  budget: number;
  earnedValue: number | null;
  actualCost: number;
  budgetUsedPct: number | null;
  spi: number | null;
  cpi: number | null;
  milestones: number;
  milestonesDone: number;
  milestonesOnTime: number | null;
  milestonesOverdue: number;
  inspections: number;
  qualityPassRate: number | null;
  defects: number;
  openIssues: number;
  openHighIssues: number;
  tasks: number;
  tasksDone: number;
  status: ProjectHealth;
  reasons: string[];
}

export interface ProjectPerformance {
  asOf: string;
  summary: {
    projects: number;
    live: number;
    onTrack: number;
    atRisk: number;
    critical: number;
    avgProgress: number | null;
    tasksDone: number;
    tasks: number;
    avgSPI: number | null;
    avgCPI: number | null;
    costVariance: number | null;
    costVariancePct: number | null;
    milestoneOnTime: number | null;
    milestonesJudged: number;
    milestonesOverdue: number;
    qualityPassRate: number | null;
    defectsPerInspection: number | null;
    criticalDefects: number;
    openIssues: number;
    openHighIssues: number;
    tasksClosedPerWeek: number;
  };
  projects: ProjectPerformanceRow[];
  velocity: Array<{ week: string; tasksClosed: number }>;
  quality: Array<{ month: string; inspections: number; passRate: number | null; defects: number }>;
  byStage: Array<{ stage: string; projects: number; avgSPI: number | null; avgCPI: number | null }>;
  upcomingMilestones: Array<{ projectId: string; project: string; milestone: string; date: string; days: number }>;
}

export async function getProjectPerformance(): Promise<ProjectPerformance> {
  try {
    const res = await apiClient.get<ProjectPerformance>('/project-management/analytics/performance');
    return res.data;
  } catch (err: any) {
    const msg = err?.response?.data?.message;
    throw new Error((Array.isArray(msg) ? msg.join('; ') : msg) || err?.message || 'Failed to load project performance');
  }
}
