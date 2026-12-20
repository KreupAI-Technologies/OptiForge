import { redirect } from 'next/navigation';

/**
 * The CPQ notification toggles and reminder days were stored but nothing sent
 * them. CPQ settings that take effect are on the general settings page.
 */
export default function CpqNotificationSettingsPage() {
  redirect('/cpq/settings/general');
}
