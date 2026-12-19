import type { PriceChange } from './PricingVersionControl';

const norm = (k: string) => k.toLowerCase().replace(/[^a-z]/g, '');

/**
 * Map spreadsheet rows to price changes. Columns (any common spelling):
 * Product Code / SKU, Product Name, Old Price, New Price, Reason.
 * Rows without a code, a name or a valid new price are skipped and counted.
 */
export function priceChangesFromRows(rows: Record<string, unknown>[]): { changes: PriceChange[]; skipped: number } {
  const changes: PriceChange[] = [];
  let skipped = 0;
  for (const row of rows) {
    const get = (...keys: string[]) => {
      for (const k of Object.keys(row)) if (keys.includes(norm(k))) return String(row[k] ?? '').trim();
      return '';
    };
    const num = (v: string) => (v === '' ? NaN : Number(v.replace(/,/g, '')));
    const productId = get('productid', 'productcode', 'code', 'sku', 'itemcode');
    const productName = get('productname', 'name', 'product', 'description');
    const oldPrice = num(get('oldprice', 'currentprice', 'price'));
    const newPrice = num(get('newprice', 'revisedprice'));
    if (!productId || !productName || !Number.isFinite(newPrice) || newPrice < 0) {
      skipped += 1;
      continue;
    }
    const old = Number.isFinite(oldPrice) && oldPrice >= 0 ? oldPrice : 0;
    changes.push({
      productId,
      productName,
      oldPrice: old,
      newPrice,
      changePercent: old > 0 ? Math.round(((newPrice - old) / old) * 10000) / 100 : 0,
      reason: get('reason', 'remarks', 'notes') || undefined,
    });
  }
  return { changes, skipped };
}
