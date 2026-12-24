import { companyCurrency } from '@/lib/currency';

const COMMON = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'CAD', 'AUD', 'JPY', 'CNY', 'MXN'];
const names = new Intl.DisplayNames(['en'], { type: 'currency' });

/** The currencies a record can be in: the company's own first, then the common ones. */
export function currencyChoices(current?: string): string[] {
  return [...new Set([companyCurrency(), ...COMMON, ...(current ? [current] : [])])];
}

/** Options for a currency `<select>`. Pass the value it holds, so an unusual one still shows. */
export function CurrencyOptions({ current }: { current?: string }) {
  return currencyChoices(current).map((code) => (
    <option key={code} value={code}>
      {code} - {names.of(code) ?? code}
    </option>
  ));
}
