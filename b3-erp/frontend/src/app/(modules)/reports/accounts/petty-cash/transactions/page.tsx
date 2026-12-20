'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'date', label: 'Date', kind: 'date' },
  { key: 'description', label: 'Description' },
  { key: 'custodian', label: 'Custodian' },
  { key: 'category', label: 'Category' },
  { key: 'type', label: 'Type' },
  { key: 'receipt', label: 'Receipt #' },
  { key: 'amount', label: 'Amount', kind: 'money' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function PettyCashTransactionsPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="accounts.petty-cash.transactions"
        title={(f) =>
          f.type
            ? `Petty Cash: ${f.type}s`
            : f.category
              ? `Petty Cash: ${f.category}`
              : 'Petty Cash Transactions'
        }
        description="Replenishments fund the float; every other entry is paid out of it"
        module="Accounts"
        parent={{ label: 'Petty Cash', href: '/reports/accounts/petty-cash' }}
        listTitle="Transactions"
        columns={COLUMNS}
        filters={{ type: 'type', category: 'category' }}
        href={() => '/finance/petty-cash'}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
