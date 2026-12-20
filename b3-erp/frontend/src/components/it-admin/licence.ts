import type { SubscriptionState } from '@/services/it-admin.service';

export const STATE_TEXT: Record<SubscriptionState, { label: string; cls: string; help: string }> = {
  unlimited: { label: 'No limits', cls: 'bg-gray-50 text-gray-700 border-gray-200', help: 'No subscription is set for this company, so nothing is limited.' },
  active: { label: 'Active', cls: 'bg-green-50 text-green-700 border-green-200', help: 'The subscription is running.' },
  expiring: { label: 'Ends soon', cls: 'bg-yellow-50 text-yellow-800 border-yellow-200', help: 'The subscription ends within 30 days.' },
  grace: { label: 'Ended, grace period', cls: 'bg-orange-50 text-orange-700 border-orange-200', help: 'The subscription has ended; everything still works until the grace period is over.' },
  expired: { label: 'Expired, read-only', cls: 'bg-red-50 text-red-700 border-red-200', help: 'The subscription and its grace period have ended. Users can read but not change data (administration still works).' },
};

export function seatText(used: number, limit: number | null): string {
  return limit == null ? `${used} in use (unlimited)` : `${used} of ${limit} in use`;
}
