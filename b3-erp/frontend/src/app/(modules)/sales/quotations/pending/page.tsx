'use client';

import QuotationsBoard from '@/components/sales/QuotationsBoard';

export default function PendingQuotationsPage() {
  return (
    <QuotationsBoard
      title="Pending Quotations"
      subtitle="Drafts to send, quotations awaiting margin approval, and quotations awaiting the customer"
      statuses={['draft', 'under_review', 'sent']}
      emptyText="No pending quotations."
    />
  );
}
