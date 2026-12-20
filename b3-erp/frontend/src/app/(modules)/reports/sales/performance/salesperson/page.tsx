'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'name', label: 'Salesperson' },
  { key: 'orders', label: 'Orders', kind: 'number' },
  { key: 'revenue', label: 'Revenue', kind: 'money' },
  { key: 'share', label: 'Share', kind: 'percent' },
  { key: 'avgOrder', label: 'Avg Order', kind: 'money' },
  { key: 'delivered', label: 'Delivered', kind: 'number' },
  { key: 'lastOrder', label: 'Last Order', kind: 'date' },
];

export default function SalesBySalespersonPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="sales.performance.salespeople"
        title={'Sales by Salesperson'}
        description="Booked orders per salesperson (draft and cancelled orders excluded)"
        module="Sales"
        parent={{ label: 'Sales Performance', href: '/reports/sales/performance' }}
        listTitle="Salespeople"
        columns={COLUMNS}
        filters={{}}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
