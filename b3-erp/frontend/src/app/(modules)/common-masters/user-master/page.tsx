import { redirect } from 'next/navigation';

/**
 * The User Master read a separate users table that sign-in and permissions never used.
 * Logins and roles are managed in IT admin.
 */
export default function UserMasterPage() {
  redirect('/it-admin/users');
}
