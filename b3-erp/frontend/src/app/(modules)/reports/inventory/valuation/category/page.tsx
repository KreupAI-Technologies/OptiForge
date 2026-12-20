'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'category', label: 'Category' },
  { key: 'items', label: 'Items', kind: 'number' },
  { key: 'value', label: 'Stock Value', kind: 'money' },
  { key: 'share', label: 'Share', kind: 'percent' },
  { key: 'issued12m', label: 'Issued (12 months)', kind: 'money' },
  { key: 'turnover', label: 'Turnover (x)', kind: 'number' },
];

export default function ValuationByCategoryPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="inventory.valuation.categories"
        title={'Valuation by Category'}
        description="Stock value per item category; turnover = value issued in the last 12 months over current value"
        module="Inventory"
        parent={{ label: 'Inventory Valuation', href: '/reports/inventory/valuation' }}
        listTitle="Categories"
        columns={COLUMNS}
        filters={{}}
        href={(r) =>
          `/reports/inventory/stock/category?category=${encodeURIComponent(String(r.category))}`
        }
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
