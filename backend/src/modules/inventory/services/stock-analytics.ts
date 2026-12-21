/**
 * Stock analytics computed from stock balance rows (one row per item,
 * warehouse and location). Pure functions so the rules are tested directly.
 */
export interface BalanceRow {
  itemId: string;
  itemCode: string;
  itemName: string;
  itemCategory?: string | null;
  uom?: string | null;
  availableQuantity: unknown;
  totalQuantity?: unknown;
  stockValue: unknown;
  reorderLevel?: unknown;
  reorderQuantity?: unknown;
  firstReceiptDate?: Date | string | null;
  lastReceiptDate?: Date | string | null;
  lastIssueDate?: Date | string | null;
  createdAt?: Date | string | null;
}

const n = (v: unknown) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
const round2 = (x: number) => Math.round(x * 100) / 100;

/** ABC classes by stock value: A = items making up the first 80% of value, B the next 15%, C the rest. */
export function abcAnalysis(rows: BalanceRow[], cutA = 80, cutB = 95) {
  const byItem = new Map<
    string,
    { itemId: string; itemCode: string; itemName: string; value: number; quantity: number }
  >();
  for (const r of rows) {
    const it = byItem.get(r.itemId) ?? {
      itemId: r.itemId,
      itemCode: r.itemCode,
      itemName: r.itemName,
      value: 0,
      quantity: 0,
    };
    it.value += n(r.stockValue);
    it.quantity += n(r.totalQuantity ?? r.availableQuantity);
    byItem.set(r.itemId, it);
  }
  const items = [...byItem.values()].filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  const total = items.reduce((s, i) => s + i.value, 0);
  let running = 0;
  const classified = items.map((i, idx) => {
    running += i.value;
    const cumulative = total > 0 ? (running / total) * 100 : 0;
    // The most valuable item is always A, even when it alone passes the A cut.
    const cls = idx === 0 || cumulative <= cutA ? 'A' : cumulative <= cutB ? 'B' : 'C';
    return { ...i, value: round2(i.value), cumulativePercentage: round2(cumulative), class: cls };
  });
  const summary = (cls: string) => {
    const list = classified.filter((i) => i.class === cls);
    const value = list.reduce((s, i) => s + i.value, 0);
    return {
      count: list.length,
      value: round2(value),
      percentage: total > 0 ? round2((value / total) * 100) : 0,
    };
  };
  return {
    totalValue: round2(total),
    aClass: summary('A'),
    bClass: summary('B'),
    cClass: summary('C'),
    items: classified,
  };
}

const BUCKETS: [string, number][] = [
  ['0-30 days', 30],
  ['31-60 days', 60],
  ['61-90 days', 90],
  ['90-180 days', 180],
  ['180+ days', Infinity],
];

/** Stock on hand by days since it last moved (issue, else receipt, else creation). */
export function agingBuckets(rows: BalanceRow[], today = new Date()) {
  const out = BUCKETS.map(([range]) => ({ range, count: 0, value: 0, quantity: 0 }));
  for (const r of rows) {
    const qty = n(r.totalQuantity ?? r.availableQuantity);
    if (qty <= 0) continue;
    const last = r.lastIssueDate ?? r.lastReceiptDate ?? r.firstReceiptDate ?? r.createdAt;
    const days = last
      ? Math.max(0, Math.floor((today.getTime() - new Date(last).getTime()) / 86_400_000))
      : 0;
    const idx = BUCKETS.findIndex(([, max]) => days <= max);
    out[idx].count++;
    out[idx].quantity += qty;
    out[idx].value = round2(out[idx].value + n(r.stockValue));
  }
  return out;
}

export function valuationByCategory(rows: BalanceRow[]) {
  const map = new Map<
    string,
    { category: string; itemCount: number; quantity: number; value: number }
  >();
  const seen = new Set<string>();
  for (const r of rows) {
    const category = r.itemCategory?.trim() || 'Uncategorised';
    const row = map.get(category) ?? { category, itemCount: 0, quantity: 0, value: 0 };
    if (!seen.has(`${category}|${r.itemId}`)) {
      seen.add(`${category}|${r.itemId}`);
      row.itemCount++;
    }
    row.quantity += n(r.totalQuantity ?? r.availableQuantity);
    row.value = round2(row.value + n(r.stockValue));
    map.set(category, row);
  }
  return [...map.values()].sort((a, b) => b.value - a.value);
}

/** Balances at or under their reorder level (only where a level is set). */
export function belowReorder(rows: BalanceRow[]) {
  return rows
    .filter((r) => n(r.reorderLevel) > 0 && n(r.availableQuantity) <= n(r.reorderLevel))
    .map((r) => ({
      itemId: r.itemId,
      itemCode: r.itemCode,
      itemName: r.itemName,
      currentQuantity: n(r.availableQuantity),
      available: n(r.availableQuantity),
      reorderLevel: n(r.reorderLevel),
      reorderQuantity: n(r.reorderQuantity),
      uom: r.uom ?? undefined,
    }));
}
