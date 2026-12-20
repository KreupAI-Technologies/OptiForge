'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'number', label: 'PO #' },
  { key: 'vendor', label: 'Vendor' },
  { key: 'date', label: 'PO Date', kind: 'date' },
  { key: 'deliveryDate', label: 'Delivery', kind: 'date' },
  { key: 'received', label: 'Received', kind: 'percent' },
  { key: 'amount', label: 'Amount', kind: 'money' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function VendorPurchaseOrdersPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="procurement.po.list"
        title={'Vendor Orders'}
        description="Purchase orders placed with this vendor"
        module="Procurement"
        parent={{ label: 'Vendor Performance', href: '/reports/procurement/vendor-performance' }}
        listTitle="Purchase orders"
        columns={COLUMNS}
        filters={{ id: 'vendorId', vendor: 'vendorId' }}
        href={(r) => `/procurement/purchase-orders/view/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
