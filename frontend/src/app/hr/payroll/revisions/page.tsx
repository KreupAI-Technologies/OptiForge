'use client';

import SalaryRevisionBoard from '@/components/hr/payroll/SalaryRevisionBoard';

export default function PayrollRevisionsPage() {
  return (
    <SalaryRevisionBoard
      view="revisions"
      title="Salary Revisions"
      subtitle="Proposed, approved and implemented changes to employee salaries; implementing one updates the employee's pay from the next payroll run"
    />
  );
}
