import { redirect } from 'next/navigation';

/**
 * Employees have one master: the HR employee records. The old common-masters
 * screen kept its own copy in page state (adds and edits were lost on reload)
 * and padded rows with invented dates, so it now opens the HR profiles screen.
 */
export default function EmployeeMasterPage() {
  redirect('/hr/employees/profiles');
}
