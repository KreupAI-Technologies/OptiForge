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
