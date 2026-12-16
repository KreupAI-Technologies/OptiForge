/**
 * Typed client for project planning, scheduling and resource endpoints
 * (NestJS project-management module). GAP-23.
 */
import apiClient from '@/lib/api-client';

const list = <T>(data: unknown): T[] =>
  Array.isArray(data) ? (data as T[]) : Array.isArray((data as any)?.data) ? (data as any).data : [];

/** The backend's error message, for showing in a form. */
export function apiError(e: unknown, fallback = 'Request failed'): string {
  const msg = (e as any)?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join('; ');
  if (typeof msg === 'string') return msg;
  return e instanceof Error ? e.message : fallback;
}

export interface ProjectOption {
  id: string;
  name: string;
  projectCode?: string;
}

export interface ResourceRequest {
  id: string;
  projectId?: string | null;
  projectName?: string | null;
  resourceType?: string | null;
  role?: string | null;
  skillsRequired?: string | null;
  quantity: number;
  startDate?: string | null;
  endDate?: string | null;
  allocationPercentage: number;
  priority: string;
  justification?: string | null;
  status: 'pending' | 'approved' | 'rejected' | string;
  requestedBy?: string | null;
  resourceName?: string | null;
  allocationId?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  rejectedBy?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
}

export interface ResourceAllocation {
  id: string;
  resourceId?: string | null;
  resourceName?: string | null;
  role?: string | null;
  projectPhase?: string | null;
  projectId?: string | null;
  projectName?: string | null;
  allocatedHours: number;
  startDate?: string | null;
  endDate?: string | null;
  allocation: number;
  hourlyRate?: number;
  status: string;
  requestId?: string | null;
}

export interface ResourceConflict {
  id: string;
  resource: string;
  role: string | null;
  type: string;
  severity: 'High' | 'Medium' | 'Low';
  description: string;
  overlapStart: string;
  overlapEnd: string;
  totalAllocation: number;
  projects: string[];
  allocations: ResourceAllocation[];
}

export type ResourceRequestInput = Pick<
  ResourceRequest,
  'projectId' | 'projectName' | 'resourceType' | 'role' | 'skillsRequired' | 'startDate' | 'endDate' | 'justification'
> & { quantity?: number; allocationPercentage?: number; priority?: string };

export type AllocationInput = Partial<
  Pick<
    ResourceAllocation,
    | 'resourceId'
    | 'resourceName'
    | 'role'
    | 'projectPhase'
    | 'projectId'
    | 'projectName'
    | 'allocatedHours'
    | 'startDate'
    | 'endDate'
    | 'allocation'
    | 'hourlyRate'
    | 'status'
  >
>;

const ALLOC = '/project-management/resource-allocations';

