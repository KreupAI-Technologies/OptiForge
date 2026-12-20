'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'number', label: 'Transfer #' },
  { key: 'date', label: 'Date', kind: 'date' },
  { key: 'route', label: 'Route' },
  { key: 'lines', label: 'Lines', kind: 'number' },
  { key: 'value', label: 'Value', kind: 'money' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function TransferHistoryPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="inventory.movement.transfers"
        title={'Stock Transfers'}
        description="Warehouse-to-warehouse transfers, newest first"
        module="Inventory"
        parent={{ label: 'Stock Movement', href: '/reports/inventory/movement' }}
        listTitle="Transfers"
        columns={COLUMNS}
        filters={{ status: 'status' }}
        href={(r) => `/inventory/transfers/view/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
