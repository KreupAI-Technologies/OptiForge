'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'name', label: 'Lead' },
  { key: 'company', label: 'Company' },
  { key: 'status', label: 'Status', kind: 'status' },
  { key: 'idleDays', label: 'Days Idle', kind: 'number' },
  { key: 'created', label: 'Created', kind: 'date' },
  { key: 'value', label: 'Est. Value', kind: 'money' },
];

export default function LeadsByStatusPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="crm.leads.list"
        title={(f) =>
          f.period === 'month'
            ? 'Leads Created This Month'
            : f.status
              ? `Leads: ${f.status}`
              : 'Leads by Status'
        }
        description="Leads with days since their last change"
        module="CRM"
        parent={{ label: 'Lead Analysis', href: '/reports/crm/leads' }}
        listTitle="Leads"
        columns={COLUMNS}
        filters={{ status: 'groups', period: 'periods' }}
        href={(r) => `/crm/leads/view/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
