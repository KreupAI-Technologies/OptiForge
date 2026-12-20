'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'number', label: 'Order #' },
  { key: 'date', label: 'Date', kind: 'date' },
  { key: 'customer', label: 'Customer' },
  { key: 'product', label: 'Product' },
  { key: 'quantity', label: 'Quantity', kind: 'number', suffixKey: 'uom' },
  { key: 'value', label: 'Value', kind: 'money' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function SalesByProductPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="sales.performance.lines"
        title={'Sales by Product'}
        description="Booked order lines (draft and cancelled orders excluded)"
        module="Sales"
        parent={{ label: 'Sales Performance', href: '/reports/sales/performance' }}
        listTitle="Order lines"
        columns={COLUMNS}
        filters={{ id: 'productId' }}
        href={(r) => `/sales/orders/${r.orderId}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
