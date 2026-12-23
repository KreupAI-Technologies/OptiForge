/**
 * Resource scheduling dashboard figures from active resource allocations,
 * open conflicts and resource requests (pm planning API). A person's load is
 * the sum of the allocation % of their active allocations that cover today.
 */
import type { ResourceAllocation, ResourceConflict, ResourceRequest } from '@/services/pm-planning.service';

const day = (s?: string | null) => (s ? String(s).slice(0, 10) : null);
const covers = (a: ResourceAllocation, d: string) => {
  const s = day(a.startDate);
  const e = day(a.endDate);
  return (!s || s <= d) && (!e || e >= d);
};
const isActive = (a: ResourceAllocation) => String(a.status ?? 'active').toLowerCase() === 'active';
const URGENT = new Set(['high', 'urgent', 'critical']);
const r1 = (n: number) => Math.round(n * 10) / 10;

export function resourceDashboard(
  allocations: ResourceAllocation[],
  conflicts: ResourceConflict[],
  requests: ResourceRequest[],
  people: number,
  today: string,
) {
  const active = allocations.filter(isActive);
  const now = active.filter((a) => covers(a, today));
  const key = (a: ResourceAllocation) => a.resourceId || a.resourceName || a.id;

  const load = new Map<string, { name: string; role: string; pct: number }>();
  for (const a of now) {
    const k = key(a);
    const cur = load.get(k) ?? { name: a.resourceName || k, role: a.role || 'Unspecified', pct: 0 };
    cur.pct += Number(a.allocation) || 0;
    load.set(k, cur);
  }
  const loads = [...load.values()];

  const roles = new Map<string, number[]>();
  for (const l of loads) roles.set(l.role, [...(roles.get(l.role) ?? []), l.pct]);
  const byRole = [...roles.entries()]
    .map(([name, pcts]) => {
      const allocated = r1(pcts.reduce((a, b) => a + b, 0) / (pcts.length || 1));
      return { name, people: pcts.length, allocated: Math.min(100, allocated), over: r1(Math.max(0, allocated - 100)), available: r1(Math.max(0, 100 - allocated)) };
    })
    .sort((a, b) => b.people - a.people);

  const projects = new Map<string, number>();
  for (const a of now) {
    const k = a.projectName || a.projectId || 'No project';
    projects.set(k, (projects.get(k) ?? 0) + (Number(a.allocation) || 0) / 100);
  }
  const sorted = [...projects.entries()].map(([name, fte]) => ({ name, value: r1(fte) })).sort((a, b) => b.value - a.value);
  const byProject = sorted.length > 4 ? [...sorted.slice(0, 4), { name: 'Other', value: r1(sorted.slice(4).reduce((s, x) => s + x.value, 0)) }] : sorted;

  const weekEnd = new Date(Date.parse(today) + 7 * 86_400_000).toISOString().slice(0, 10);
  const upcoming = active
    .filter((a) => {
      const s = day(a.startDate);
      return !!s && s > today && s <= weekEnd;
    })
    .sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)))
    .slice(0, 5)
    .map((a) => ({
      id: a.id,
      name: a.resourceName || 'Unnamed',
      role: a.role || '',
      project: a.projectName || '',
      startDate: day(a.startDate) as string,
      inDays: Math.round((Date.parse(day(a.startDate) as string) - Date.parse(today)) / 86_400_000),
      allocation: Number(a.allocation) || 0,
    }));

  const pending = requests.filter((r) => String(r.status).toLowerCase() === 'pending');
  return {
    people,
    allocatedNow: loads.length,
    avgUtilization: loads.length ? r1(loads.reduce((s, l) => s + l.pct, 0) / loads.length) : null,
    overbooked: loads.filter((l) => l.pct > 100).length,
    conflicts: conflicts.length,
    highConflicts: conflicts.filter((c) => c.severity === 'High').length,
    pendingRequests: pending.length,
    urgentRequests: pending.filter((r) => URGENT.has(String(r.priority).toLowerCase())).length,
    byRole,
    byProject,
    upcoming,
  };
}
