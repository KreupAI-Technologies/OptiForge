'use client';

import ClaimsBoard from '@/components/hr/expenses/ClaimsBoard';

export default function Page() {
  return <ClaimsBoard title="Rejected Expenses" subtitle="Correct a rejected claim and resubmit it." kind="expense" statuses={["rejected"]} allowNew={false} />;
}
