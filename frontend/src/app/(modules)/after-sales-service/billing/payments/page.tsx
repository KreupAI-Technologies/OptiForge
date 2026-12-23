'use client';

import { InvoicesBoard } from '@/components/after-sales-service/billing/InvoicesBoard';

export default function ServicePaymentsPage() {
  return (
    <div className="p-3">
      <InvoicesBoard preset="payments" />
    </div>
  );
}
