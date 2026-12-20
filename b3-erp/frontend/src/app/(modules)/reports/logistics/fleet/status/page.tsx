'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'vehicle', label: 'Vehicle' },
  { key: 'name', label: 'Name' },
  { key: 'type', label: 'Type' },
  { key: 'driver', label: 'Driver' },
  { key: 'utilization', label: 'Utilization', kind: 'percent' },
  { key: 'mileage', label: 'Km Run', kind: 'number' },
  { key: 'nextService', label: 'Next Service', kind: 'date' },
  { key: 'maintenanceCost', label: 'Maint. / Month', kind: 'money' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function FleetStatusPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="logistics.fleet.vehicles"
        title={(f) =>
          f.status === 'Maintenance'
            ? 'Vehicles in or Due for Maintenance'
            : f.status
              ? `Vehicles: ${f.status}`
              : 'Fleet'
        }
        description="Active vehicles; utilization = days with a trip in the last 30"
        module="Logistics"
        parent={{ label: 'Fleet', href: '/reports/logistics/fleet' }}
        listTitle="Vehicles"
        columns={COLUMNS}
        filters={{ status: 'groups' }}
        href={() => '/logistics/vehicle-master'}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
