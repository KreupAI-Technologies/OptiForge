import { localDay } from '@/lib/local-day';
import { companyCurrency } from '@/lib/currency';

/**
 * Period choices for the ledger statements. "Financial year to date" sends no
 * start date, so the server uses the company's own financial year start.
 */
export const PERIOD_OPTIONS = [
  { value: 'fy-to-date', label: 'Financial year to date' },
  { value: 'this-month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'this-quarter', label: 'This quarter' },
  { value: 'last-quarter', label: 'Last quarter' },
  { value: 'this-year', label: 'This calendar year' },
  { value: 'last-year', label: 'Last calendar year' },
  { value: 'custom', label: 'Custom dates' },
] as const;

export type PeriodKey = (typeof PERIOD_OPTIONS)[number]['value'];

export interface PeriodRange {
  /** Missing = start of the financial year (server decides). */
  from?: string;
  to: string;
}

export function resolvePeriod(key: PeriodKey, now: Date = new Date(), custom?: { from?: string; to?: string }): PeriodRange {
  const y = now.getFullYear();
  const m = now.getMonth();
  const range = (a: Date, b: Date) => ({ from: localDay(a), to: localDay(b) });
  switch (key) {
    case 'this-month':
      return range(new Date(y, m, 1), new Date(y, m + 1, 0));
    case 'last-month':
      return range(new Date(y, m - 1, 1), new Date(y, m, 0));
    case 'this-quarter': {
      const q = Math.floor(m / 3) * 3;
      return range(new Date(y, q, 1), new Date(y, q + 3, 0));
    }
    case 'last-quarter': {
      const q = Math.floor(m / 3) * 3 - 3;
      return range(new Date(y, q, 1), new Date(y, q + 3, 0));
    }
    case 'this-year':
      return range(new Date(y, 0, 1), new Date(y, 11, 31));
    case 'last-year':
      return range(new Date(y - 1, 0, 1), new Date(y - 1, 11, 31));
    case 'custom':
      return { from: custom?.from || undefined, to: custom?.to || localDay(now) };
    case 'fy-to-date':
    default:
      return { to: localDay(now) };
  }
}

export const formatAmount = (n: number | null | undefined, currency = companyCurrency()) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(
    Number.isFinite(Number(n)) ? Number(n) : 0,
  );

export const formatPercent = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${n.toFixed(1)}%`);

/** Save a downloaded statement under a readable file name. */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const EXPORT_EXTENSION = { pdf: 'pdf', excel: 'xlsx', csv: 'csv' } as const;
