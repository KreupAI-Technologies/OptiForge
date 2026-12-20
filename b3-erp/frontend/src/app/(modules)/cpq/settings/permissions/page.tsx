import { redirect } from 'next/navigation';

/**
 * CPQ permission roles were a separate list (with a typed-in user count) that
 * nothing checked. What a user may do in CPQ comes from their roles.
 */
export default function CpqPermissionsPage() {
  redirect('/it-admin/roles');
}
