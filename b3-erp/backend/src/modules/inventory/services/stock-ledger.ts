/**
 * Stock ledger built from posted stock entries, moving stock the same way
 * StockEntryService.postIn does: each line leaves the warehouse of its
 * fromLocationId and enters the warehouse of its toLocationId
 * ("warehouseId:location"), by the line quantity at the line rate.
 */

const DAY = 86_400_000;
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const r2 = (x: number) => Math.round(x * 100) / 100;

export interface LedgerLineInput {
  itemId: string;
  itemCode?: string | null;
  itemName?: string | null;
  quantity: unknown;
  rate?: unknown;
  fromLocationId?: string | null;
  fromLocationName?: string | null;
  toLocationId?: string | null;
  toLocationName?: string | null;
  remarks?: string | null;
}

export interface LedgerEntryInput {
  id: string;
  entryNumber: string;
  entryType: string;
  postingDate?: Date | string | null;
  postingTime?: Date | string | null;
  referenceType?: string | null;
  referenceNumber?: string | null;
  fromWarehouseName?: string | null;
  toWarehouseName?: string | null;
  supplierName?: string | null;
  customerName?: string | null;
  postedBy?: string | null;
  remarks?: string | null;
  lines: LedgerLineInput[];
}

export interface LedgerMove {
  at: string;
  entryId: string;
  entryNumber: string;
  entryType: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  warehouseId: string;
  warehouseName: string | null;
  location: string | null;
  direction: 'in' | 'out';
  quantity: number;
  rate: number;
  value: number;
  reference: string | null;
  party: string | null;
  postedBy: string | null;
  remarks: string | null;
  /** True when the entry moves stock between locations (both sides present). */
  transfer: boolean;
}

const warehouseOf = (loc: string) => loc.split(':')[0];

/**
 * When the stock moved: the entry's posting date (it can be back-dated) at the
 * time of day of its posting time; the posting time alone when there is no date.
 */
export function movedAt(e: Pick<LedgerEntryInput, 'postingDate' | 'postingTime'>): Date | null {
  const time = e.postingTime ? new Date(e.postingTime as any) : null;
  if (e.postingDate) {
    const d = new Date(e.postingDate as any);
    if (Number.isNaN(d.getTime())) return null;
    const date =
      typeof e.postingDate === 'string' ? e.postingDate.slice(0, 10) : d.toISOString().slice(0, 10);
    const clock =
      time && !Number.isNaN(time.getTime()) ? time.toISOString().slice(10) : 'T00:00:00.000Z';
    return new Date(`${date}${clock}`);
  }
  return time && !Number.isNaN(time.getTime()) ? time : null;
}

/** Every stock movement in the entries, oldest first, optionally for one item / warehouse. */
export function ledgerMoves(
  entries: LedgerEntryInput[],
  filter: { itemId?: string; warehouseId?: string } = {},
): LedgerMove[] {
  const out: LedgerMove[] = [];
  for (const e of entries) {
    const at = movedAt(e);
    if (!at) continue;
    for (const l of e.lines) {
      if (filter.itemId && l.itemId !== filter.itemId) continue;
      const transfer = Boolean(l.fromLocationId && l.toLocationId);
      const sides: Array<['in' | 'out', string, string | null | undefined]> = [];
      if (l.fromLocationId) sides.push(['out', l.fromLocationId, l.fromLocationName]);
      if (l.toLocationId) sides.push(['in', l.toLocationId, l.toLocationName]);
      for (const [direction, loc, name] of sides) {
        const warehouseId = warehouseOf(loc);
        if (filter.warehouseId && warehouseId !== filter.warehouseId) continue;
        const quantity = num(l.quantity);
        const rate = num(l.rate);
        out.push({
          at: at.toISOString(),
          entryId: e.id,
          entryNumber: e.entryNumber,
          entryType: e.entryType,
          itemId: l.itemId,
          itemCode: l.itemCode ?? '',
          itemName: l.itemName ?? '',
          warehouseId,
          warehouseName: (direction === 'in' ? e.toWarehouseName : e.fromWarehouseName) ?? null,
          location: name ?? null,
          direction,
          quantity,
          rate,
          value: r2(quantity * rate),
          reference: e.referenceNumber ?? null,
          party:
            (direction === 'in' ? e.supplierName : e.customerName) ??
            e.supplierName ??
            e.customerName ??
            null,
          postedBy: e.postedBy ?? null,
          remarks: l.remarks ?? e.remarks ?? null,
          transfer,
        });
      }
    }
  }
  // Within one entry the issue side comes first, as in postIn.
  return out.sort(
    (a, b) =>
      a.at.localeCompare(b.at) ||
      a.entryNumber.localeCompare(b.entryNumber) ||
      (a.direction === 'out' ? -1 : 1),
  );
}

