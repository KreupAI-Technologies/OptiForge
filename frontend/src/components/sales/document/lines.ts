import { listStart, listStartNumber } from '@/lib/option-lists';

/** One line of a quotation or sales order being entered. */
export interface DocLine {
  key: string;
  /** Core item id, when the product code is an inventory item. */
  productId?: string;
  productCode: string;
  productName: string;
  description: string;
  quantity: number;
  unit: string;
  /** List price the pricing engine started from. */
  listPrice?: number;
  unitPrice: number;
  discountPercent: number;
  taxRate: number;
  unitCost?: number;
  /** The user typed the price or discount: repricing leaves the line alone. */
  manual: boolean;
  /** What pricing did, or why it could not price the line. */
  priceNote?: string;
  /** What a saved line holds beyond the columns shown, kept when it is saved again. */
  saved?: SavedLine;
}

export interface SavedLine {
  itemId?: string;
  itemCode?: string;
  bomId?: string;
  specifications?: string;
  deliveryDate?: string;
  notes?: string;
}

/** The saved details that still hold: another product has its own item, BOM and specifications. */
export function keptDetails({ saved, productCode }: DocLine): SavedLine {
  if (!saved) return {};
  const { itemId, itemCode, bomId, specifications, deliveryDate, notes } = saved;
  const same = (itemCode ?? '').trim() === (productCode ?? '').trim();
  return { deliveryDate, notes, ...(same ? { itemId, bomId, specifications } : {}) };
}

let seq = 0;
export const newLine = (taxRate = listStartNumber('tax_rate')): DocLine => ({
  key: `l${Date.now()}-${++seq}`,
  productCode: '',
  productName: '',
  description: '',
  quantity: 1,
  unit: listStart('units'),
  unitPrice: 0,
  discountPercent: 0,
  taxRate,
  manual: false,
});

const r2 = (v: number) => Math.round(v * 100) / 100;

export function lineAmounts(l: DocLine) {
  const gross = (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0);
  const discount = (gross * (Number(l.discountPercent) || 0)) / 100;
  const taxable = gross - discount;
  const tax = (taxable * (Number(l.taxRate) || 0)) / 100;
  const cost = (Number(l.quantity) || 0) * (Number(l.unitCost) || 0);
  return {
    gross: r2(gross),
    discount: r2(discount),
    taxable: r2(taxable),
    tax: r2(tax),
    total: r2(taxable + tax),
    margin: l.unitCost && taxable > 0 ? ((taxable - cost) / taxable) * 100 : undefined,
  };
}

export function documentTotals(lines: DocLine[]) {
  const t = { gross: 0, discount: 0, taxable: 0, tax: 0, total: 0, cost: 0, costed: true };
  for (const l of lines) {
    const a = lineAmounts(l);
    t.gross += a.gross;
    t.discount += a.discount;
    t.taxable += a.taxable;
    t.tax += a.tax;
    t.total += a.total;
    if (l.unitCost) t.cost += (Number(l.quantity) || 0) * l.unitCost;
    else if (a.taxable > 0) t.costed = false;
  }
  return {
    gross: r2(t.gross),
    discount: r2(t.discount),
    taxable: r2(t.taxable),
    tax: r2(t.tax),
    total: r2(t.total),
    /** Gross margin %, only when every priced line has a cost. */
    margin: t.costed && t.taxable > 0 ? ((t.taxable - t.cost) / t.taxable) * 100 : undefined,
  };
}

/** Problems that stop the document being saved. */
export function lineErrors(lines: DocLine[]): string[] {
  const errors: string[] = [];
  const filled = lines.filter((l) => l.productName.trim() || l.productCode.trim());
  if (!filled.length) errors.push('Add at least one line');
  filled.forEach((l, i) => {
    const n = `Line ${i + 1}`;
    if (!l.productName.trim()) errors.push(`${n}: give the product name`);
    if (!(Number(l.quantity) > 0)) errors.push(`${n}: quantity must be above zero`);
    if (!(Number(l.unitPrice) > 0)) errors.push(`${n}: give the unit price`);
    if (Number(l.discountPercent) < 0 || Number(l.discountPercent) > 100) errors.push(`${n}: discount must be 0-100%`);
  });
  return errors;
}

/**
 * Lines from a CSV with a header row naming any of: code, name, description,
 * quantity, unit, price, discount, tax. Quoted fields may hold commas.
 */
export function parseLinesCsv(text: string, defaultTax: number): DocLine[] {
  const rows = text
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean)
    .map(splitCsv);
  if (rows.length < 2) throw new Error('The file needs a header row and at least one line');
  const head = rows[0].map((h) => h.toLowerCase().replace(/[^a-z]/g, ''));
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const c = {
    code: col('code', 'productcode', 'itemcode', 'sku'),
    name: col('name', 'productname', 'itemname', 'product', 'item'),
    desc: col('description', 'desc'),
    qty: col('quantity', 'qty'),
    unit: col('unit', 'uom'),
    price: col('price', 'unitprice', 'rate'),
    disc: col('discount', 'discountpercent', 'disc'),
    tax: col('tax', 'taxrate', 'gst'),
  };
  if (c.code < 0 && c.name < 0) throw new Error('The header must name a code or name column');
  if (c.qty < 0) throw new Error('The header must name a quantity column');
  return rows.slice(1).map((r, i) => {
    const num = (idx: number, d: number) => {
      if (idx < 0 || r[idx] === undefined || r[idx] === '') return d;
      const v = Number(String(r[idx]).replace(/[^0-9.\-]/g, ''));
      if (!Number.isFinite(v)) throw new Error(`Row ${i + 2}: "${r[idx]}" is not a number`);
      return v;
    };
    const price = num(c.price, 0);
    const disc = num(c.disc, 0);
    return {
      ...newLine(num(c.tax, defaultTax)),
      productCode: c.code >= 0 ? r[c.code] ?? '' : '',
      productName: c.name >= 0 ? r[c.name] ?? '' : '',
      description: c.desc >= 0 ? r[c.desc] ?? '' : '',
      quantity: num(c.qty, 1),
      unit: (c.unit >= 0 && r[c.unit]) || listStart('units'),
      unitPrice: price,
      discountPercent: disc,
      // A price in the file is the agreed price: pricing leaves it alone.
      manual: price > 0,
    };
  });
}

function splitCsv(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}
