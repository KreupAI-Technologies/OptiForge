'use client';

import SalaryRevisionBoard from '@/components/hr/payroll/SalaryRevisionBoard';

export default function PayrollAssignmentsPage() {
  return (
    <SalaryRevisionBoard
      view="assignments"
      title="Salary Assignments"
      subtitle="Each employee's current basic, gross and CTC; revise one employee or several at once"
    />
  );
}
