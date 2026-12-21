/**
 * Material requirements calculation used by an MRP run (GAP-23).
 *
 * Demand is the open work orders inside the planning horizon, exploded
 * through their BOM lines; supply is free stock on hand plus planned orders
 * already firmed or released (scheduled receipts), time-phased against the
 * dates the demand needs them. Pure functions so
 * the arithmetic can be tested without a database.
 */

export interface MrpDemandOrder {
  workOrderId: string;
  workOrderNumber: string;
  itemId: string;
  itemCode: string;
  /** Quantity still to be produced. */
  remainingQuantity: number;
  /** Date the materials are needed (planned start of the work order). */
  requiredDate: Date;
  /** Quantity of finished item one BOM produces (BOM base quantity). */
  bomQuantity: number;
  lines: Array<{
    itemId: string;
    itemCode: string;
    itemName: string;
    uom: string;
    /** Quantity per BOM base quantity, scrap included. */
    quantity: number;
    unitCost?: number;
    /** BOM line sourcing (`Purchase`, `Manufacture`, `Transfer`, `Customer Provided`); default Purchase. */
    supplyType?: string;
  }>;
}

/** How a component is replenished, from its BOM line's supply type. */
export type MrpSupplyType = 'purchase' | 'production' | 'transfer' | 'customer_provided';

export function mrpSupplyType(bomSupplyType?: string | null): MrpSupplyType {
  switch (
    String(bomSupplyType ?? '')
      .trim()
      .toLowerCase()
      .replace(/[\s_-]+/g, ' ')
  ) {
    case 'manufacture':
    case 'production':
      return 'production';
    case 'transfer':
      return 'transfer';
    case 'customer provided':
      return 'customer_provided';
    default:
      return 'purchase';
  }
}

export interface MrpComponentRequirement {
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  /** Earliest date this item is needed under this supply type. */
  requiredDate: Date;
  grossRequirement: number;
  /** Free stock allocated to this requirement (leftover stock goes to the item's primary requirement). */
  onHand: number;
  /** Firmed or released planned orders arriving in time to cover this requirement. */
  scheduledReceipts: number;
  /** Firmed or released supply due after the demand it would cover: to be rescheduled in (expedited). */
  lateReceipts: number;
  safetyStock: number;
  /** Uncovered demand plus safety-stock top-up. */
  netRequirement: number;
  /** Demand not covered by stock or receipts due by its date. */
  shortageQuantity: number;
  /** Date of the first uncovered demand, null when nothing is short. */
  shortageDate: Date | null;
  /** New supply to suggest: net requirement less late supply that can be rescheduled in. */
  plannedOrderQuantity: number;
  supplyType: MrpSupplyType;
  unitCost: number;
  pegging: Array<{
    parentItemId: string;
    parentItemCode: string;
    quantity: number;
    workOrderId: string;
  }>;
}

/** A firmed or released planned order: supply arriving on its due date. */
export interface MrpScheduledReceipt {
  quantity: number;
  /** Null or absent: available now. */
  dueDate?: Date | null;
  /** Planned order type (`purchase`, `production`, `transfer`); absent: covers any supply type. */
  orderType?: string | null;
}

const round4 = (n: number) => Math.round(n * 10000) / 10000;

interface Pool {
  receipts: Array<{ qty: number; due: number }>;
}

/** Takes up to `want` from the receipts due by `by` (all of them when `by` is undefined). */
function drawPool(pool: Pool, want: number, by?: number): number {
  let got = 0;
  for (const r of pool.receipts) {
    if (want - got <= 0) break;
    if (r.qty <= 0 || (by !== undefined && r.due > by)) continue;
    const take = Math.min(r.qty, want - got);
    r.qty = round4(r.qty - take);
    got = round4(got + take);
  }
  return got;
}

const poolLeft = (pool: Pool) => round4(pool.receipts.reduce((s, r) => s + r.qty, 0));

/**
 * Explodes demand and nets it per item and supply type, time-phased: each
 * demand (in date order) draws on receipts of its own supply type due on or
 * before its date, then on untyped receipts due by then, and on free stock
 * last (stock can serve any later demand, a typed receipt only its own
 * type). Receipts due later do not cover it: the demand stays short, and
 * the late supply is reported as `lateReceipts` (reschedule in) and
 * offsets the planned order so it is not bought twice. Lines for the same item with different supply types stay separate requirements, so a
 * customer-provided line neither suppresses nor redirects a purchased one.
 */
