import { redirect } from 'next/navigation';

/**
 * The Role Master read a separate roles table that sign-in and permissions never used.
 * Logins and roles are managed in IT admin.
 */
export default function RoleMasterPage() {
  redirect('/it-admin/roles');
}
