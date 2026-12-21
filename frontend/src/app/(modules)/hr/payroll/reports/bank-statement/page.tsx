import { redirect } from 'next/navigation';

/** Duplicate of /hr/payroll/reports/bank, which is the screen in the HR menu. */
export default function Page() {
  redirect('/hr/payroll/reports/bank');
}
