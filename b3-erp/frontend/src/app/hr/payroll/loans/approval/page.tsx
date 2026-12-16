'use client';

import LoansBoard from '@/components/hr/payroll/LoansBoard';

export default function LoanApprovalPage() {
  return <LoansBoard view="approval" title="Loan Approval & Disbursement" subtitle="Approve (not your own request) or reject pending loans, then disburse to create the EMI schedule" />;
}
