/**
 * Calendar-day helpers in the browser's own time zone. `toISOString()` gives
 * the UTC day, which is yesterday or tomorrow for part of the day in India.
 */
export function localDay(value: string | Date = new Date()): string {
  // A bare date is already a calendar day; Date() would read it as UTC midnight.
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** True when the value falls on today's local calendar day. */
export function isToday(value: string | Date | null | undefined, now: Date = new Date()): boolean {
  if (!value) return false;
  return localDay(value) === localDay(now);
}

/** First and last day of the month that contains `now`, as YYYY-MM-DD. */
export function monthRange(now: Date = new Date()): { from: string; to: string } {
  return {
    from: localDay(new Date(now.getFullYear(), now.getMonth(), 1)),
    to: localDay(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  };
}
