'use client';

import QuotationsBoard from '@/components/sales/QuotationsBoard';

export default function ConvertedQuotationsPage() {
  return (
    <QuotationsBoard
      title="Converted Quotations"
      subtitle="Quotations that became sales orders"
      statuses={['converted']}
      emptyText="No quotations have been converted yet."
    />
  );
}
