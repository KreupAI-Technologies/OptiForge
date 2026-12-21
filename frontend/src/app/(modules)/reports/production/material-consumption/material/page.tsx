'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'code', label: 'Item Code' },
  { key: 'name', label: 'Material' },
  { key: 'quantity', label: 'Issued', kind: 'number', suffixKey: 'uom' },
  { key: 'value', label: 'Value', kind: 'money' },
  { key: 'share', label: 'Share', kind: 'percent' },
  { key: 'workOrders', label: 'Work Orders', kind: 'number' },
];

export default function MaterialConsumptionPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="production.material-consumption.materials"
        title={'Material Consumption by Material'}
        description="Material issued to production (posted Production Issue entries)"
        module="Production"
        parent={{ label: 'Material Consumption', href: '/reports/production/material-consumption' }}
        listTitle="Materials"
        columns={COLUMNS}
        filters={{}}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
