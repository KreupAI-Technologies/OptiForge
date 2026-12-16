'use client';

import ClaimsBoard from '@/components/hr/expenses/ClaimsBoard';

export default function Page() {
  return <ClaimsBoard title="Reimbursement Settlement" subtitle="Approved claims to settle and the payments made." statuses={["approved", "paid"]} allowNew={false} />;
}
