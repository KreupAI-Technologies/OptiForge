/** Leave encashment arithmetic, kept pure so it can be tested on its own. */

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Indian financial year (April to March) of a date, e.g. 2026-12-19 -> "2026-27". */
export function financialYearOf(date: Date): string {
  const y = date.getFullYear();
  const start = date.getMonth() >= 3 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/**
 * Pay for one encashed day: monthly basic salary / divisor (26 working days
 * by default, LEAVE_ENCASHMENT_DAYS_DIVISOR), to the paisa.
 */
export function perDayRate(monthlyBasic: number, divisor: number): number {
  if (!(monthlyBasic > 0) || !(divisor > 0)) return 0;
  return r2(monthlyBasic / divisor);
}

export function encashmentDivisor(
  env: string | undefined = process.env.LEAVE_ENCASHMENT_DAYS_DIVISOR,
): number {
  const n = Number(env);
  return Number.isFinite(n) && n > 0 ? n : 26;
}

/**
 * Days that can still be encashed: what is free in the balance (available
 * less what is pending in leave applications and encashments), capped by the
 * leave type's maxEncashmentDays when that is set.
 */
export function encashableDays(input: {
  available: number;
  pending: number;
  maxEncashmentDays: number | null;
}): number {
  const free = Math.max(0, Number(input.available) - Number(input.pending));
  const cap = Number(input.maxEncashmentDays ?? 0);
  return r2(cap > 0 ? Math.min(free, cap) : free);
}

export function encashmentAmount(days: number, rate: number): number {
  return r2(days * rate);
}
