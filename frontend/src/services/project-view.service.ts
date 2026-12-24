/**
 * Project View Service
 *
 * Typed client for the project detail page
 * src/app/(modules)/project-management/view/[id]. Talks to the NestJS domain
 * backend (port 3001, /api/v1) the signed-in company (the server resolves it).
 *
 * Endpoints (project-management module):
 *   GET /projects/:id                        — single project
 *   GET /project-tasks?projectId=<id>        — tasks for the project
 *   GET /project-milestones?projectId=<id>   — milestones for the project
 *   GET /project-resources?projectId=<id>    — team (names from /hr/employees)
 *   GET /project-management/deliverables     — deliverables, matched by project name/code
 *   GET /project-management/issues           — issues, matched by project name
 *
 * Backend returns bare JSON (no envelope); reads are defensive.
 */
import apiClient from '@/lib/api-client';
import { projectPortfolioService } from '@/services/project-portfolio.service';

async function getJson<T>(path: string): Promise<T> {
  const res = await apiClient.get<T>(path);
  return res.data;
}

function toArray<T = any>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === 'object' && Array.isArray((raw as any).data)) {
    return (raw as any).data as T[];
  }
  return [];
}

export interface ProjectDetail {
  id: string;
  name?: string;
  projectCode?: string;
  clientName?: string;
  description?: string;
  status?: string;
  priority?: string;
  location?: string;
  progress?: number | string;
  budgetAllocated?: number | string;
  budgetSpent?: number | string;
  totalIncome?: number | string;
  totalExpenditure?: number | string;
  netProfit?: number | string;
  profitMargin?: number | string;
  plannedStart?: string;
  plannedEnd?: string;
  startDate?: string;
  endDate?: string;
  projectType?: string;
  clientContactPerson?: string;
  clientContactEmail?: string;
  [key: string]: any;
}

export interface ProjectTaskItem {
  id: string;
  name?: string;
  status?: string;
  progress?: number;
  startDate?: string;
  endDate?: string;
  [key: string]: any;
}

export interface ProjectMilestoneItem {
  id: string;
  name?: string;
  status?: string;
  dueDate?: string;
  completedDate?: string;
  [key: string]: any;
}

export const ProjectViewService = {
  /** Screens that only know the project number link with it; the API needs the id. */
  async resolveId(ref: string): Promise<string> {
    if (/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(ref)) return ref;
    const rows = toArray<{ id: string; projectCode?: string }>(await getJson('/projects').catch(() => []));
    return rows.find((p) => p.projectCode === ref)?.id ?? ref;
  },
  async getProject(id: string): Promise<ProjectDetail | null> {
    const raw = await getJson<any>(`/projects/${id}`);
    return raw && typeof raw === 'object' ? (raw as ProjectDetail) : null;
  },
  async getTasks(projectId: string): Promise<ProjectTaskItem[]> {
    return toArray<ProjectTaskItem>(
      await getJson(`/project-tasks?projectId=${encodeURIComponent(projectId)}`),
    );
  },
  async getMilestones(projectId: string): Promise<ProjectMilestoneItem[]> {
    return toArray<ProjectMilestoneItem>(
      await getJson(`/project-milestones?projectId=${encodeURIComponent(projectId)}`),
    );
  },
  async getTeam(projectId: string): Promise<ProjectTeamMember[]> {
    const [team, employees] = await Promise.all([
      projectPortfolioService.team(projectId),
      projectPortfolioService.employees().catch(() => []),
    ]);
    return (Array.isArray(team) ? team : []).map((m) => {
      const e = employees.find((x) => x.id === m.userId);
      return {
        id: m.id,
        name: e?.name ?? m.userId,
        role: m.role || '—',
        email: e?.email ?? '',
        allocation: Number(m.allocationPercentage) || 0,
      };
    });
  },
  async getDeliverables(project: { name?: string; projectCode?: string }): Promise<ProjectDeliverableItem[]> {
    const rows = toArray<any>(await getJson('/project-management/deliverables'));
    return rows
      .filter((d) => matchesProject(d, project))
      .map((d) => ({
        id: String(d.id),
        name: d.deliverableName ?? d.deliverableNumber ?? 'Deliverable',
        type: d.type ?? '—',
        status: d.status ?? 'Pending',
        date: d.actualDate ?? d.plannedDate ?? '',
      }));
  },
  async getIssues(project: { name?: string; projectCode?: string }): Promise<{ status?: string }[]> {
    return toArray<any>(await getJson('/project-management/issues')).filter((i) => matchesProject(i, project));
  },
};

export interface ProjectTeamMember {
  id: string;
  name: string;
  role: string;
  email: string;
  allocation: number;
}

export interface ProjectDeliverableItem {
  id: string;
  name: string;
  type: string;
  status: string;
  date: string;
}

/** Deliverables and issues name their project by name or code, not by id. */
function matchesProject(row: any, project: { name?: string; projectCode?: string }): boolean {
  const norm = (v: unknown) => String(v ?? '').trim().toLowerCase();
  const name = norm(project.name);
  const code = norm(project.projectCode);
  return (
    (!!name && norm(row?.projectName) === name) ||
    (!!code && (norm(row?.projectNumber) === code || norm(row?.projectCode) === code))
  );
}
