'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'number', label: 'Shipment #' },
  { key: 'carrier', label: 'Carrier' },
  { key: 'destination', label: 'Destination' },
  { key: 'shipDate', label: 'Dispatched', kind: 'date' },
  { key: 'expected', label: 'Planned', kind: 'date' },
  { key: 'delivered', label: 'Delivered', kind: 'date' },
  { key: 'onTime', label: 'On Time' },
  { key: 'weight', label: 'Weight', kind: 'number', suffixKey: 'weightUnit' },
  { key: 'cost', label: 'Cost', kind: 'money' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function ShipmentsByCarrierPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="logistics.shipping.shipments"
        title={(f) => (f.id ? `Shipments: ${f.id}` : 'Shipments')}
        description="Shipments with dispatch, planned and actual delivery dates"
        module="Logistics"
        parent={{ label: 'Shipping', href: '/reports/logistics/shipping' }}
        listTitle="Shipments"
        columns={COLUMNS}
        filters={{ id: 'carrier', status: 'status' }}
        href={(r) => `/logistics/shipping/view/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
