'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'name', label: 'Name' },
  { key: 'department', label: 'Department' },
  { key: 'role', label: 'Project Role' },
  { key: 'projects', label: 'Current Projects' },
  { key: 'allocation', label: 'Allocation', kind: 'percent' },
  { key: 'hours', label: 'Hours Planned', kind: 'number' },
  { key: 'utilization', label: 'Utilization', kind: 'percent' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function ResourcesPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="project-management.resources.people"
        title={(f) => (f.status ? `Resources: ${f.status}` : 'Resources')}
        description="Active employees and their current project allocations"
        module="Projects"
        parent={{ label: 'Resource Allocation', href: '/reports/project-management/resources' }}
        listTitle="People"
        columns={COLUMNS}
        filters={{ status: 'status' }}
        href={(r) => (r.isEmployee ? `/hr/employees/view/${r.id}` : null)}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
