'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'number', label: 'WO #' },
  { key: 'product', label: 'Product' },
  { key: 'estimated', label: 'Planned (BOM)', kind: 'money' },
  { key: 'actual', label: 'Issued', kind: 'money' },
  { key: 'variance', label: 'Variance', kind: 'money' },
  { key: 'variancePct', label: 'Variance %', kind: 'percent' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function MaterialCostByWorkOrderPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="production.material-consumption.work-orders"
        title={'Material Cost by Work Order'}
        description="Planned material cost from the BOM against material actually issued"
        module="Production"
        parent={{ label: 'Material Consumption', href: '/reports/production/material-consumption' }}
        listTitle="Work orders"
        columns={COLUMNS}
        filters={{}}
        href={(r) => `/production/work-orders/view/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
