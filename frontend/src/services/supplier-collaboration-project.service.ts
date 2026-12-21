// Joint projects with suppliers.
// Endpoint source of truth: procurement/controllers/supplier-collaboration-project.controller.ts
//   @Controller('procurement/supplier-collaboration/projects')
import apiClient from '@/lib/api-client';

export type CollabProjectStatus = 'planning' | 'in_progress' | 'on_hold' | 'completed' | 'cancelled';

export const COLLAB_PROJECT_NEXT: Record<CollabProjectStatus, CollabProjectStatus[]> = {
  planning: ['in_progress', 'cancelled'],
  in_progress: ['on_hold', 'completed', 'cancelled'],
  on_hold: ['in_progress', 'cancelled'],
  completed: [],
  cancelled: [],
};

export interface CollabProject {
  id: string;
  projectNumber: string;
  title: string;
  supplierId: string;
  supplierName?: string | null;
  description?: string | null;
  status: CollabProjectStatus;
  priority: 'high' | 'medium' | 'low';
  startDate?: string | null;
  endDate?: string | null;
  progress: number;
  targetSavings: number | string;
  realisedSavings?: number | string | null;
  team: string[];
  history: Array<{ from: string | null; to: string; at: string; by: string | null; notes?: string | null }>;
  createdBy?: string | null;
  completedAt?: string | null;
  createdAt: string;
}

export interface CollabProjectInput {
  title?: string;
  supplierId?: string;
  supplierName?: string;
  description?: string;
  priority?: 'high' | 'medium' | 'low';
  startDate?: string;
  endDate?: string;
  progress?: number;
  targetSavings?: number;
  team?: string[];
}

/** The message the backend gave for a failed request, if any. */
export function apiErrorMessage(err: unknown, fallback: string): string {
  const m = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  if (Array.isArray(m)) return m.join('; ');
  if (typeof m === 'string' && m) return m;
  return err instanceof Error && err.message ? err.message : fallback;
}

const BASE = '/procurement/supplier-collaboration/projects';

export const supplierCollaborationProjectService = {
  async list(filters?: { status?: string; supplierId?: string }): Promise<CollabProject[]> {
    const { data } = await apiClient.get<CollabProject[]>(BASE, { params: filters });
    return Array.isArray(data) ? data : [];
  },
  async create(payload: CollabProjectInput & { title: string; supplierId: string }): Promise<CollabProject> {
    return (await apiClient.post<CollabProject>(BASE, payload)).data;
  },
  async update(id: string, payload: CollabProjectInput): Promise<CollabProject> {
    return (await apiClient.patch<CollabProject>(`${BASE}/${id}`, payload)).data;
  },
  async changeStatus(
    id: string,
    payload: { status: CollabProjectStatus; notes?: string; realisedSavings?: number },
  ): Promise<CollabProject> {
    return (await apiClient.post<CollabProject>(`${BASE}/${id}/status`, payload)).data;
  },
};
