'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'product', label: 'Product' },
  { key: 'orders', label: 'Work Orders', kind: 'number' },
  { key: 'planned', label: 'Planned', kind: 'number', suffixKey: 'uom' },
  { key: 'produced', label: 'Produced', kind: 'number' },
  { key: 'rejected', label: 'Rejected + Scrap', kind: 'number' },
  { key: 'yield', label: 'Yield', kind: 'percent' },
  { key: 'leadDays', label: 'Avg Lead (days)', kind: 'number' },
];

export default function OutputByProductPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="production.performance.products"
        title={'Output by Product'}
        description="Started and finished work orders per product: planned, produced, rejected and first-pass yield"
        module="Production"
        parent={{ label: 'Production Performance', href: '/reports/production/performance' }}
        listTitle="Products"
        columns={COLUMNS}
        filters={{}}
        href={(r) =>
          `/reports/production/work-orders/status?product=${encodeURIComponent(String(r.code))}`
        }
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
