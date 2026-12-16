'use client';

import LoansBoard from '@/components/hr/payroll/LoansBoard';

export default function LoanRecoveryPage() {
  return <LoansBoard view="recovery" title="Loan Recovery" subtitle="EMIs falling due in a month; payroll withholds them and marks them deducted when salaries are paid" />;
}