/** Ledger report: rows in the date range with the running balance per item (and warehouse when filtered). */
export function stockLedger(
  entries: LedgerEntryInput[],
  filters: { itemId?: string; warehouseId?: string; startDate?: string; endDate?: string },
) {
  const moves = ledgerMoves(entries, filters);
  const from = filters.startDate ? new Date(filters.startDate).getTime() : -Infinity;
  const to = filters.endDate ? new Date(filters.endDate).getTime() + DAY : Infinity;
  const balance = new Map<string, number>();
  const key = (m: LedgerMove) => (filters.warehouseId ? `${m.itemId}:${m.warehouseId}` : m.itemId);
  let opening = 0;
  let totalIn = 0;
  let totalOut = 0;
  const rows: Array<LedgerMove & { inQty: number; outQty: number; balanceAfter: number }> = [];
  for (const m of moves) {
    const t = new Date(m.at).getTime();
    const signed = m.direction === 'in' ? m.quantity : -m.quantity;
    const after = (balance.get(key(m)) ?? 0) + signed;
    balance.set(key(m), after);
    if (t < from) {
      opening += signed;
      continue;
    }
    if (t >= to) continue;
    if (m.direction === 'in') totalIn += m.quantity;
    else totalOut += m.quantity;
    rows.push({
      ...m,
      inQty: m.direction === 'in' ? m.quantity : 0,
      outQty: m.direction === 'out' ? m.quantity : 0,
      balanceAfter: after,
    });
  }
  return {
    filters,
    entries: rows,
    summary: {
      openingBalance: opening,
      totalIn,
      totalOut,
      closingBalance: opening + totalIn - totalOut,
    },
  };
}

/**
 * Movement figures for one item in one warehouse. Consumption = issues that
 * are not transfers between locations.
 */
export function itemStockAnalytics(
  moves: LedgerMove[],
  current: { quantity: number; reorderLevel?: number | null; valuationRate?: number | null },
  today: Date,
  monthLabels: string[],
) {
  const now = today.getTime();
  const consumed = (since: number) =>
    moves
      .filter((m) => m.direction === 'out' && !m.transfer && new Date(m.at).getTime() >= since)
      .reduce((s, m) => s + m.quantity, 0);

  // Month-end balances for the last 12 months: the current balance less the
  // net movement after each month end (so stock loaded without an entry counts).
  const monthEnds: number[] = [];
  for (let i = 11; i >= 0; i--) {
    const end = Math.min(now, new Date(today.getFullYear(), today.getMonth() - i + 1, 1).getTime());
    const later = moves
      .filter((m) => new Date(m.at).getTime() >= end)
      .reduce((s, m) => s + (m.direction === 'in' ? m.quantity : -m.quantity), 0);
    monthEnds.push(Math.max(0, current.quantity - later));
  }
  const avgStock = monthEnds.reduce((s, x) => s + x, 0) / monthEnds.length;
  const used365 = consumed(now - 365 * DAY);
  const used90 = consumed(now - 90 * DAY);
  const dailyUsage = used90 / 90;
  const daysOfCover = dailyUsage > 0 ? Math.floor(current.quantity / dailyUsage) : null;
  const reorder = num(current.reorderLevel);
  const daysToReorder =
    dailyUsage > 0 && reorder > 0
      ? Math.max(0, Math.floor((current.quantity - reorder) / dailyUsage))
      : null;

  const monthly = Array.from({ length: 6 }, (_, i) => {
    const s = new Date(today.getFullYear(), today.getMonth() - (5 - i), 1).getTime();
    const e = new Date(today.getFullYear(), today.getMonth() - (4 - i), 1).getTime();
    const inMonth = moves.filter((m) => {
      const t = new Date(m.at).getTime();
      return t >= s && t < e;
    });
    return {
      month: monthLabels[new Date(s).getMonth()],
      received: inMonth.filter((m) => m.direction === 'in').reduce((x, m) => x + m.quantity, 0),
      issued: inMonth.filter((m) => m.direction === 'out').reduce((x, m) => x + m.quantity, 0),
    };
  });

  const receipts90 = moves.filter(
    (m) =>
      m.direction === 'in' &&
      !m.transfer &&
      m.rate > 0 &&
      new Date(m.at).getTime() >= now - 90 * DAY,
  );
  const qty90 = receipts90.reduce((s, m) => s + m.quantity, 0);
  const rates = receipts90.map((m) => m.rate);

  return {
    consumedLast365: used365,
    consumedLast90: used90,
    averageDailyUsage: r2(dailyUsage),
    averageStock: r2(avgStock),
    turnover: avgStock > 0 ? r2(used365 / avgStock) : null,
    daysOfCover,
    daysToReorder,
    projectedStockOut:
      daysOfCover === null ? null : new Date(now + daysOfCover * DAY).toISOString().slice(0, 10),
    monthly,
    receiptRates: rates.length
      ? {
          receipts: rates.length,
          min: Math.min(...rates),
          max: Math.max(...rates),
          latest: receipts90[receipts90.length - 1].rate,
          average: qty90 ? r2(receipts90.reduce((s, m) => s + m.value, 0) / qty90) : null,
        }
      : null,
    stockValue: r2(current.quantity * num(current.valuationRate)),
    recentReceipts: moves
      .filter((m) => m.direction === 'in' && !m.transfer)
      .slice(-5)
      .reverse(),
  };
}

