'use client';

import { ResourceAllocationBoard, type BookingInput, type BookingStore } from '@/components/project-management/ResourceAllocationBoard';
import { EmployeeService } from '@/services/employee.service';
import { projectManagementService } from '@/services/ProjectManagementService';

const body = (d: BookingInput) => ({
  resourceId: d.personId,
  resourceName: d.personName,
  role: d.role,
  projectId: d.projectId,
  projectName: d.projectName,
  projectPhase: d.phase,
  allocatedHours: d.hours,
  allocation: d.percent,
  hourlyRate: d.hourlyRate,
  startDate: d.startDate || undefined,
  endDate: d.endDate || undefined,
});

/** The bookings of the resource plan, by employee code. */
const store: BookingStore = {
  hasPhase: true,
  async load() {
    const [rows, employees] = await Promise.all([projectManagementService.listResourceAllocations(), EmployeeService.getAllEmployees()]);
    return {
      people: (employees ?? []).map((e) => ({
        id: e.employeeCode || String(e.id),
        name: `${e.firstName ?? ''} ${e.lastName ?? ''}`.trim() || e.employeeCode,
        role: e.designation ?? '',
      })),
      bookings: (rows ?? []).map((r) => ({
        id: r.id,
        personId: r.resourceId || r.resourceName || '',
        personName: r.resourceName || r.resourceId || '',
        role: r.role ?? '',
        projectId: r.projectId ?? '',
        projectName: r.projectName ?? '',
        phase: r.projectPhase ?? '',
        hours: Number(r.allocatedHours) || 0,
        percent: Number(r.allocation) || 0,
        startDate: String(r.startDate ?? '').slice(0, 10),
        endDate: String(r.endDate ?? '').slice(0, 10),
        hourlyRate: Number(r.hourlyRate) || 0,
      })),
    };
  },
  create: (d) => projectManagementService.createResourceAllocation(body(d)),
  update: (id, d) => projectManagementService.updateResourceAllocation(id, body(d)),
  remove: (id) => projectManagementService.deleteResourceAllocation(id),
};

export default function AllocationMatrixPage() {
  return <ResourceAllocationBoard title="Allocation Matrix" subtitle="Bookings of the resource plan, by phase" store={store} />;
}
