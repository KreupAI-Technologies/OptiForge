import { redirect } from 'next/navigation';

/** Old route: backups and data export live on Database → Backup. */
export default function BackupRedirect() {
  redirect('/it-admin/database/backup');
}
