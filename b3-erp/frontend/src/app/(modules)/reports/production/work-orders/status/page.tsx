'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'number', label: 'WO #' },
  { key: 'product', label: 'Product' },
  { key: 'quantity', label: 'Planned', kind: 'number', suffixKey: 'uom' },
  { key: 'produced', label: 'Produced', kind: 'number' },
  { key: 'startDate', label: 'Start', kind: 'date' },
  { key: 'dueDate', label: 'Due', kind: 'date' },
  { key: 'workCenter', label: 'Work Center' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function WorkOrdersStatusPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="production.work-orders.list"
        title={(f) =>
          f.status
            ? `Work Orders: ${f.status}`
            : f.product
              ? `Work Orders: ${f.product}`
              : 'Work Orders'
        }
        description="Work orders with planned dates and progress"
        module="Production"
        parent={{ label: 'Work Orders', href: '/reports/production/work-orders' }}
        listTitle="Work orders"
        columns={COLUMNS}
        filters={{ status: 'groups', product: 'itemCode' }}
        href={(r) => `/production/work-orders/view/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
