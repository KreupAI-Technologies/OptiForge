'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'code', label: 'Item Code' },
  { key: 'name', label: 'Name' },
  { key: 'category', label: 'Category' },
  { key: 'class', label: 'Class' },
  { key: 'quantity', label: 'Available', kind: 'number', suffixKey: 'uom' },
  { key: 'value', label: 'Value', kind: 'money' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function StockByItemPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="inventory.stock.items"
        title={(f) =>
          f.status
            ? `Stock: ${f.status}`
            : f.class
              ? `Stock: ${f.class}`
              : f.category
                ? `Stock: ${f.category}`
                : 'Stock by Item'
        }
        description="Available stock per item, summed over every warehouse, with its reorder status"
        module="Inventory"
        parent={{ label: 'Stock Availability', href: '/reports/inventory/stock' }}
        listTitle="Items"
        columns={COLUMNS}
        filters={{ status: 'groups', class: 'class', category: 'category' }}
        href={(r) => `/inventory/items/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
