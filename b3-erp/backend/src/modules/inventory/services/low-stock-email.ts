/** One row of GET inventory/stock-balances/reorder-analysis itemsBelowReorder. */
export interface LowStockRow {
  itemCode?: string | null;
  itemName?: string | null;
  currentQuantity: number;
  reorderLevel: number;
  reorderQuantity?: number;
  uom?: string;
}

const esc = (v: unknown) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

/** Out-of-stock rows first, then by how far below the reorder level the item is. */
export function sortLowStock(rows: LowStockRow[]): LowStockRow[] {
  const gap = (r: LowStockRow) => r.reorderLevel - r.currentQuantity;
  return [...rows].sort((a, b) => {
    const outA = a.currentQuantity <= 0 ? 0 : 1;
    const outB = b.currentQuantity <= 0 ? 0 : 1;
    return outA - outB || gap(b) - gap(a) || String(a.itemCode).localeCompare(String(b.itemCode));
  });
}

/** Subject, HTML and plain-text bodies of the low-stock digest. */
export function buildLowStockEmail(companyName: string, rows: LowStockRow[], asOf = new Date()) {
  const sorted = sortLowStock(rows);
  const out = sorted.filter((r) => r.currentQuantity <= 0).length;
  const date = asOf.toISOString().slice(0, 10);
  const subject = `Low stock: ${sorted.length} item${sorted.length === 1 ? '' : 's'} at or below reorder level (${companyName}, ${date})`;
  const qty = (n: number, uom?: string) => `${Number(n.toFixed(3))}${uom ? ` ${uom}` : ''}`;
  const lines = sorted.map((r) => ({
    code: r.itemCode ?? '',
    name: r.itemName ?? '',
    stock: qty(r.currentQuantity, r.uom),
    level: qty(r.reorderLevel, r.uom),
    order: r.reorderQuantity ? qty(r.reorderQuantity, r.uom) : '',
  }));
  const html = `<p>${esc(companyName)}: ${sorted.length} item(s) are at or below their reorder level as of ${date}${out ? `, ${out} out of stock` : ''}.</p>
<table border="1" cellpadding="4" cellspacing="0" style="border-collapse:collapse;font-family:sans-serif;font-size:13px">
<thead><tr><th>Item code</th><th>Item</th><th>In stock</th><th>Reorder level</th><th>Reorder qty</th></tr></thead>
<tbody>${lines
    .map(
      (l) =>
        `<tr><td>${esc(l.code)}</td><td>${esc(l.name)}</td><td>${esc(l.stock)}</td><td>${esc(l.level)}</td><td>${esc(l.order)}</td></tr>`,
    )
    .join('')}</tbody></table>`;
  const text = [
    `${companyName}: ${sorted.length} item(s) at or below reorder level as of ${date}.`,
    ...lines.map(
      (l) =>
        `${l.code} ${l.name}: ${l.stock} (reorder at ${l.level}${l.order ? `, order ${l.order}` : ''})`,
    ),
  ].join('\n');
  return { subject, html, text };
}
