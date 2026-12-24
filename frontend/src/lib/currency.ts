/**
 * The one place that decides which currency an amount is written in: the
 * record's own when it has one, else the company's base currency
 * (Common masters > Company), which AppFrame reads once at sign-in.
 * Amounts are never converted.
 */
export const DEFAULT_CURRENCY = 'INR';

const CODE = /^[A-Z]{3}$/;
const asCode = (value: unknown): string | null => {
  const code = String(value ?? '').trim().toUpperCase();
  return CODE.test(code) ? code : null;
};

let company = DEFAULT_CURRENCY;

/** The base currency of the company the user works in. */
export const companyCurrency = (): string => company;

export function setCompanyCurrency(code: unknown): void {
  company = asCode(code) ?? DEFAULT_CURRENCY;
}

const signs = new Map<string, string>();

/** The sign to write in front of an amount: `₹`, `$`, or `AED ` for a currency without one. */
export function currencySign(recordCurrency?: unknown): string {
  const code = asCode(recordCurrency) ?? company;
  let sign = signs.get(code);
  if (sign === undefined) {
    try {
      const parts = new Intl.NumberFormat('en', { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' });
      sign = parts.formatToParts(0).find((p) => p.type === 'currency')?.value ?? code;
    } catch {
      sign = code;
    }
    if (/^[A-Za-z]+$/.test(sign)) sign += '\u00a0';
    signs.set(code, sign);
  }
  return sign;
}

/** A short amount for a figure tile: ₹19.4L and ₹1.2Cr for rupees, $1.9M for the rest. */
export function compactMoney(amount: number | string | null | undefined, recordCurrency?: unknown): string {
  const value = Number(amount) || 0;
  const size = Math.abs(value);
  const steps: [number, string][] =
    (asCode(recordCurrency) ?? company) === 'INR'
      ? [[1e7, 'Cr'], [1e5, 'L'], [1e3, 'K']]
      : [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
  const step = steps.find(([from]) => size >= from);
  const text = step ? `${Number((size / step[0]).toFixed(1))}${step[1]}` : String(Math.round(size));
  return `${value < 0 ? '-' : ''}${currencySign(recordCurrency)}${text}`;
}

/** The currency of a total: the one all its rows are in, else none (the company's). */
export function sharedCurrency(rows: readonly { currency?: unknown }[]): string | undefined {
  const codes = new Set(rows.map((r) => asCode(r.currency) ?? company));
  return codes.size === 1 ? [...codes][0] : undefined;
}
