'use client';

import ClaimsBoard from '@/components/hr/expenses/ClaimsBoard';

export default function Page() {
  return <ClaimsBoard title="Approved Expenses" subtitle="Approved claims waiting for payment, and those already paid." kind="expense" statuses={["approved", "paid"]} allowNew={false} />;
}
