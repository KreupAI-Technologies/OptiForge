'use client';

import LoansBoard from '@/components/hr/payroll/LoansBoard';

export default function LoanRequestsPage() {
  return <LoansBoard view="requests" title="Loan Requests" subtitle="Request employee loans by type; the EMI is computed from the amount, rate and tenure" />;
}
