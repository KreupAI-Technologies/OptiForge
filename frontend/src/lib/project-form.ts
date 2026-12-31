import apiClient from '@/lib/api-client';
import type { PmDeliverable } from '@/services/ProjectManagementService';

export interface ProjectTeamRow {
  id: string;
  role: string;
  name: string;
  allocation: number;
}

export interface ProjectDeliverableRow {
  id: string;
  name: string;
  type: string;
  plannedDate: string;
  details: string;
}

export interface ProjectFormFields {
  description: string;
  currency: string;
  priority: string;
  scope: string;
  specialRequirements: string;
  safetyRequirements: string;
  teamMembers: ProjectTeamRow[];
  deliverables: (Omit<ProjectDeliverableRow, 'details'> & { details?: string })[];
}

const PRIORITIES: Record<string, string> = { P1: 'critical', P2: 'high', P3: 'medium', P4: 'low' };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const filled = <T extends { name: string }>(rows: T[] | undefined) => (rows ?? []).filter((r) => r.name.trim());

/** The parts of the project form that every project screen saves the same way. */
export function projectFieldsFromForm(form: ProjectFormFields) {
  return {
    description: form.description,
    currency: form.currency || undefined,
    priority: PRIORITIES[form.priority] ?? (form.priority || undefined),
    scope: form.scope,
    specialRequirements: form.specialRequirements,
    safetyRequirements: form.safetyRequirements,
    team: filled(form.teamMembers).map(({ role, name, allocation }) => ({
      role,
      name: name.trim(),
      allocation: Math.min(Math.max(Number(allocation) || 0, 0), 100),
    })),
    deliverables: filled(form.deliverables).map((d) => ({
      ...(UUID.test(d.id) ? { id: d.id } : {}),
      name: d.name.trim(),
      type: d.type || undefined,
      plannedDate: d.plannedDate || undefined,
      details: d.details ?? '',
    })),
  };
}

/** The same fields of a saved project, as the form shows them. */
export function formFromProject(
  project: { description?: string; priority?: string; projectCode?: string; metadata?: Record<string, any> | null },
  deliverables: PmDeliverable[],
): Partial<Omit<ProjectFormFields, 'deliverables'> & { deliverables: ProjectDeliverableRow[] }> {
  const kept = project.metadata ?? {};
  const team: ProjectTeamRow[] = (Array.isArray(kept.team) ? kept.team : []).map((m: any, i: number) => ({
    id: `team-${i + 1}`,
    role: m.role ?? '',
    name: m.name ?? '',
    allocation: Number(m.allocation ?? 0),
  }));
  const own = deliverables
    .filter((d) => project.projectCode && d.projectNumber === project.projectCode)
    .map((d) => ({
      id: d.id,
      name: d.deliverableName ?? '',
      type: d.type ?? '',
      plannedDate: String(d.plannedDate ?? '').slice(0, 10),
      details: d.description ?? '',
    }));
  const priority = Object.entries(PRIORITIES).find(([, word]) => word === project.priority)?.[0] ?? project.priority;
  return {
    description: project.description ?? '',
    scope: kept.scope ?? '',
    specialRequirements: kept.specialRequirements ?? '',
    safetyRequirements: kept.safetyRequirements ?? '',
    ...(kept.currency ? { currency: kept.currency } : {}),
    ...(priority ? { priority } : {}),
    ...(team.length ? { teamMembers: team } : {}),
    ...(own.length ? { deliverables: own } : {}),
  };
}

export async function uploadProjectFiles(projectId: string, files: File[], category = 'confirmation'): Promise<void> {
  if (!files.length) return;
  const body = new FormData();
  files.forEach((file) => body.append('files', file));
  body.append('category', category);
  await apiClient.post(`/projects/${projectId}/attachments`, body);
}
