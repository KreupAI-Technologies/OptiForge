/**
 * Project list actions (GAP-23): edit, clone, archive / restore, delete (only
 * while safe), bulk update, manager assignment, notes, team and timeline.
 */
import apiClient from '@/lib/api-client';

export interface ProjectNote {
  id: string;
  text: string;
  category: string;
  pinned?: boolean;
  by: string;
  at: string;
}

export interface ProjectRow {
  id: string;
  name: string;
  projectCode?: string;
  clientName?: string;
  location?: string;
  projectType?: string;
  projectManagerId?: string;
  status: string;
  priority: string;
  progress: number;
  budgetAllocated: number;
  budgetSpent: number;
  startDate?: string;
  endDate?: string;
  awardDate?: string;
  salesOrderId?: string;
  clientContactPerson?: string;
  clientContactEmail?: string;
  handoverStatus?: string;
  metadata?: { notes?: ProjectNote[]; archived?: { at: string; by: string; reason: string } | null; phase?: string };
}

export interface TeamMember {
  id: string;
  userId: string;
  role?: string;
  allocationPercentage: number;
  startDate?: string;
  endDate?: string;
  totalHoursAllocated?: number;
  totalHoursSpent?: number;
}

/** The employee list gives the designation as its record or as plain text. */
const designationText = (d: any): string | undefined =>
  typeof d === 'string' ? d : (d?.title ?? d?.name ?? undefined);

export interface EmployeeOption {
  id: string;
  name: string;
  designation?: string;
  email?: string;
}

async function call<T>(fn: () => Promise<{ data: T }>, fallback: string): Promise<T> {
  try {
    return (await fn()).data;
  } catch (e: any) {
    const msg = e?.response?.data?.message;
    throw new Error(Array.isArray(msg) ? msg.join(', ') : msg || fallback);
  }
}

/** Backend status <-> the labels the list shows. */
export const STATUS_LABEL: Record<string, string> = {
  planning: 'Planning',
  active: 'In Progress',
  on_hold: 'On Hold',
  completed: 'Completed',
  cancelled: 'Cancelled',
  archived: 'Archived',
};
export const STATUS_VALUE: Record<string, string> = Object.fromEntries(
  Object.entries(STATUS_LABEL).map(([k, v]) => [v, k]),
);
/** Backend priority <-> P1..P3. */
export const PRIORITY_LABEL: Record<string, string> = { critical: 'P1', high: 'P1', medium: 'P2', low: 'P3' };
export const PRIORITY_VALUE: Record<string, string> = { P1: 'high', P2: 'medium', P3: 'low' };

const num = (v: unknown) => Number(v ?? 0) || 0;
const normalise = (p: any): ProjectRow => ({
  ...p,
  progress: num(p.progress),
  budgetAllocated: num(p.budgetAllocated),
  budgetSpent: num(p.budgetSpent),
});

export const projectPortfolioService = {
  async list(scope: 'active' | 'archived' | 'all' = 'active') {
    const rows = await call<any[]>(() => apiClient.get('/projects', { params: { scope } }), 'Failed to load projects');
    return (Array.isArray(rows) ? rows : []).map(normalise);
  },
  /** New project (POST /projects); used by "Use This Template". */
  async create(data: { projectName: string; customer: string; location: string; projectType?: string; budget?: number; startDate: string; endDate: string }) {
    return call<ProjectRow>(() => apiClient.post('/projects', data), 'Failed to create the project');
  },
  async get(id: string) {
    return normalise(await call<any>(() => apiClient.get(`/projects/${id}`), 'Failed to load the project'));
  },
  async update(id: string, data: Record<string, unknown>) {
    return normalise(await call<any>(() => apiClient.patch(`/projects/${id}`, data), 'Failed to save the project'));
  },
  async clone(id: string, data: { name: string; projectCode?: string; includeBudget?: boolean; newStartDate?: string }) {
    return normalise(await call<any>(() => apiClient.post(`/projects/${id}/clone`, data), 'Failed to clone the project'));
  },
  async archive(id: string, reason: string) {
    return normalise(await call<any>(() => apiClient.post(`/projects/${id}/archive`, { reason }), 'Failed to archive the project'));
  },
  async restore(id: string) {
    return normalise(await call<any>(() => apiClient.post(`/projects/${id}/restore`), 'Failed to restore the project'));
  },
  remove(id: string) {
    return call<void>(() => apiClient.delete(`/projects/${id}`), 'Failed to delete the project');
  },
  bulkUpdate(data: { ids: string[]; status?: string; priority?: string; projectManager?: string; notes?: string }) {
    return call<{ done: string[]; failed: Array<{ id: string; error: string }> }>(
      () => apiClient.post('/projects/bulk-update', data),
      'Bulk update failed',
    );
  },
  async assignManager(id: string, projectManager: string, notes?: string) {
    return normalise(
      await call<any>(() => apiClient.post(`/projects/${id}/manager`, { projectManager, notes: notes || undefined }), 'Failed to assign the manager'),
    );
  },
  async addNote(id: string, note: { text: string; category?: string; pinned?: boolean }) {
    return normalise(await call<any>(() => apiClient.post(`/projects/${id}/notes`, note), 'Failed to save the note'));
  },
  async removeNote(id: string, noteId: string) {
    return normalise(await call<any>(() => apiClient.delete(`/projects/${id}/notes/${noteId}`), 'Failed to delete the note'));
  },

  // --- team (project resources) ---
  team(projectId: string) {
    return call<TeamMember[]>(() => apiClient.get('/project-resources', { params: { projectId } }), 'Failed to load the team');
  },
  addMember(projectId: string, userId: string, role: string, allocationPercentage: number) {
    return call<TeamMember>(
      () => apiClient.post('/project-resources', { projectId, userId, role, allocationPercentage }),
      'Failed to add the team member',
    );
  },
  updateMember(id: string, data: { role?: string; allocationPercentage?: number }) {
    return call<TeamMember>(() => apiClient.patch(`/project-resources/${id}`, data), 'Failed to update the team member');
  },
  removeMember(id: string) {
    return call<void>(() => apiClient.delete(`/project-resources/${id}`), 'Failed to remove the team member');
  },
  async employees(): Promise<EmployeeOption[]> {
    const rows = await call<any>(() => apiClient.get('/hr/employees'), 'Failed to load employees');
    const list: any[] = Array.isArray(rows) ? rows : Array.isArray(rows?.data) ? rows.data : [];
    return list.map((e) => ({
      id: String(e.id),
      name: [e.firstName, e.lastName].filter(Boolean).join(' ') || e.fullName || e.name || e.employeeCode || String(e.id),
      designation: designationText(e.designation) ?? e.jobTitle,
      email: e.email ?? e.workEmail,
    }));
  },

  // --- timeline ---
  addMilestone(data: { projectId: string; name: string; description?: string; dueDate?: string }) {
    return call<any>(() => apiClient.post('/project-milestones', data), 'Failed to add the milestone');
  },
  milestones(projectId: string) {
    return call<any[]>(() => apiClient.get('/project-milestones', { params: { projectId } }), 'Failed to load milestones');
  },
  tasks(projectId: string) {
    return call<any[]>(() => apiClient.get('/project-tasks', { params: { projectId } }), 'Failed to load tasks');
  },
};
