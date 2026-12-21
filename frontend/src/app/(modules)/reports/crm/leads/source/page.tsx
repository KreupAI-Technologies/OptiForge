'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'name', label: 'Lead' },
  { key: 'company', label: 'Company' },
  { key: 'source', label: 'Source' },
  { key: 'created', label: 'Created', kind: 'date' },
  { key: 'value', label: 'Est. Value', kind: 'money' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function LeadsBySourcePage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="crm.leads.list"
        title={(f) => (f.source ? `Leads from ${f.source}` : 'Leads by Source')}
        description="Leads with their source, value and status"
        module="CRM"
        parent={{ label: 'Lead Analysis', href: '/reports/crm/leads' }}
        listTitle="Leads"
        columns={COLUMNS}
        filters={{ source: 'source' }}
        href={(r) => `/crm/leads/view/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
