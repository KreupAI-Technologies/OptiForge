'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'category', label: 'Category' },
  { key: 'orders', label: 'POs', kind: 'number' },
  { key: 'vendors', label: 'Vendors', kind: 'number' },
  { key: 'spend', label: 'Spend', kind: 'money' },
  { key: 'share', label: 'Share', kind: 'percent' },
  { key: 'budget', label: 'Budget', kind: 'money' },
  { key: 'variance', label: 'Remaining', kind: 'money' },
];

export default function SpendByCategoryPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="procurement.spend.categories"
        title={'Spend by Category'}
        description="Committed purchase orders this year by vendor category, against category budgets"
        module="Procurement"
        parent={{ label: 'Spend Analysis', href: '/reports/procurement/spend-analysis' }}
        listTitle="Categories"
        columns={COLUMNS}
        filters={{}}
        href={(r) =>
          `/reports/procurement/po/status?category=${encodeURIComponent(String(r.category))}`
        }
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
