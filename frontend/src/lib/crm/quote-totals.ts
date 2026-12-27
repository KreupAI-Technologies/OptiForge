export interface QuoteLine {
  quantity: number;
  unitPrice: number;
  /** Discount on the line as an amount, not a percentage. */
  discount: number;
  /** Rate of tax in percent, on quotes that tax each line. */
  tax?: number;
}

/** What a saved quote carries beyond its lines: a discount on the whole, and tax. */
export interface QuoteExtras {
  otherDiscount: number;
  /** Share of tax on the whole quote; null when each line has its own rate. */
  taxRate: number | null;
}

const round = (value: number) => Math.round(value * 100) / 100;
const gross = (lines: QuoteLine[]) => lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);
const lineDiscounts = (lines: QuoteLine[]) => lines.reduce((sum, l) => sum + (Number(l.discount) || 0), 0);

export function quoteExtras(
  saved: { subtotal?: number | null; discountAmount?: number | null; taxAmount?: number | null },
  lines: QuoteLine[],
): QuoteExtras {
  const discount = Number(saved.discountAmount) || 0;
  const net = (Number(saved.subtotal) || gross(lines)) - discount;
  return {
    otherDiscount: Math.max(0, round(discount - lineDiscounts(lines))),
    taxRate: lines.some((l) => l.tax !== undefined) ? null : net > 0 ? (Number(saved.taxAmount) || 0) / net : 0,
  };
}

/** Totals of an edited quote, keeping its overall discount and its rates of tax. */
export function quoteTotals(lines: QuoteLine[], extras: QuoteExtras) {
  const subtotal = round(gross(lines));
  const totalDiscount = round(lineDiscounts(lines) + extras.otherDiscount);
  const tax = round(
    extras.taxRate === null
      ? lines.reduce((sum, l) => sum + ((l.quantity * l.unitPrice - l.discount) * (l.tax ?? 0)) / 100, 0)
      : (subtotal - totalDiscount) * extras.taxRate,
  );
  return { subtotal, totalDiscount, tax, total: round(subtotal - totalDiscount + tax) };
}
