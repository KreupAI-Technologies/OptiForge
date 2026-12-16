'use client';

import SalesInvoicesBoard from '@/components/sales/SalesInvoicesBoard';

export default function OverdueInvoicesPage() {
  return (
    <SalesInvoicesBoard
      bucket="overdue"
      title="Overdue Invoices"
      subtitle="Posted sales invoices past their due date with money still owed"
      emptyText="No overdue invoices."
    />
  );
}
