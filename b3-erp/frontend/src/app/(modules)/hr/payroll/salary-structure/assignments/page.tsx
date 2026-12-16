import { redirect } from 'next/navigation';

/** Duplicate of /hr/payroll/assignments, which is the screen in the HR menu. */
export default function Page() {
  redirect('/hr/payroll/assignments');
}