/** Per-warehouse receipts, issues and transfers in a date range, with opening and closing quantity. */
export function movementSummary(moves: LedgerMove[], range: { from: Date; to: Date }) {
  const from = range.from.getTime();
  const to = range.to.getTime();
  type Row = {
    warehouseId: string;
    warehouse: string;
    opening: number;
    receipts: number;
    issues: number;
    transfersIn: number;
    transfersOut: number;
    net: number;
    closing: number;
  };
  const rows = new Map<string, Row>();
  const receiptsByType = new Map<string, number>();
  const issuesByType = new Map<string, number>();
  const items = new Map<
    string,
    { itemId: string; itemCode: string; itemName: string; movements: number; quantity: number }
  >();
  for (const m of moves) {
    const t = new Date(m.at).getTime();
    if (t >= to) continue;
    const r = rows.get(m.warehouseId) ?? {
      warehouseId: m.warehouseId,
      warehouse: m.warehouseName || m.warehouseId,
      opening: 0,
      receipts: 0,
      issues: 0,
      transfersIn: 0,
      transfersOut: 0,
      net: 0,
      closing: 0,
    };
    if (!r.warehouse || r.warehouse === r.warehouseId) r.warehouse = m.warehouseName || r.warehouse;
    const signed = m.direction === 'in' ? m.quantity : -m.quantity;
    if (t < from) {
      r.opening += signed;
    } else {
      const it = items.get(m.itemId) ?? {
        itemId: m.itemId,
        itemCode: m.itemCode,
        itemName: m.itemName,
        movements: 0,
        quantity: 0,
      };
      it.movements++;
      it.quantity += m.quantity;
      items.set(m.itemId, it);
      if (m.transfer) {
        if (m.direction === 'in') r.transfersIn += m.quantity;
        else r.transfersOut += m.quantity;
      } else if (m.direction === 'in') {
        r.receipts += m.quantity;
        receiptsByType.set(m.entryType, (receiptsByType.get(m.entryType) ?? 0) + m.quantity);
      } else {
        r.issues += m.quantity;
        issuesByType.set(m.entryType, (issuesByType.get(m.entryType) ?? 0) + m.quantity);
      }
      r.net += signed;
    }
    r.closing = r.opening + r.net;
    rows.set(m.warehouseId, r);
  }
  const byType = (m: Map<string, number>) =>
    Array.from(m.entries())
      .map(([entryType, quantity]) => ({ entryType, quantity }))
      .sort((a, b) => b.quantity - a.quantity);
  const list = Array.from(rows.values()).sort((a, b) => a.warehouse.localeCompare(b.warehouse));
  return {
    warehouses: list,
    totals: list.reduce(
      (s, r) => ({
        opening: s.opening + r.opening,
        receipts: s.receipts + r.receipts,
        issues: s.issues + r.issues,
        transfers: s.transfers + r.transfersIn,
        net: s.net + r.net,
        closing: s.closing + r.closing,
      }),
      { opening: 0, receipts: 0, issues: 0, transfers: 0, net: 0, closing: 0 },
    ),
    receiptsByType: byType(receiptsByType),
    issuesByType: byType(issuesByType),
    topItems: Array.from(items.values())
      .sort((a, b) => b.movements - a.movements || b.quantity - a.quantity)
      .slice(0, 5),
  };
}

/** Quantity before and after one entry, per item and warehouse it touched (posted entries only). */
export function entryImpact(moves: LedgerMove[], entryId: string) {
  const balance = new Map<string, number>();
  const out: Array<{
    itemId: string;
    itemCode: string;
    itemName: string;
    warehouseId: string;
    warehouse: string;
    direction: 'in' | 'out';
    quantity: number;
    before: number;
    after: number;
  }> = [];
  for (const m of moves) {
    const key = `${m.itemId}:${m.warehouseId}`;
    const before = balance.get(key) ?? 0;
    const after = before + (m.direction === 'in' ? m.quantity : -m.quantity);
    balance.set(key, after);
    if (m.entryId === entryId) {
      out.push({
        itemId: m.itemId,
        itemCode: m.itemCode,
        itemName: m.itemName,
        warehouseId: m.warehouseId,
        warehouse: m.warehouseName || m.warehouseId,
        direction: m.direction,
        quantity: m.quantity,
        before,
        after,
      });
    }
  }
  return out;
}
