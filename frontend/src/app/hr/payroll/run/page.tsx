'use client';

import PayrollRunsBoard from '@/components/hr/payroll/PayrollRunsBoard';

export default function PayrollRunPage() {
  return (
    <PayrollRunsBoard
      stage="run"
      title="Run Payroll"
      subtitle="Create a monthly run, process it into salary slips with PF, ESI, PT and TDS, and follow it to payment"
    />
  );
}
