import { redirect } from 'next/navigation';

/** Duplicate of /hr/payroll/verification, which is the screen in the HR menu. */
export default function Page() {
  redirect('/hr/payroll/verification');
}
