import { redirect } from 'next/navigation';

/**
 * The free-text policy list that lived here enforced nothing. The rules that
 * do apply (password, two-factor, sessions, roles) are checked on the
 * compliance page, which links to each setting.
 */
export default function RolePoliciesPage() {
  redirect('/it-admin/audit/compliance');
}
