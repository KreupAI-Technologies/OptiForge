'use client';

import SalesInvoicesBoard from '@/components/sales/SalesInvoicesBoard';

export default function PaidInvoicesPage() {
  return (
    <SalesInvoicesBoard
      bucket="paid"
      title="Paid Invoices"
      subtitle="Sales invoices settled in full by posted receipts"
      emptyText="No paid invoices yet."
    />
  );
}
