'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'number', label: 'PO #' },
  { key: 'vendor', label: 'Vendor' },
  { key: 'category', label: 'Category' },
  { key: 'date', label: 'PO Date', kind: 'date' },
  { key: 'deliveryDate', label: 'Delivery', kind: 'date' },
  { key: 'received', label: 'Received', kind: 'percent' },
  { key: 'amount', label: 'Amount', kind: 'money' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function PurchaseOrdersStatusPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="procurement.po.list"
        title={(f) =>
          f.status
            ? `Purchase Orders: ${f.status}`
            : f.category
              ? `Purchase Orders: ${f.category}`
              : 'Purchase Orders'
        }
        description="Purchase orders with delivery dates and receipt progress"
        module="Procurement"
        parent={{ label: 'Purchase Orders', href: '/reports/procurement/po' }}
        listTitle="Purchase orders"
        columns={COLUMNS}
        filters={{ status: 'groups', category: 'category', vendor: 'vendorId' }}
        href={(r) => `/procurement/purchase-orders/view/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
