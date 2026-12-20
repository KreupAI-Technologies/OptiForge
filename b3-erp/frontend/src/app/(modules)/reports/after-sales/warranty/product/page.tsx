'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'number', label: 'Claim #' },
  { key: 'date', label: 'Date', kind: 'date' },
  { key: 'product', label: 'Product' },
  { key: 'serial', label: 'Serial #' },
  { key: 'customer', label: 'Customer' },
  { key: 'issue', label: 'Issue' },
  { key: 'value', label: 'Value', kind: 'money' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function WarrantyClaimsPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="after-sales.warranty.claims"
        title={(f) =>
          f.status
            ? `Warranty Claims: ${f.status}`
            : f.product
              ? `Warranty Claims: ${f.product}`
              : 'Warranty Claims'
        }
        description="Warranty claims with product, customer and claim value"
        module="After-sales"
        parent={{ label: 'Warranty Claims', href: '/reports/after-sales/warranty' }}
        listTitle="Claims"
        columns={COLUMNS}
        filters={{ status: 'groups', product: 'product' }}
        href={(r) => `/after-sales-service/warranties/claims/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
