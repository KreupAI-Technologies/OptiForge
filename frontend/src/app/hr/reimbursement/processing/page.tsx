'use client';

import ClaimsBoard from '@/components/hr/expenses/ClaimsBoard';

export default function Page() {
  return <ClaimsBoard title="Reimbursements to Pay" subtitle="Approved claims: record the payment once it is made." statuses={["approved"]} allowNew={false} />;
}
