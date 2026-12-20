'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'warehouse', label: 'Warehouse' },
  { key: 'location', label: 'Location' },
  { key: 'code', label: 'Item Code' },
  { key: 'name', label: 'Name' },
  { key: 'batch', label: 'Batch' },
  { key: 'quantity', label: 'Available', kind: 'number', suffixKey: 'uom' },
  { key: 'reserved', label: 'Reserved', kind: 'number' },
  { key: 'value', label: 'Value', kind: 'money' },
];

export default function StockByLocationPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="inventory.stock.locations"
        title={'Stock by Location'}
        description="Every stock balance by warehouse, location and batch"
        module="Inventory"
        parent={{ label: 'Stock Availability', href: '/reports/inventory/stock' }}
        listTitle="Stock balances"
        columns={COLUMNS}
        filters={{ warehouse: 'warehouse' }}
        href={(r) => `/inventory/items/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
