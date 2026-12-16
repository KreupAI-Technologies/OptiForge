'use client';

import ClaimsBoard from '@/components/hr/expenses/ClaimsBoard';

export default function Page() {
  return <ClaimsBoard title="Submit Expense" subtitle="Raise a new expense claim." kind="expense" openNew />;
}
