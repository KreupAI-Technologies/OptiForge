'use client';

import SalaryRevisionBoard from '@/components/hr/payroll/SalaryRevisionBoard';

export default function AnnualIncrementPage() {
  return (
    <SalaryRevisionBoard
      view="annual"
      title="Annual Increments"
      subtitle="Run the annual increment cycle: propose one percentage for many employees, then approve and implement each"
    />
  );
}
