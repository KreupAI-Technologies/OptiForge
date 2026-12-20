'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'number', label: 'NCR #' },
  { key: 'title', label: 'Issue' },
  { key: 'severity', label: 'Severity' },
  { key: 'reportedBy', label: 'Raised By' },
  { key: 'date', label: 'Date', kind: 'date' },
  { key: 'age', label: 'Age (Days)', kind: 'number' },
  { key: 'capa', label: 'CAPA' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function NcrStatusPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="quality.ncr-capa.ncrs"
        title={(f) => (f.status ? `NCRs: ${f.status}` : 'Nonconformance Reports')}
        description="NCRs with their age and linked CAPAs"
        module="Quality"
        parent={{ label: 'NCR & CAPA', href: '/reports/quality/ncr-capa' }}
        listTitle="NCRs"
        columns={COLUMNS}
        filters={{ status: 'groups', severity: 'severity' }}
        href={(r) => `/quality/ncr/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
