/**
 * Who can supervise a project and how many live projects each already
 * supervises (project_resources rows whose role mentions "supervisor", on
 * projects that are not completed or cancelled).
 */
export interface PersonRef {
  id: string;
  name: string;
  department: string | null;
  designation: string | null;
}

export interface SupervisorRow extends PersonRef {
  activeProjects: number;
  assigned: boolean;
}

const CLOSED = new Set(['completed', 'cancelled', 'closed']);

export function supervisorLoad(
  people: PersonRef[],
  assignments: {
    userId: string;
    projectId: string;
    role: string | null;
    projectStatus: string | null;
  }[],
  projectId?: string,
): SupervisorRow[] {
  const live = assignments.filter(
    (a) =>
      /supervisor/i.test(a.role ?? '') && !CLOSED.has(String(a.projectStatus ?? '').toLowerCase()),
  );
  const projectsOf = new Map<string, Set<string>>();
  for (const a of live) {
    if (!projectsOf.has(a.userId)) projectsOf.set(a.userId, new Set());
    projectsOf.get(a.userId)!.add(a.projectId);
  }
  return people
    .map((p) => ({
      ...p,
      activeProjects: projectsOf.get(p.id)?.size ?? 0,
      assigned: !!projectId && (projectsOf.get(p.id)?.has(projectId) ?? false),
    }))
    .sort(
      (a, b) =>
        Number(b.assigned) - Number(a.assigned) ||
        a.activeProjects - b.activeProjects ||
        a.name.localeCompare(b.name),
    );
}
