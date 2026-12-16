'use client';

import { InvoicesBoard } from '@/components/after-sales-service/billing/InvoicesBoard';

export default function ServiceBillingPage() {
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <InvoicesBoard preset="all" />
    </div>
  );
}
