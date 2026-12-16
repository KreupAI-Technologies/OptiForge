'use client';

import SalesInvoicesBoard from '@/components/sales/SalesInvoicesBoard';

export default function PendingInvoicesPage() {
  return (
    <SalesInvoicesBoard
      bucket="pending"
      title="Pending Invoices"
      subtitle="Open sales invoices not yet due, and drafts still going through approval"
      emptyText="No pending invoices."
    />
  );
}