export const pmPlanningService = {
  async listProjects(): Promise<ProjectOption[]> {
    const res = await apiClient.get('/projects');
    return list<any>(res.data).map((p) => ({ id: String(p.id), name: p.name ?? p.projectName ?? p.projectCode ?? String(p.id), projectCode: p.projectCode }));
  },

  /** Employees, for picking who is assigned (empty when HR is unavailable). */
  async listPeople(): Promise<Array<{ id: string; name: string; role?: string }>> {
    try {
      const res = await apiClient.get('/hr/employees');
      return list<any>(res.data).map((e) => ({
        id: String(e.id),
        name: e.fullName ?? ([e.firstName, e.lastName].filter(Boolean).join(' ') || e.name || e.employeeCode || String(e.id)),
        role: e.designation?.name ?? e.designation ?? e.jobTitle ?? undefined,
      }));
    } catch {
      return [];
    }
  },

  // --- Resource requests ---
  async listResourceRequests(status?: string): Promise<ResourceRequest[]> {
    const res = await apiClient.get('/project-resource-requests', { params: status ? { status } : {} });
    return list<ResourceRequest>(res.data);
  },
  async createResourceRequest(data: ResourceRequestInput): Promise<ResourceRequest> {
    return (await apiClient.post('/project-resource-requests', data)).data;
  },
  async approveResourceRequest(
    id: string,
    data: { resourceName: string; resourceId?: string; allocationPercentage?: number; allocatedHours?: number },
  ): Promise<ResourceRequest> {
    return (await apiClient.post(`/project-resource-requests/${id}/approve`, data)).data;
  },
  async rejectResourceRequest(id: string, reason: string): Promise<ResourceRequest> {
    return (await apiClient.post(`/project-resource-requests/${id}/reject`, { reason })).data;
  },
  async withdrawResourceRequest(id: string): Promise<void> {
    await apiClient.delete(`/project-resource-requests/${id}`);
  },

  // --- Resource allocations ---
  async listAllocations(params: { status?: string; projectId?: string } = {}): Promise<ResourceAllocation[]> {
    const res = await apiClient.get(ALLOC, { params });
    return list<any>(res.data).map((a) => ({ ...a, allocation: Number(a.allocation ?? 0), allocatedHours: Number(a.allocatedHours ?? 0), hourlyRate: Number(a.hourlyRate ?? 0) }));
  },
  async createAllocation(data: AllocationInput): Promise<ResourceAllocation> {
    return (await apiClient.post(ALLOC, data)).data;
  },
  async updateAllocation(id: string, data: AllocationInput): Promise<ResourceAllocation> {
    return (await apiClient.put(`${ALLOC}/${id}`, data)).data;
  },
  async deleteAllocation(id: string): Promise<void> {
    await apiClient.delete(`${ALLOC}/${id}`);
  },
  async listConflicts(): Promise<ResourceConflict[]> {
    return list<ResourceConflict>((await apiClient.get(`${ALLOC}/conflicts`)).data);
  },
  async acknowledgeConflict(allocationId: string, otherAllocationId: string): Promise<void> {
    await apiClient.post(`${ALLOC}/conflicts/acknowledge`, { allocationId, otherAllocationId });
  },
};

// --- Work breakdown structure ---
export interface WbsNode {
  id: string;
  code: string;
  name: string;
  type: string;
  level: number;
  parentId: string | null;
  projectId?: string | null;
  progress: number;
  status: string;
  startDate?: string | null;
  endDate?: string | null;
  assignedTo?: string | null;
  estimatedHours: number;
  actualHours: number;
  budget: number;
  actualCost: number;
  description?: string | null;
  dependencies?: string[] | null;
  progressNotes?: string | null;
}
export type WbsInput = Partial<Omit<WbsNode, 'id' | 'level' | 'dependencies'>>;

const WBS = '/project-management/wbs';
const num = (v: unknown) => Number(v ?? 0) || 0;

export const wbsService = {
  async list(projectId?: string): Promise<WbsNode[]> {
    const res = await apiClient.get(WBS, { params: projectId ? { projectId } : {} });
    return list<any>(res.data).map((n) => ({
      ...n,
      estimatedHours: num(n.estimatedHours),
      actualHours: num(n.actualHours),
      budget: num(n.budget),
      actualCost: num(n.actualCost),
    }));
  },
  async templates(): Promise<Array<{ id: string; name: string; packages: number }>> {
    return list((await apiClient.get(`${WBS}/templates`)).data);
  },
  async importTemplate(templateId: string, projectId?: string) {
    return (await apiClient.post(`${WBS}/import-template`, { templateId, projectId })).data;
  },
  async create(data: WbsInput): Promise<WbsNode> {
    return (await apiClient.post(WBS, data)).data;
  },
  async update(id: string, data: WbsInput): Promise<WbsNode> {
    return (await apiClient.put(`${WBS}/${id}`, data)).data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`${WBS}/${id}`);
  },
  async move(id: string, parentId: string | null) {
    return (await apiClient.post(`${WBS}/${id}/move`, { parentId })).data;
  },
  async decompose(id: string, subtasks: Array<{ name: string; hours?: number }>) {
    return (await apiClient.post(`${WBS}/${id}/decompose`, { subtasks })).data;
  },
  async progress(id: string, data: { progress: number; actualHours?: number; notes?: string }) {
    return (await apiClient.post(`${WBS}/${id}/progress`, data)).data;
  },
  async dependencies(id: string, dependencies: string[]) {
    return (await apiClient.put(`${WBS}/${id}/dependencies`, { dependencies })).data;
  },
  async assign(id: string, resources: string[]) {
    return (await apiClient.put(`${WBS}/${id}/assign`, { resources })).data;
  },
};

