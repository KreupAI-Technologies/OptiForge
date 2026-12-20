'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'number', label: 'Claim #' },
  { key: 'employee', label: 'Employee' },
  { key: 'department', label: 'Department' },
  { key: 'category', label: 'Category' },
  { key: 'date', label: 'Claimed', kind: 'date' },
  { key: 'approved', label: 'Approved', kind: 'date' },
  { key: 'paid', label: 'Paid', kind: 'date' },
  { key: 'amount', label: 'Amount', kind: 'money' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function ExpenseClaimsPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="accounts.expense-claims.list"
        title={(f) =>
          f.status
            ? `Expense Claims: ${f.status}`
            : f.category
              ? `Expense Claims: ${f.category}`
              : 'Expense Claims'
        }
        description="Claims with their approval and payment dates"
        module="Accounts"
        parent={{ label: 'Expense Claims', href: '/reports/accounts/expense-claims' }}
        listTitle="Claims"
        columns={COLUMNS}
        filters={{ status: 'groups', category: 'category' }}
        href={(r) => `/finance/expense-claims/${r.id}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
