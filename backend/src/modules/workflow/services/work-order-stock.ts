/**
 * Rules for the stock a work order moves: which component lines still need
 * issuing, how much finished goods it yields and what they cost.
 */

export interface WorkOrderLine {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  itemType: string;
  requiredQuantity: number | string;
  issuedQuantity: number | string;
  uom: string;
  warehouseId?: string | null;
  backflush?: boolean;
}

export interface IssueLine {
  workOrderItemId: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  uom: string;
  warehouseId: string;
}

const n = (v: unknown) => Number(v) || 0;
const round4 = (v: number) => Math.round(v * 10000) / 10000;
/** Lines that are outputs or returns, not components to issue. */
const NOT_ISSUED = new Set(['By-Product', 'Returned', 'Scrap']);

/**
 * What still has to be issued, per line, from the line's own warehouse or
 * the work order's source warehouse. Lines with no warehouse at all are
 * returned separately so the caller can say which ones.
 */
export function pendingIssues(
  lines: WorkOrderLine[],
  sourceWarehouseId?: string | null,
): { issue: IssueLine[]; noWarehouse: string[] } {
  const issue: IssueLine[] = [];
  const noWarehouse: string[] = [];
  for (const l of lines) {
    if (NOT_ISSUED.has(l.itemType)) continue;
    const qty = round4(n(l.requiredQuantity) - n(l.issuedQuantity));
    if (qty <= 0) continue;
    const warehouseId = l.warehouseId || sourceWarehouseId;
    if (!warehouseId) {
      noWarehouse.push(l.itemCode);
      continue;
    }
    issue.push({
      workOrderItemId: l.id,
      itemId: l.itemId,
      itemCode: l.itemCode,
      itemName: l.itemName,
      quantity: qty,
      uom: l.uom,
      warehouseId,
    });
  }
  return { issue, noWarehouse };
}

/** Good output of a completed work order: accepted if inspected, else produced less rejected, else planned. */
export function goodQuantity(wo: {
  acceptedQuantity?: number | string | null;
  producedQuantity?: number | string | null;
  rejectedQuantity?: number | string | null;
  plannedQuantity?: number | string | null;
}): number {
  if (n(wo.acceptedQuantity) > 0) return round4(n(wo.acceptedQuantity));
  if (n(wo.producedQuantity) > 0)
    return round4(Math.max(n(wo.producedQuantity) - n(wo.rejectedQuantity), 0));
  return round4(n(wo.plannedQuantity));
}

/**
 * Unit cost of the finished goods: the value of the materials issued to the
 * order spread over the good quantity, so work in progress clears to
 * inventory. With nothing issued, the item's standard cost.
 */
export function finishedGoodsRate(
  issuedValue: number,
  quantity: number,
  standardCost: number,
): { rate: number; basis: 'materials' | 'standard' | 'none' } {
  if (quantity > 0 && issuedValue > 0)
    return { rate: Math.round((issuedValue / quantity) * 10000) / 10000, basis: 'materials' };
  if (standardCost > 0) return { rate: standardCost, basis: 'standard' };
  return { rate: 0, basis: 'none' };
}

export interface BomLineInput {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  itemType: string;
  parentItemId?: string | null;
  level?: number | null;
  sequenceNumber?: number | null;
  quantity: number | string;
  netQuantity?: number | string | null;
  scrapPercentage?: number | string | null;
  uom: string;
  unitCost?: number | string | null;
  backflush?: boolean | null;
  operationId?: string | null;
  operationCode?: string | null;
}

/** BOM lines that are outputs of the build, not inputs to it. */
const BOM_OUTPUTS = new Set(['Scrap', 'Co-Product', 'By-Product']);

/**
 * A work order's component lines from its BOM: the BOM's top-level inputs
 * (a sub-assembly is issued as a whole; it has its own work order) scaled
 * from the BOM's base quantity to the order's planned quantity, scrap
 * allowance included.
 */
export function linesFromBom(
  bomQuantity: number | string,
  bomLines: BomLineInput[],
  plannedQuantity: number | string,
) {
  const factor = n(plannedQuantity) / (n(bomQuantity) || 1);
  return bomLines
    .filter((b) => !b.parentItemId && n(b.level) <= 1 && !BOM_OUTPUTS.has(b.itemType))
    .map((b, i) => {
      const perBase = n(b.netQuantity) || n(b.quantity) * (1 + n(b.scrapPercentage) / 100);
      const requiredQuantity = round4(perBase * factor);
      return {
        bomItemId: b.id,
        itemId: b.itemId,
        itemCode: b.itemCode,
        itemName: b.itemName,
        sequenceNumber: n(b.sequenceNumber) || i + 1,
        requiredQuantity,
        pendingQuantity: requiredQuantity,
        uom: b.uom,
        unitCost: n(b.unitCost),
        totalCost: Math.round(n(b.unitCost) * requiredQuantity * 100) / 100,
        scrapPercentage: n(b.scrapPercentage),
        backflush: Boolean(b.backflush),
        operationId: b.operationId ?? undefined,
        operationCode: b.operationCode ?? undefined,
      };
    })
    .filter((l) => l.requiredQuantity > 0);
}
