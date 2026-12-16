'use client';

import ClaimsBoard from '@/components/hr/expenses/ClaimsBoard';

export default function Page() {
  return <ClaimsBoard title="Submit Travel Expense" subtitle="Claim expenses for a trip." kind="travel" openNew />;
}
