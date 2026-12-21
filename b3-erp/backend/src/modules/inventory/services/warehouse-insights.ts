import { itemStockAnalytics, LedgerMove } from './stock-ledger';

/**
 * One warehouse at a glance, from its own records: the location master
 * (stock_locations), what sits in each bin (warehouse_bin_stock, kept by
 * putaway/pick tasks), the stock balances and the posted stock ledger.
 * Nothing here is a benchmark or an estimate.
 */

export interface WarehouseLocationInput {
  id: string;
  locationCode: string;
  locationName?: string | null;
  zone?: string | null;
  aisle?: string | null;
  rack?: string | null;
  bin?: string | null;
  maxCapacity?: number | string | null;
  status?: string | null;
}

export interface BinStockInput {
  locationId: string;
  itemId: string;
  quantity: number | string;
}

export interface WarehouseBalanceInput {
  itemId: string;
  itemCategory?: string | null;
  totalQuantity: number | string | { toString(): string };
  stockValue: number | string | { toString(): string };
  belowReorderLevel?: boolean | null;
  itemCode?: string;
  itemName?: string;
}

const num = (v: unknown) => {
  const n = Number(typeof v === 'object' && v !== null ? v.toString() : v);
  return Number.isFinite(n) ? n : 0;
};
const r2 = (n: number) => Math.round(n * 100) / 100;
const pct = (part: number, whole: number) => (whole > 0 ? r2((part / whole) * 100) : 0);

/** Utilisation bands used for zone and location flags. */
export const UTILISATION_HIGH = 75;
export const UTILISATION_CRITICAL = 90;

