'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'number', label: 'Call #' },
  { key: 'date', label: 'Date', kind: 'date' },
  { key: 'customer', label: 'Customer' },
  { key: 'product', label: 'Product' },
  { key: 'issue', label: 'Issue' },
  { key: 'priority', label: 'Priority' },
  { key: 'technician', label: 'Assigned To' },
  { key: 'slaBreached', label: 'SLA Breached' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function ServiceCallsPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="after-sales.service-calls.list"
        title={(f) => (f.status ? `Service Calls: ${f.status}` : 'Service Calls')}
        description="Service requests with priority, technician and SLA breaches"
        module="After-sales"
        parent={{ label: 'Service Calls', href: '/reports/after-sales/service-calls' }}
        listTitle="Service calls"
        columns={COLUMNS}
        filters={{ status: 'groups' }}
        href={(r) => `/after-sales-service/service-requests/view/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
