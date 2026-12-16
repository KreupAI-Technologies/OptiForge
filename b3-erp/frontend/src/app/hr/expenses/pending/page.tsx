'use client';

import ClaimsBoard from '@/components/hr/expenses/ClaimsBoard';

export default function Page() {
  return <ClaimsBoard title="Pending Approvals" subtitle="Expense claims waiting for a decision. You cannot approve a claim you raised." kind="expense" statuses={["pending"]} allowNew={false} />;
}
