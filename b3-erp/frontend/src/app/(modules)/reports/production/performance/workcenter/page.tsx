'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'name', label: 'Work Center' },
  { key: 'records', label: 'Records', kind: 'number' },
  { key: 'oee', label: 'OEE', kind: 'percent' },
  { key: 'availability', label: 'Availability', kind: 'percent' },
  { key: 'performance', label: 'Performance', kind: 'percent' },
  { key: 'quality', label: 'Quality', kind: 'percent' },
];

export default function OeeByWorkCenterPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="production.performance.work-centers"
        title={'OEE by Work Center'}
        description="Last 30 days of recorded OEE: availability x performance x quality"
        module="Production"
        parent={{ label: 'Production Performance', href: '/reports/production/performance' }}
        listTitle="Work centers"
        columns={COLUMNS}
        filters={{}}
        emptyText="No OEE records in the last 30 days. Record shifts under Production > OEE."
      />
    </Suspense>
  );
}
