import { companyCurrency } from '@/lib/currency';

/** An amount in full, with paise: books are read to the last digit. */
export const bookAmount = (n: number | null | undefined, currency = companyCurrency()): string =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: 2 }).format(Number(n) || 0);

/** A net debit balance the way books print it: "₹1,200.00 Dr", "₹300.00 Cr", or nothing at zero. */
export const drCr = (n: number | null | undefined, currency?: string): string => {
  const value = Number(n) || 0;
  if (!value) return '';
  return `${bookAmount(Math.abs(value), currency)} ${value > 0 ? 'Dr' : 'Cr'}`;
};

/** An amount for a debit or credit column: empty at zero. */
export const orBlank = (n: number, currency?: string): string => (n ? bookAmount(n, currency) : '');
