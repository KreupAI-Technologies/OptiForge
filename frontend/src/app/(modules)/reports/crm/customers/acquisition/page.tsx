'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'code', label: 'Code' },
  { key: 'name', label: 'Customer' },
  { key: 'type', label: 'Type' },
  { key: 'industry', label: 'Industry' },
  { key: 'territory', label: 'Territory' },
  { key: 'since', label: 'Customer Since', kind: 'date' },
  { key: 'totalSales', label: 'Total Sales', kind: 'money' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function CustomerAcquisitionPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="crm.customers.list"
        title={(f) =>
          f.status === 'New'
            ? 'Customers Added in the Last 90 Days'
            : f.status
              ? `Customers: ${f.status}`
              : 'Customer Acquisition'
        }
        description="Customers by the date they were added, with lifetime sales"
        module="CRM"
        parent={{ label: 'Customer Growth', href: '/reports/crm/customers' }}
        listTitle="Customers"
        columns={COLUMNS}
        filters={{ status: 'groups' }}
        href={(r) => (r.crmId ? `/crm/customers/view/${r.crmId}` : null)}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
