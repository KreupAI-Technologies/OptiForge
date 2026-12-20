'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'number', label: 'Entry #' },
  { key: 'date', label: 'Date', kind: 'date' },
  { key: 'type', label: 'Type' },
  { key: 'entryType', label: 'Entry Type' },
  { key: 'items', label: 'Items' },
  { key: 'quantity', label: 'Quantity', kind: 'number' },
  { key: 'from', label: 'From' },
  { key: 'to', label: 'To' },
  { key: 'reference', label: 'Reference' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function MovementTypePage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="inventory.movement.entries"
        title={(f) => (f.type ? `Stock Movements: ${f.type}` : 'Stock Movements')}
        description="Stock entries posted or drafted in the last 30 days"
        module="Inventory"
        parent={{ label: 'Stock Movement', href: '/reports/inventory/movement' }}
        listTitle="Stock entries"
        columns={COLUMNS}
        filters={{ type: 'type' }}
        href={(r) => `/inventory/movements/view/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
