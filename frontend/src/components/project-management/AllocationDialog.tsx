'use client';

import React, { useEffect, useState } from 'react';
import { Shell } from '@/components/sales/DialogShell';
import { apiError, pmPlanningService, ProjectOption, ResourceAllocation } from '@/services/pm-planning.service';

const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm';

/**
 * Book a person onto a project (creates a pm_resource_allocations row).
 * Overlapping bookings over 100% show up under Resource Scheduling > Conflicts.
 */
export function AllocationDialog({
  title = 'Assign Resource',
  initial,
  onClose,
  onSaved,
}: {
  title?: string;
  initial?: Partial<ResourceAllocation>;
  onClose: () => void;
  onSaved: (a: ResourceAllocation) => void;
}) {
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [people, setPeople] = useState<Array<{ id: string; name: string; role?: string }>>([]);
  const [form, setForm] = useState({
    resourceName: initial?.resourceName ?? '',
    role: initial?.role ?? '',
    projectId: initial?.projectId ?? '',
    projectPhase: initial?.projectPhase ?? '',
    startDate: initial?.startDate ?? '',
    endDate: initial?.endDate ?? '',
    allocation: String(initial?.allocation ?? 100),
    allocatedHours: String(initial?.allocatedHours ?? ''),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    pmPlanningService.listProjects().then(setProjects).catch(() => setProjects([]));
    pmPlanningService.listPeople().then(setPeople);
  }, []);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const person = people.find((p) => p.name === form.resourceName);
      const saved = await pmPlanningService.createAllocation({
        resourceName: (form.resourceName ?? '').trim(),
        resourceId: person?.id,
        role: form.role || person?.role || undefined,
        projectId: form.projectId || undefined,
        projectName: projects.find((p) => p.id === form.projectId)?.name,
        projectPhase: form.projectPhase || undefined,
        startDate: form.startDate || undefined,
        endDate: form.endDate || undefined,
        allocation: Number(form.allocation || 0),
        allocatedHours: form.allocatedHours ? Number(form.allocatedHours) : undefined,
      });
      onSaved(saved);
    } catch (e) {
      setError(apiError(e, 'Save failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title={title} onClose={onClose} onSubmit={submit} submitLabel="Save" busy={busy} error={error} wide>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <label className="text-sm">
          Person *
          <input className={input} required list="pm-alloc-people" value={form.resourceName} onChange={set('resourceName')} />
          <datalist id="pm-alloc-people">
            {people.map((p) => (
              <option key={p.id} value={p.name} />
            ))}
          </datalist>
        </label>
        <label className="text-sm">
          Role
          <input className={input} value={form.role} onChange={set('role')} />
        </label>
        <label className="text-sm">
          Project *
          <select className={input} required value={form.projectId} onChange={set('projectId')}>
            <option value="">Select project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Task / phase
          <input className={input} value={form.projectPhase} onChange={set('projectPhase')} />
        </label>
        <label className="text-sm">
          Start date *
          <input type="date" required className={input} value={form.startDate} onChange={set('startDate')} />
        </label>
        <label className="text-sm">
          End date *
          <input type="date" required className={input} value={form.endDate} onChange={set('endDate')} />
        </label>
        <label className="text-sm">
          Allocation %
          <input type="number" min={0} max={100} className={input} value={form.allocation} onChange={set('allocation')} />
        </label>
        <label className="text-sm">
          Planned hours
          <input type="number" min={0} className={input} value={form.allocatedHours} onChange={set('allocatedHours')} />
        </label>
      </div>
    </Shell>
  );
}
