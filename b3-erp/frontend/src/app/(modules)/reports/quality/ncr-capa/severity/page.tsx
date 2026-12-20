'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'number', label: 'NCR #' },
  { key: 'title', label: 'Title' },
  { key: 'source', label: 'Source' },
  { key: 'severity', label: 'Severity' },
  { key: 'assignedTo', label: 'Assigned To' },
  { key: 'date', label: 'Date', kind: 'date' },
  { key: 'capa', label: 'CAPA' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function NcrSeverityPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="quality.ncr-capa.ncrs"
        title={(f) => (f.severity ? `NCRs: ${f.severity}` : 'NCRs by Severity')}
        description="NCRs with their source, owner and linked CAPAs"
        module="Quality"
        parent={{ label: 'NCR & CAPA', href: '/reports/quality/ncr-capa' }}
        listTitle="NCRs"
        columns={COLUMNS}
        filters={{ severity: 'severity', status: 'groups' }}
        href={(r) => `/quality/ncr/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