export function computeMaterialRequirements(
  orders: MrpDemandOrder[],
  freeStock: Map<string, number>,
  options: {
    safetyStock?: Map<string, number>;
    scheduledReceipts?: Map<string, number | MrpScheduledReceipt[]>;
  } = {},
): MrpComponentRequirement[] {
  const groups = new Map<string, MrpComponentRequirement>();
  const events = new Map<string, Array<{ key: string; date: number; qty: number; seq: number }>>();
  let seq = 0;
  for (const order of orders) {
    const remaining = Number(order.remainingQuantity) || 0;
    if (remaining <= 0) continue;
    const factor = remaining / (Number(order.bomQuantity) > 0 ? Number(order.bomQuantity) : 1);
    for (const line of order.lines) {
      const qty = round4((Number(line.quantity) || 0) * factor);
      if (qty <= 0) continue;
      const supplyType = mrpSupplyType(line.supplyType);
      const key = `${line.itemId}\u0000${supplyType}`;
      let req = groups.get(key);
      if (!req) {
        req = {
          itemId: line.itemId,
          itemCode: line.itemCode,
          itemName: line.itemName,
          uom: line.uom,
          requiredDate: order.requiredDate,
          grossRequirement: 0,
          onHand: 0,
          scheduledReceipts: 0,
          lateReceipts: 0,
          safetyStock: 0,
          netRequirement: 0,
          shortageQuantity: 0,
          shortageDate: null,
          plannedOrderQuantity: 0,
          supplyType,
          unitCost: Number(line.unitCost) || 0,
          pegging: [],
        };
        groups.set(key, req);
      }
      req.grossRequirement = round4(req.grossRequirement + qty);
      if (order.requiredDate < req.requiredDate) req.requiredDate = order.requiredDate;
      req.pegging.push({
        parentItemId: order.itemId,
        parentItemCode: order.itemCode,
        quantity: qty,
        workOrderId: order.workOrderNumber,
      });
      const list = events.get(line.itemId) ?? [];
      list.push({ key, date: new Date(order.requiredDate).getTime(), qty, seq: seq++ });
      events.set(line.itemId, list);
    }
  }

  for (const [itemId, itemEvents] of events) {
    itemEvents.sort((a, b) => a.date - b.date || a.seq - b.seq);
    const itemGroups = Array.from(new Set(itemEvents.map((e) => e.key))).map((k) => groups.get(k)!);

    // Receipt pools: one per supply type, plus a shared pool for receipts of no stated type.
    const pools = new Map<string, Pool>();
    const shared: Pool = { receipts: [] };
    const raw = options.scheduledReceipts?.get(itemId);
    const list: MrpScheduledReceipt[] =
      raw === undefined ? [] : typeof raw === 'number' ? [{ quantity: raw }] : raw;
    for (const r of list) {
      const qty = Math.max(0, Number(r.quantity) || 0);
      if (qty <= 0) continue;
      const due = r.dueDate ? new Date(r.dueDate).getTime() : Number.NEGATIVE_INFINITY;
      const pool = r.orderType
        ? (pools.get(mrpSupplyType(r.orderType)) ?? { receipts: [] })
        : shared;
      if (r.orderType) pools.set(mrpSupplyType(r.orderType), pool);
      pool.receipts.push({ qty, due });
    }
    for (const pool of [shared, ...pools.values()]) pool.receipts.sort((a, b) => a.due - b.due);
    const own = (req: MrpComponentRequirement) => pools.get(req.supplyType) ?? { receipts: [] };

    let stockLeft = Math.max(0, Number(freeStock.get(itemId) ?? 0));
    for (const e of itemEvents) {
      const req = groups.get(e.key)!;
      // Draw the least flexible supply first: receipts of this supply type due
      // in time, then untyped receipts due in time, and free stock last, since
      // stock can still cover any later demand of any supply type.
      const got = drawPool(own(req), e.qty, e.date);
      const gotShared = drawPool(shared, round4(e.qty - got), e.date);
      req.scheduledReceipts = round4(req.scheduledReceipts + got + gotShared);
      let open = round4(e.qty - got - gotShared);
      const fromStock = Math.min(stockLeft, open);
      stockLeft = round4(stockLeft - fromStock);
      req.onHand = round4(req.onHand + fromStock);
      open = round4(open - fromStock);
      if (open > 0) {
        req.shortageQuantity = round4(req.shortageQuantity + open);
        if (!req.shortageDate) req.shortageDate = new Date(e.date);
      }
    }

    // Safety stock is kept on the item's primary requirement: the first one
    // that is replenished by the plant (not customer-provided).
    const primary = itemGroups.find((g) => g.supplyType !== 'customer_provided') ?? itemGroups[0];
    primary.safetyStock = Math.max(0, Number(options.safetyStock?.get(itemId) ?? 0));
    primary.onHand = round4(primary.onHand + stockLeft);
    let ssOpen = round4(Math.max(0, primary.safetyStock - stockLeft));
    if (ssOpen > 0) {
      const got = drawPool(own(primary), ssOpen);
      const gotShared = drawPool(shared, round4(ssOpen - got));
      primary.scheduledReceipts = round4(primary.scheduledReceipts + got + gotShared);
      ssOpen = round4(ssOpen - got - gotShared);
    }

    // Supply left over arrived too late for the demand it could cover:
    // it is a reschedule-in, not new supply to order.
    for (const req of itemGroups) {
      if (req.shortageQuantity > 0) {
        const got = drawPool(own(req), req.shortageQuantity);
        const gotShared = drawPool(shared, round4(req.shortageQuantity - got));
        req.lateReceipts = round4(got + gotShared);
      }
      req.netRequirement = round4(req.shortageQuantity + (req === primary ? ssOpen : 0));
      req.plannedOrderQuantity = round4(Math.max(0, req.netRequirement - req.lateReceipts));
    }
    // Any receipts still unallocated are future supply beyond demand.
    for (const req of itemGroups) {
      const left = poolLeft(own(req));
      req.scheduledReceipts = round4(req.scheduledReceipts + left);
      drawPool(own(req), left);
    }
    primary.scheduledReceipts = round4(primary.scheduledReceipts + poolLeft(shared));
  }
  return Array.from(groups.values()).sort(
    (a, b) => a.itemCode.localeCompare(b.itemCode) || a.supplyType.localeCompare(b.supplyType),
  );
}

/** Shortage severity from days left before the material is needed. */
export function shortageSeverity(
  requiredDate: Date,
  now: Date = new Date(),
): 'critical' | 'high' | 'medium' | 'low' {
  const days = Math.ceil((requiredDate.getTime() - now.getTime()) / 86400000);
  if (days <= 3) return 'critical';
  if (days <= 7) return 'high';
  if (days <= 21) return 'medium';
  return 'low';
}
