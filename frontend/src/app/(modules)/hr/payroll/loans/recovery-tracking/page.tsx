import { redirect } from 'next/navigation';

/** Duplicate of /hr/payroll/loans/recovery, which is the screen in the HR menu. */
export default function Page() {
  redirect('/hr/payroll/loans/recovery');
}
