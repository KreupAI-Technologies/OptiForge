import { redirect } from 'next/navigation';

/** Duplicate of /hr/payroll/bonus/schemes, which is the screen in the HR menu. */
export default function Page() {
  redirect('/hr/payroll/bonus/schemes');
}
