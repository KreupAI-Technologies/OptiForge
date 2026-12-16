'use client';

import QuotationsBoard from '@/components/sales/QuotationsBoard';

export default function QuotationsPage() {
  return (
    <QuotationsBoard
      title="Quotations"
      subtitle="Every quotation and the step it can take next"
      statuses={['draft', 'under_review', 'sent', 'accepted', 'rejected', 'expired', 'converted']}
      emptyText="No quotations yet."
    />
  );
}
