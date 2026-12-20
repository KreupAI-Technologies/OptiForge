'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'code', label: 'Employee ID' },
  { key: 'name', label: 'Name' },
  { key: 'department', label: 'Department' },
  { key: 'period', label: 'Review Period' },
  { key: 'reviewer', label: 'Reviewer' },
  { key: 'rating', label: 'Rating', kind: 'number' },
  { key: 'reviewDate', label: 'Review / Due Date', kind: 'date' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function PerformanceReviewsPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="hr.performance.reviews"
        title={(f) =>
          f.status === 'High'
            ? 'High Performers (rating 4+)'
            : f.status === 'Low'
              ? 'Low Performers (rating under 2.5)'
              : f.status === 'Due'
                ? 'Reviews Due in 30 Days'
                : f.department
                  ? `Reviews: ${f.department}`
                  : 'Performance Reviews'
        }
        description="Reviews with their final (calibrated, else final, else manager) rating"
        module="HR"
        parent={{ label: 'Performance', href: '/reports/hr/performance' }}
        listTitle="Reviews"
        columns={COLUMNS}
        filters={{ status: 'groups', department: 'department' }}
        href={(r) => `/hr/employees/view/${r.employeeId}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
