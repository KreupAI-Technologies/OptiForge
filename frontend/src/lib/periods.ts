/** Period choices worked out from today's date, so a screen never offers a stale year. */

export interface PeriodOption {
  value: string;
  label: string;
}

/** First calendar year of the Indian financial year (April to March) a day falls in. */
const startYear = (d: Date) => (d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1);
const yearText = (y: number) => `${y}-${String((y + 1) % 100).padStart(2, '0')}`;

/** The financial year a day falls in, such as 2026-27. */
export const fiscalYearOf = (d: Date): string => yearText(startYear(d));

/** The latest financial years, newest first. */
export const recentFiscalYears = (count = 3, today = new Date()): string[] =>
  Array.from({ length: count }, (_, i) => yearText(startYear(today) - i));

/** The latest calendar months, newest first, such as 2026-12. */
export const recentMonths = (count = 12, today = new Date()): PeriodOption[] =>
  Array.from({ length: count }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    return {
      value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
    };
  });

/** The latest financial quarters, newest first, such as Q3-2026-27. */
export const recentFiscalQuarters = (count = 8, today = new Date()): PeriodOption[] =>
  Array.from({ length: count }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - i * 3, 1);
    const quarter = Math.floor(((d.getMonth() + 9) % 12) / 3) + 1;
    return { value: `Q${quarter}-${fiscalYearOf(d)}`, label: `Q${quarter} FY ${fiscalYearOf(d)}` };
  });

/** The calendar quarters, half years and year ahead, for a forecast. */
export const comingPeriods = (today = new Date()): PeriodOption[] => {
  const quarters = [1, 2].map((i) => {
    const d = new Date(today.getFullYear(), today.getMonth() + i * 3, 1);
    const text = `Q${Math.floor(d.getMonth() / 3) + 1}`;
    return { value: `${text}-${d.getFullYear()}`, label: `${text} ${d.getFullYear()}` };
  });
  const year = today.getFullYear() + 1;
  return [...quarters, { value: `H1-${year}`, label: `H1 ${year}` }, { value: `${year}`, label: `Full Year ${year}` }];
};

/**
 * Whether a day falls in the named period of a list's date filter, counted from
 * today. Weeks start on Monday; an unknown name keeps everything.
 */
export const inNamedPeriod = (value: unknown, period: string, today = new Date()): boolean => {
  if (period === 'all') return true;
  const d = new Date(String(value ?? ''));
  if (!value || Number.isNaN(d.getTime())) return false;
  const y = today.getFullYear();
  const m = today.getMonth();
  const day = today.getDate();
  const spans: Record<string, [Date, Date]> = {
    today: [new Date(y, m, day), new Date(y, m, day + 1)],
    yesterday: [new Date(y, m, day - 1), new Date(y, m, day)],
    'last-7-days': [new Date(y, m, day - 6), new Date(y, m, day + 1)],
    'last-30-days': [new Date(y, m, day - 29), new Date(y, m, day + 1)],
    week: [new Date(y, m, day - ((today.getDay() + 6) % 7)), new Date(y, m, day - ((today.getDay() + 6) % 7) + 7)],
    month: [new Date(y, m, 1), new Date(y, m + 1, 1)],
    'last-month': [new Date(y, m - 1, 1), new Date(y, m, 1)],
    quarter: [new Date(y, m - (m % 3), 1), new Date(y, m - (m % 3) + 3, 1)],
    year: [new Date(y, 0, 1), new Date(y + 1, 0, 1)],
  };
  const span = spans[period];
  return !span || (d >= span[0] && d < span[1]);
};

/** The month to open a report on: the current one, or the latest with rows in it. */
export const monthWithRows = (months: string[], today = new Date()): string => {
  const current = recentMonths(1, today)[0].value;
  const known = months.filter((m) => /^\d{4}-\d\d$/.test(m)).sort();
  return !known.length || known.includes(current) ? current : known[known.length - 1];
};
