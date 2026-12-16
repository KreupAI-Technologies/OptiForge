'use client';

import QuotationsBoard from '@/components/sales/QuotationsBoard';

export default function AcceptedQuotationsPage() {
  return (
    <QuotationsBoard
      title="Accepted Quotations"
      subtitle="Quotations the customer accepted; convert them into sales orders"
      statuses={['accepted']}
      emptyText="No accepted quotations waiting to be converted."
    />
  );
}
