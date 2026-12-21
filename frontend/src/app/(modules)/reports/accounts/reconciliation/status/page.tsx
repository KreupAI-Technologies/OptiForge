'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'date', label: 'Date', kind: 'date' },
  { key: 'account', label: 'Bank Account' },
  { key: 'side', label: 'Side' },
  { key: 'description', label: 'Description' },
  { key: 'reference', label: 'Reference' },
  { key: 'type', label: 'Direction' },
  { key: 'amount', label: 'Amount', kind: 'money' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function ReconciliationItemsPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="accounts.reconciliation.status"
        title={(f) => [f.account, f.status].filter(Boolean).join(': ') || 'Reconciliation Items'}
        description="Bank statement lines and book lines of every bank account, reconciled or not"
        module="Accounts"
        parent={{ label: 'Bank Reconciliation', href: '/reports/accounts/reconciliation' }}
        listTitle="Lines"
        columns={COLUMNS}
        filters={{ status: 'status', account: 'account' }}
        href={() => '/finance/cash/bank-reconciliation'}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
