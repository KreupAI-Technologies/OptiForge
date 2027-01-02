type DateInput = string | number | Date | null | undefined;

const NO_DATE = '—';

/** One look for dates everywhere: 05 Jan 2026. Tables sort and filter on this text, so it must not depend on the browser's language. */
const LOCALE = 'en-GB';
const DAY: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' };
const CLOCK: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };

const parse = (value: DateInput): Date | null => {
  if (value === null || value === undefined || value === '') return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** A date as 05 Jan 2026 unless `options` say otherwise, with a dash for a missing or unreadable date. */
export const dateText = (
  value: DateInput,
  locales?: Intl.LocalesArgument,
  options?: Intl.DateTimeFormatOptions,
): string => parse(value)?.toLocaleDateString(locales ?? LOCALE, options ?? DAY) ?? NO_DATE;

/** A date and time as 05 Jan 2026, 14:30, with a dash for a missing or unreadable date. */
export const dateTimeText = (
  value: DateInput,
  locales?: Intl.LocalesArgument,
  options?: Intl.DateTimeFormatOptions,
): string => parse(value)?.toLocaleString(locales ?? LOCALE, options ?? { ...DAY, ...CLOCK }) ?? NO_DATE;

/** A time as 14:30, with a dash for a missing or unreadable date. */
export const timeText = (
  value: DateInput,
  locales?: Intl.LocalesArgument,
  options?: Intl.DateTimeFormatOptions,
): string => parse(value)?.toLocaleTimeString(locales ?? LOCALE, options ?? CLOCK) ?? NO_DATE;

/** Whole percent of `part` in `total`; 0 when there is no total. */
export const percentOf = (part: number, total: number): number => {
  const share = (Number(part) / Number(total)) * 100;
  return Number.isFinite(share) ? Math.round(share) : 0;
};

/** Copies of the rows with the named fields as numbers (the API sends decimals as text). */
export const withNumbers = <T extends object>(rows: T[], keys: readonly (keyof T)[]): T[] =>
  rows.map((row) => {
    const copy = { ...row };
    for (const k of keys) copy[k] = (Number(row[k]) || 0) as T[keyof T];
    return copy;
  });

/** `part` in `total` as percent text with fixed decimals; 0 when there is no total. */
export const percentText = (part: number, total: number, digits = 0): string => {
  const share = (Number(part) / Number(total)) * 100;
  return (Number.isFinite(share) ? share : 0).toFixed(digits);
};

/** How far a deadline is: "12 days left", "due today" or "3 days overdue". */
export const daysLeftText = (days: number): string => {
  const n = Math.abs(days);
  if (!n) return 'due today';
  return `${n} ${n === 1 ? 'day' : 'days'} ${days > 0 ? 'left' : 'overdue'}`;
};