export function warehouseInsights(input: {
  storageCapacity?: number | string | null;
  locations: WarehouseLocationInput[];
  binStock: BinStockInput[];
  balances: WarehouseBalanceInput[];
  moves: LedgerMove[];
  today: Date;
  monthLabels: string[];
}) {
  const { locations, binStock, balances, moves, today, monthLabels } = input;

  // --- layout and occupancy by zone -------------------------------------
  const inLocation = new Map<string, { qty: number; items: Set<string> }>();
  for (const b of binStock) {
    const q = num(b.quantity);
    if (q <= 0) continue;
    const slot = inLocation.get(b.locationId) ?? { qty: 0, items: new Set<string>() };
    slot.qty += q;
    slot.items.add(b.itemId);
    inLocation.set(b.locationId, slot);
  }

  type Zone = {
    zone: string;
    locations: number;
    aisles: Set<string>;
    capacity: number;
    utilized: number;
    items: Set<string>;
    occupied: number;
  };
  const zones = new Map<string, Zone>();
  const aisles = new Set<string>();
  const racks = new Set<string>();
  let bins = 0;
  let unsized = 0;
  for (const l of locations) {
    const key = l.zone?.trim() || 'Unzoned';
    const z = zones.get(key) ?? {
      zone: key,
      locations: 0,
      aisles: new Set(),
      capacity: 0,
      utilized: 0,
      items: new Set(),
      occupied: 0,
    };
    z.locations += 1;
    if (l.aisle) {
      z.aisles.add(l.aisle);
      aisles.add(`${key}|${l.aisle}`);
    }
    if (l.rack) racks.add(`${key}|${l.aisle ?? ''}|${l.rack}`);
    if (l.bin) bins += 1;
    const cap = num(l.maxCapacity);
    if (cap <= 0) unsized += 1;
    z.capacity += cap;
    const slot = inLocation.get(l.id);
    if (slot) {
      z.utilized += slot.qty;
      z.occupied += 1;
      slot.items.forEach((i) => z.items.add(i));
    }
    zones.set(key, z);
  }
  const zoneRows = [...zones.values()]
    .map((z) => ({
      zone: z.zone,
      locations: z.locations,
      occupiedLocations: z.occupied,
      aisles: z.aisles.size,
      capacity: r2(z.capacity),
      utilized: r2(z.utilized),
      itemsStored: z.items.size,
      utilizationPercentage: pct(z.utilized, z.capacity),
    }))
    .sort((a, b) => a.zone.localeCompare(b.zone));

  // --- stock by category -------------------------------------------------
  const cats = new Map<string, { items: Set<string>; qty: number; value: number }>();
  let totalQty = 0;
  let totalValue = 0;
  for (const b of balances) {
    const qty = num(b.totalQuantity);
    const value = num(b.stockValue);
    if (qty === 0 && value === 0) continue;
    const key = b.itemCategory?.trim() || 'Uncategorised';
    const c = cats.get(key) ?? { items: new Set<string>(), qty: 0, value: 0 };
    c.items.add(b.itemId);
    c.qty += qty;
    c.value += value;
    cats.set(key, c);
    totalQty += qty;
    totalValue += value;
  }
  const stockByCategory = [...cats.entries()]
    .map(([category, c]) => ({
      category,
      itemCount: c.items.size,
      totalQuantity: r2(c.qty),
      totalValue: r2(c.value),
      percentage: pct(c.value, totalValue),
    }))
    .sort((a, b) => b.totalValue - a.totalValue || b.totalQuantity - a.totalQuantity);

  // --- movement ----------------------------------------------------------
  const flow = itemStockAnalytics(moves, { quantity: totalQty }, today, monthLabels);
  const since30 = today.getTime() - 30 * 86_400_000;
  const last30 = moves.filter((m) => new Date(m.at).getTime() >= since30);

  // Activity: one row per entry, newest first.
  const byEntry = new Map<
    string,
    {
      at: string;
      entryId: string;
      entryNumber: string;
      entryType: string;
      inQty: number;
      outQty: number;
      lines: number;
      postedBy: string | null;
      transfer: boolean;
    }
  >();
  for (const m of moves) {
    const e = byEntry.get(m.entryId) ?? {
      at: m.at,
      entryId: m.entryId,
      entryNumber: m.entryNumber,
      entryType: m.entryType,
      inQty: 0,
      outQty: 0,
      lines: 0,
      postedBy: m.postedBy,
      transfer: m.transfer,
    };
    if (m.direction === 'in') e.inQty += m.quantity;
    else e.outQty += m.quantity;
    e.lines += 1;
    byEntry.set(m.entryId, e);
  }
  const activity = [...byEntry.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20);

  // --- what needs attention ---------------------------------------------
  const attention: { severity: 'critical' | 'warning' | 'info'; title: string; detail: string }[] =
    [];
  for (const z of zoneRows) {
    if (z.capacity <= 0) continue;
    if (z.utilizationPercentage >= UTILISATION_CRITICAL) {
      attention.push({
        severity: 'critical',
        title: `Zone ${z.zone} is ${z.utilizationPercentage}% full`,
        detail: `${z.utilized} of ${z.capacity} units of location capacity in use.`,
      });
    } else if (z.utilizationPercentage >= UTILISATION_HIGH) {
      attention.push({
        severity: 'warning',
        title: `Zone ${z.zone} is ${z.utilizationPercentage}% full`,
        detail: `${z.utilized} of ${z.capacity} units of location capacity in use.`,
      });
    }
  }
  const lowItems = balances.filter((b) => b.belowReorderLevel && num(b.totalQuantity) >= 0);
  if (lowItems.length) {
    attention.push({
      severity: 'warning',
      title: `${lowItems.length} item${lowItems.length === 1 ? '' : 's'} below reorder level`,
      detail: lowItems
        .slice(0, 5)
        .map((b) => b.itemCode || b.itemName || b.itemId)
        .join(', '),
    });
  }
  if (locations.length && unsized) {
    attention.push({
      severity: 'info',
      title: `${unsized} location${unsized === 1 ? ' has' : 's have'} no capacity set`,
      detail: 'Utilisation leaves them out until a maximum capacity is recorded.',
    });
  }
  const inBins = [...inLocation.values()].reduce((s, l) => s + l.qty, 0);
  if (locations.length && totalQty - inBins > 0) {
    attention.push({
      severity: 'info',
      title: `${r2(totalQty - inBins)} units on hand are not in a bin`,
      detail:
        'Stock waiting for putaway, or received without a bin, is left out of zone utilisation.',
    });
  }
  if (!locations.length) {
    attention.push({
      severity: 'info',
      title: 'No storage locations defined',
      detail: 'Add zones and bins to track where stock sits.',
    });
  }

  const locationCapacity = zoneRows.reduce((s, z) => s + z.capacity, 0);
  const binQuantity = zoneRows.reduce((s, z) => s + z.utilized, 0);
  const storageCapacity = num(input.storageCapacity);

  return {
    layout: {
      zones: zoneRows.length,
      aisles: aisles.size,
      racks: racks.size,
      bins,
      locations: locations.length,
      occupiedLocations: zoneRows.reduce((s, z) => s + z.occupiedLocations, 0),
    },
    capacity: {
      storageCapacity,
      locationCapacity: r2(locationCapacity),
      quantityInBins: r2(binQuantity),
      quantityOnHand: r2(totalQty),
      // Prefer bin-level occupancy; fall back to on-hand stock against the warehouse capacity.
      utilizationPercentage:
        locationCapacity > 0 ? pct(binQuantity, locationCapacity) : pct(totalQty, storageCapacity),
    },
    zones: zoneRows,
    stock: {
      items: new Set(balances.filter((b) => num(b.totalQuantity) !== 0).map((b) => b.itemId)).size,
      quantity: r2(totalQty),
      value: r2(totalValue),
      byCategory: stockByCategory,
    },
    movement: {
      receiptsLast30: r2(
        last30.filter((m) => m.direction === 'in').reduce((s, m) => s + m.quantity, 0),
      ),
      issuesLast30: r2(
        last30.filter((m) => m.direction === 'out').reduce((s, m) => s + m.quantity, 0),
      ),
      entriesLast30: new Set(last30.map((m) => m.entryId)).size,
      consumedLast365: flow.consumedLast365,
      averageStock: flow.averageStock,
      turnover: flow.turnover,
      daysOfCover: flow.daysOfCover,
      monthly: flow.monthly,
    },
    activity,
    attention,
  };
}
