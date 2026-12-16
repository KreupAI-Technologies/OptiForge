import { redirect } from 'next/navigation';

/** Duplicate of /hr/payroll/increment/letters, which is the screen in the HR menu. */
export default function Page() {
  redirect('/hr/payroll/increment/letters');
}
