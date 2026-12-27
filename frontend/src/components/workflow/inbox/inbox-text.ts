import { currencySign } from '@/lib/currency';
import { dateText, timeText } from '@/lib/date-text';
import type { InboxItem } from '@/services/workflow-inbox.service';

const DAY_MS = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const daysAgo = (at: string, now: Date) => Math.round((startOfDay(now) - startOfDay(new Date(at))) / DAY_MS);

/** The heading an item stands under when the list runs by date. */
export function dayGroup(at: string, now = new Date()): string {
  const days = daysAgo(at, now);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'Last 7 days';
  if (days < 30) return 'Last 30 days';
  return 'Older';
}

/** Time for today, weekday within the week, date before that. */
export function shortTime(at: string, now = new Date()): string {
  const days = daysAgo(at, now);
  if (days <= 0) return timeText(at);
  if (days < 7) return dateText(at, undefined, { weekday: 'short' });
  return dateText(at, undefined, { day: '2-digit', month: 'short' });
}

/** How far the deadline is, such as "3 days late" or "Due in 5 h"; nothing once decided. */
export function dueText(item: Pick<InboxItem, 'dueAt' | 'status'>, now = Date.now()): string {
  if (item.status !== 'pending' || !item.dueAt) return '';
  const left = new Date(item.dueAt).getTime() - now;
  const hours = Math.max(1, Math.round(Math.abs(left) / 3_600_000));
  const days = Math.round(hours / 24);
  const span = hours < 48 ? `${hours} h` : `${days} days`;
  return left < 0 ? `${span} late` : `Due in ${span}`;
}

export const money = (amount: number, currency?: string | null): string =>
  `${amount < 0 ? '-' : ''}${currencySign(currency)}${Math.abs(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export const initials = (name: string): string =>
  name
    .split(/[\s.@_-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

export function fileSize(bytes: number | null): string {
  if (!bytes) return '';
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export type SnoozeChoice = 'later' | 'tomorrow' | 'week';

/** In three hours, tomorrow at nine, or next Monday at nine. */
export function snoozeUntil(choice: SnoozeChoice, now = new Date()): Date {
  if (choice === 'later') return new Date(now.getTime() + 3 * 3_600_000);
  const days = choice === 'tomorrow' ? 1 : (8 - now.getDay()) % 7 || 7;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 9);
}
