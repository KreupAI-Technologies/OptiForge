'use client';

import SalaryRevisionBoard from '@/components/hr/payroll/SalaryRevisionBoard';

export default function IncrementLettersPage() {
  return (
    <SalaryRevisionBoard
      view="letters"
      title="Increment Letters"
      subtitle="Letters for implemented revisions: preview, print, download and e-mail to the employee"
    />
  );
}
