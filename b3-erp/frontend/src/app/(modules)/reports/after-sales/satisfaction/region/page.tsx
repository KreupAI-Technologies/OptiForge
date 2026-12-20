'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'number', label: 'Feedback #' },
  { key: 'date', label: 'Date', kind: 'date' },
  { key: 'customer', label: 'Customer' },
  { key: 'category', label: 'Service Type' },
  { key: 'engineer', label: 'Engineer' },
  { key: 'rating', label: 'Rating', kind: 'number' },
  { key: 'nps', label: 'NPS', kind: 'number' },
  { key: 'status', label: 'NPS Group', kind: 'status' },
];

export default function FeedbackResponsesPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="after-sales.satisfaction.responses"
        title={(f) =>
          f.rating
            ? `Responses rated ${f.rating}`
            : f.status
              ? `Responses: ${f.status}s`
              : f.category
                ? `Responses: ${f.category}`
                : 'Feedback Responses'
        }
        description="Customer feedback with satisfaction rating (1-5) and NPS score (0-10)"
        module="After-sales"
        parent={{ label: 'Customer Satisfaction', href: '/reports/after-sales/satisfaction' }}
        listTitle="Responses"
        columns={COLUMNS}
        filters={{ status: 'groups', category: 'category', rating: 'stars' }}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
