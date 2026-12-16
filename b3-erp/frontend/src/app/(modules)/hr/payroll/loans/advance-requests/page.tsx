import { redirect } from 'next/navigation';

/** Duplicate of /hr/payroll/advances/requests, which is the screen in the HR menu. */
export default function Page() {
  redirect('/hr/payroll/advances/requests');
}
