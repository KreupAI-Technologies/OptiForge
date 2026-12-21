'use client';

import QuotationsBoard from '@/components/sales/QuotationsBoard';

export default function ExpiredQuotationsPage() {
  return (
    <QuotationsBoard
      title="Expired and Rejected Quotations"
      subtitle="Quotations that lapsed or were declined; revise them into a new draft"
      statuses={['expired', 'rejected']}
      emptyText="No expired or rejected quotations."
    />
  );
}
