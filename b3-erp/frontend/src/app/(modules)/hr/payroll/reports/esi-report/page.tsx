import { redirect } from 'next/navigation';

/** Duplicate of /hr/payroll/reports/esi, which is the screen in the HR menu. */
export default function Page() {
  redirect('/hr/payroll/reports/esi');
}
