/**
 * Material requirements calculation used by an MRP run (GAP-23).
 *
 * Demand is the open work orders inside the planning horizon, exploded
 * through their BOM lines; supply is free stock on hand plus planned orders
 * already firmed or released (scheduled receipts). Pure functions so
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
  switch (String(bomSupplyType ?? '').trim().toLowerCase().replace(/[\s_-]+/g, ' ')) {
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
  requiredDate: Date;
  grossRequirement: number;
  onHand: number;
  /** Firmed or released planned orders already covering this item. */
  scheduledReceipts: number;
  safetyStock: number;
  netRequirement: number;
  supplyType: MrpSupplyType;
  unitCost: number;
  pegging: Array<{ parentItemId: string; parentItemCode: string; quantity: number; workOrderId: string }>;
}

const round4 = (n: number) => Math.round(n * 10000) / 10000;

export function computeMaterialRequirements(
  orders: MrpDemandOrder[],
  freeStock: Map<string, number>,
  options: { safetyStock?: Map<string, number>; scheduledReceipts?: Map<string, number> } = {},
): MrpComponentRequirement[] {
  const byItem = new Map<string, MrpComponentRequirement>();
  for (const order of orders) {
    const remaining = Number(order.remainingQuantity) || 0;
    if (remaining <= 0) continue;
    const factor = remaining / (Number(order.bomQuantity) > 0 ? Number(order.bomQuantity) : 1);
    for (const line of order.lines) {
      const qty = round4((Number(line.quantity) || 0) * factor);
      if (qty <= 0) continue;
      let req = byItem.get(line.itemId);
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
          safetyStock: 0,
          netRequirement: 0,
          supplyType: mrpSupplyType(line.supplyType),
          unitCost: Number(line.unitCost) || 0,
          pegging: [],
        };
        byItem.set(line.itemId, req);
      }
      req.grossRequirement = round4(req.grossRequirement + qty);
      if (order.requiredDate < req.requiredDate) req.requiredDate = order.requiredDate;
      req.pegging.push({
        parentItemId: order.itemId,
        parentItemCode: order.itemCode,
        quantity: qty,
        workOrderId: order.workOrderNumber,
      });
    }
  }
  for (const req of byItem.values()) {
    req.onHand = Math.max(0, Number(freeStock.get(req.itemId) ?? 0));
    req.safetyStock = Math.max(0, Number(options.safetyStock?.get(req.itemId) ?? 0));
    req.scheduledReceipts = Math.max(0, Number(options.scheduledReceipts?.get(req.itemId) ?? 0));
    req.netRequirement = round4(
      Math.max(0, req.grossRequirement + req.safetyStock - req.onHand - req.scheduledReceipts),
    );
  }
  return Array.from(byItem.values()).sort((a, b) => a.itemCode.localeCompare(b.itemCode));
}

/** Shortage severity from days left before the material is needed. */
export function shortageSeverity(requiredDate: Date, now: Date = new Date()): 'critical' | 'high' | 'medium' | 'low' {
  const days = Math.ceil((requiredDate.getTime() - now.getTime()) / 86400000);
  if (days <= 3) return 'critical';
  if (days <= 7) return 'high';
  if (days <= 21) return 'medium';
  return 'low';
}
