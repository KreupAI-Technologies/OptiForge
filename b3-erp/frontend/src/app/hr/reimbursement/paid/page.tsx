'use client';

import ClaimsBoard from '@/components/hr/expenses/ClaimsBoard';

export default function Page() {
  return <ClaimsBoard title="Paid Reimbursements" subtitle="Claims paid, with method and reference." statuses={["paid"]} allowNew={false} />;
}
