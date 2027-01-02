/** The periods a report page can be narrowed to. */
export const REPORT_PERIODS = [
  'all',
  'today',
  'last-7-days',
  'last-30-days',
  'last-90-days',
  'last-365-days',
  'this-week',
  'this-month',
  'last-month',
  'this-quarter',
  'this-year',
] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

/** The period named in a query string; anything unknown is the whole history. */
export const reportPeriod = (v: unknown, fallback: ReportPeriod = 'all'): ReportPeriod =>
  REPORT_PERIODS.includes(v as ReportPeriod) ? (v as ReportPeriod) : fallback;

/** Length of a `last-N-days` period; 30 for every other one. */
export const daysOf = (period?: ReportPeriod): number =>
  Number(/^last-(\d+)-days$/.exec(period ?? '')?.[1] ?? 30);

/** First day of the period as SQL, or null for the whole history. */
export function periodStart(period: ReportPeriod): string | null {
  switch (period) {
    case 'today':
      return 'CURRENT_DATE';
    case 'last-7-days':
    case 'last-30-days':
    case 'last-90-days':
    case 'last-365-days':
      // Today is one of the days.
      return `CURRENT_DATE - ${daysOf(period) - 1}`;
    case 'this-week':
    case 'this-month':
    case 'this-quarter':
    case 'this-year':
      return `date_trunc('${period.slice(5)}', CURRENT_DATE)`;
    case 'last-month':
      return `date_trunc('month', CURRENT_DATE) - interval '1 month'`;
    default:
      return null;
  }
}

/**
 * SQL condition that keeps the rows whose `column` falls in the period. Both
 * arguments come from code (the period from the list above), never from a user.
 */
export function inPeriod(column: string, period: ReportPeriod): string {
  const start = periodStart(period);
  if (!start) return 'true';
  const end = {
    today: 'CURRENT_DATE + 1',
    'last-7-days': 'CURRENT_DATE + 1',
    'last-30-days': 'CURRENT_DATE + 1',
    'last-90-days': 'CURRENT_DATE + 1',
    'last-365-days': 'CURRENT_DATE + 1',
    'this-week': `${start} + interval '1 week'`,
    'this-month': `${start} + interval '1 month'`,
    'last-month': `date_trunc('month', CURRENT_DATE)`,
    'this-quarter': `${start} + interval '3 months'`,
    'this-year': `${start} + interval '1 year'`,
  }[period as Exclude<ReportPeriod, 'all'>];
  return `(${column} >= ${start} AND ${column} < ${end})`;
}
