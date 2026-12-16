'use client';

import ClaimsBoard from '@/components/hr/expenses/ClaimsBoard';

export default function Page() {
  return <ClaimsBoard title="Pending Reimbursements" subtitle="Claims of every type waiting for approval." statuses={["pending"]} allowNew={false} />;
}
