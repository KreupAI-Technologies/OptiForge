import { redirect } from 'next/navigation';

/**
 * Markup settings were a second markup table that pricing never read. The
 * markups pricing applies are the markup rules.
 */
export default function MarkupSettingsPage() {
  redirect('/estimation/pricing/markup');
}
