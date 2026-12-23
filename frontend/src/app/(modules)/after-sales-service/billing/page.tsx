'use client';

import { InvoicesBoard } from '@/components/after-sales-service/billing/InvoicesBoard';

export default function ServiceBillingPage() {
  return (
    <div className="p-3">
      <InvoicesBoard preset="all" />
    </div>
  );
}
