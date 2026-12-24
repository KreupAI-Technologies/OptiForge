import { companyCurrency } from '../../../common/tenancy';

/** Company CPQ settings that shape a quote (see CPQSettings). */
export interface QuoteRules {
  defaultQuoteValidityDays?: number | null;
  maxDiscountPercentage?: number | string | null;
}

/** Currency and validity a new quote gets when it doesn't say: the company's currency, the CPQ validity. */
export function quoteDefaults(
  data: { currency?: string | null; validityDays?: number | null },
  rules: QuoteRules | null | undefined,
): { currency?: string; validityDays?: number } {
  const out: { currency?: string; validityDays?: number } = {};
  if (!data.currency) out.currency = companyCurrency();
  if (!data.validityDays && Number(rules?.defaultQuoteValidityDays) > 0) {
    out.validityDays = Number(rules!.defaultQuoteValidityDays);
  }
  return out;
}

/** Why the discounts break the company's maximum discount, or null. */
export function discountProblem(
  rules: QuoteRules | null | undefined,
  headerDiscount: unknown,
  lines: Array<{
    discountPercentage?: unknown;
    name?: unknown;
    sku?: unknown;
    productName?: unknown;
  }> = [],
): string | null {
  const max = Number(rules?.maxDiscountPercentage);
  if (
    !rules ||
    rules.maxDiscountPercentage === null ||
    rules.maxDiscountPercentage === undefined ||
    !Number.isFinite(max)
  ) {
    return null;
  }
  const header = Number(headerDiscount) || 0;
  if (header > max)
    return `Quote discount ${header}% is above the ${max}% maximum set in CPQ settings`;
  for (const [i, line] of lines.entries()) {
    const d = Number(line.discountPercentage) || 0;
    if (d > max) {
      const name = String(line.name || line.productName || line.sku || `line ${i + 1}`);
      return `Discount ${d}% on ${name} is above the ${max}% maximum set in CPQ settings`;
    }
  }
  return null;
}
