'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'code', label: 'Code' },
  { key: 'name', label: 'Project' },
  { key: 'client', label: 'Client' },
  { key: 'manager', label: 'Manager' },
  { key: 'budget', label: 'Budget', kind: 'money' },
  { key: 'actual', label: 'Spent', kind: 'money' },
  { key: 'progress', label: 'Progress', kind: 'percent' },
  { key: 'schedule', label: 'Time Elapsed', kind: 'percent' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function ProjectStatusPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="project-management.performance.projects"
        title={(f) => (f.status ? `Projects: ${f.status}` : 'Projects')}
        description="Budget used and progress against time elapsed"
        module="Projects"
        parent={{ label: 'Project Performance', href: '/reports/project-management/performance' }}
        listTitle="Projects"
        columns={COLUMNS}
        filters={{ status: 'groups' }}
        href={(r) => `/project-management/view/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
