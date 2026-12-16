'use client';

import PayrollRunsBoard from '@/components/hr/payroll/PayrollRunsBoard';

export default function PayrollVerificationPage() {
  return (
    <PayrollRunsBoard
      stage="verification"
      title="Payroll Verification & Approval"
      subtitle="Check processed runs slip by slip, verify them, and approve (approval must be by someone other than who processed the run)"
    />
  );
}
