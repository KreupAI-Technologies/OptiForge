'use client';

import PayrollRunsBoard from '@/components/hr/payroll/PayrollRunsBoard';

export default function PayrollDisbursementPage() {
  return (
    <PayrollRunsBoard
      stage="disbursement"
      title="Salary Disbursement"
      subtitle="Post approved runs to the ledger, download the bank advice and record the salary payment"
    />
  );
}
