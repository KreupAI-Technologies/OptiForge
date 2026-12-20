'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'name', label: 'Opportunity' },
  { key: 'customer', label: 'Customer' },
  { key: 'stage', label: 'Stage' },
  { key: 'probability', label: 'Probability', kind: 'percent' },
  { key: 'closeDate', label: 'Close Date', kind: 'date' },
  { key: 'amount', label: 'Amount', kind: 'money' },
  { key: 'weighted', label: 'Weighted', kind: 'money' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function PipelineByStagePage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="crm.pipeline.opportunities"
        title={(f) => (f.stage ? `Pipeline: ${f.stage}` : 'Pipeline by Stage')}
        description="Active opportunities with probability and close date"
        module="CRM"
        parent={{ label: 'Sales Pipeline', href: '/reports/crm/pipeline' }}
        listTitle="Opportunities"
        columns={COLUMNS}
        filters={{ stage: 'groups' }}
        href={(r) => `/crm/opportunities/view/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
