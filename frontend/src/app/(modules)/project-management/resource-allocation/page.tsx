'use client';

import { ResourceAllocationBoard, type BookingInput, type BookingStore } from '@/components/project-management/ResourceAllocationBoard';
import { EmployeeService } from '@/services/employee.service';
import { projectManagementService } from '@/services/ProjectManagementService';

const body = (d: BookingInput) => ({
  userId: d.personId,
  role: d.role,
  projectId: d.projectId,
  allocationPercentage: d.percent,
  totalHoursAllocated: d.hours,
  hourlyRate: d.hourlyRate,
  startDate: d.startDate || undefined,
  endDate: d.endDate || undefined,
});

/** The people of each project, kept with the project itself. */
const store: BookingStore = {
  async load() {
    const [rows, people, projects, employees] = await Promise.all([
      projectManagementService.listAllResources(),
      projectManagementService.getResourcePeople(),
      projectManagementService.getProjects().catch(() => []),
      EmployeeService.getAllEmployees().catch(() => []),
    ]);
    // A booking names a user, an employee or an employee code.
    const names = new Map<string, string>();
    for (const e of employees) {
      const name = `${e.firstName ?? ''} ${e.lastName ?? ''}`.trim();
      if (name) names.set(String(e.id), name).set(e.employeeCode, name);
    }
    for (const p of people) names.set(p.id, p.name);
    const projectNames = new Map(projects.map((p) => [p.id, p.name]));
    return {
      people: people.map((p) => ({ id: p.id, name: p.name, role: p.designation ?? '' })),
      bookings: rows.map((r) => ({
        id: String(r.id),
        personId: String(r.userId ?? ''),
        personName: names.get(r.userId) ?? String(r.userId ?? ''),
        role: r.role ?? '',
        projectId: r.projectId ?? '',
        projectName: projectNames.get(r.projectId) ?? '',
        phase: '',
        hours: Number(r.totalHoursAllocated) || 0,
        percent: Number(r.allocationPercentage) || 0,
        startDate: String(r.startDate ?? '').slice(0, 10),
        endDate: String(r.endDate ?? '').slice(0, 10),
        hourlyRate: Number(r.hourlyRate) || 0,
      })),
    };
  },
  create: (d) => projectManagementService.createResource(body(d)),
  update: (id, d) => projectManagementService.updateResource(id, body(d)),
  remove: (id) => projectManagementService.deleteResource(id),
};

export default function ResourceAllocationPage() {
  return <ResourceAllocationBoard title="Resource Allocation" subtitle="Who works on which project, for how much of their time" store={store} />;
}
