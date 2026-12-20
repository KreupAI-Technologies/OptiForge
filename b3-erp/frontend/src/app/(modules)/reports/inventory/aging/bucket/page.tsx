'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'code', label: 'Item Code' },
  { key: 'name', label: 'Name' },
  { key: 'warehouse', label: 'Warehouse' },
  { key: 'quantity', label: 'Available', kind: 'number', suffixKey: 'uom' },
  { key: 'value', label: 'Value', kind: 'money' },
  { key: 'age', label: 'Age (Days)', kind: 'number' },
  { key: 'bucket', label: 'Bucket' },
];

export default function AgingBucketPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="inventory.aging.items"
        title={(f) => (f.bucket ? `Stock Aging: ${f.bucket}` : 'Stock Aging')}
        description="Stock on hand by days since its last movement"
        module="Inventory"
        parent={{ label: 'Stock Aging', href: '/reports/inventory/aging' }}
        listTitle="Stock balances"
        columns={COLUMNS}
        filters={{ bucket: 'bucket' }}
        href={(r) => `/inventory/items/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