// --- Daily progress ---
const PROGRESS = '/project-management/progress';
export interface ProgressKpis {
  targetProgress: number;
  taskCompletion: number;
  budgetVariance: number;
}

export const progressService = {
  async submit(id: string) {
    return (await apiClient.post(`${PROGRESS}/${id}/submit`)).data;
  },
  async approve(id: string, notes?: string) {
    return (await apiClient.post(`${PROGRESS}/${id}/approve`, { notes })).data;
  },
  async returnToDraft(id: string, notes?: string) {
    return (await apiClient.post(`${PROGRESS}/${id}/return`, { notes })).data;
  },
  async update(id: string, data: Record<string, unknown>) {
    return (await apiClient.put(`${PROGRESS}/${id}`, data)).data;
  },
  async kpis(projectId?: string): Promise<ProgressKpis> {
    return (await apiClient.get(`${PROGRESS}/kpis`, { params: projectId ? { projectId } : {} })).data;
  },
  async setKpis(data: ProgressKpis & { projectId?: string }) {
    return (await apiClient.put(`${PROGRESS}/kpis`, data)).data;
  },
};

// --- Project tasks (schedule) ---
export interface ScheduleTask {
  id: string;
  projectId: string;
  name: string;
  description?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  progress: number;
  status: string;
  priority: string;
  parentTaskId?: string | null;
  dependencies: string[];
  estimatedHours: number;
  actualHours: number;
  milestone: boolean;
  assignedTo?: string[] | null;
}
export type ScheduleTaskInput = Partial<
  Pick<ScheduleTask, 'name' | 'description' | 'startDate' | 'endDate' | 'progress' | 'status' | 'priority' | 'dependencies' | 'estimatedHours' | 'actualHours'>
>;

export const taskService = {
  async list(projectId: string): Promise<ScheduleTask[]> {
    const res = await apiClient.get('/project-tasks', { params: { projectId } });
    return list<any>(res.data).map((t) => ({
      ...t,
      progress: Number(t.progress ?? 0),
      estimatedHours: Number(t.estimatedHours ?? 0),
      actualHours: Number(t.actualHours ?? 0),
      dependencies: Array.isArray(t.dependencies) ? t.dependencies : [],
      startDate: t.startDate ? String(t.startDate).slice(0, 10) : null,
      endDate: t.endDate ? String(t.endDate).slice(0, 10) : null,
    }));
  },
  async create(
    data: ScheduleTaskInput & { projectId: string; name: string; parentTaskId?: string; milestone?: boolean },
  ): Promise<ScheduleTask> {
    const { dependencies: _d, progress: _p, actualHours: _a, ...rest } = data;
    return (await apiClient.post('/project-tasks', rest)).data;
  },
  async update(id: string, data: ScheduleTaskInput): Promise<ScheduleTask> {
    return (await apiClient.put(`/project-tasks/${id}`, data)).data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/project-tasks/${id}`);
  },
};

// --- Schedule baseline (pm_schedule_tasks) ---
export interface BaselineVariance {
  id: string;
  task: string;
  baselineStart: string;
  baselineEnd: string;
  startDate: string;
  endDate: string;
  plannedDays: number;
  actualDays: number;
  variance: number;
  status: 'On Track' | 'Delayed' | 'Ahead';
  baselinedAt?: string;
  baselinedBy?: string;
}

export const scheduleService = {
  async baseline(): Promise<BaselineVariance[]> {
    return list<BaselineVariance>((await apiClient.get('/project-management/schedule/baseline')).data);
  },
  async saveBaseline(): Promise<{ tasks: number; baselinedAt: string }> {
    return (await apiClient.post('/project-management/schedule/baseline')).data;
  },
};
