'use client';

import ReturnsBoard from '@/components/sales/returns/ReturnsBoard';

export default function ReturnRefundsPage() {
  return (
    <ReturnsBoard
      title="Return Refunds"
      subtitle="Returns settled by a credit note to the customer"
      resolution="refund"
    />
  );
}
