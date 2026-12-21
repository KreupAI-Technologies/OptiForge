/**
 * Turns the lines a planner picked on the PR-generation screen into
 * purchase-requisition items. Each line names a BOM detail of the project's
 * released BOM; quantities come from the planner (they may order more or less
 * than the shortfall), prices from the item master.
 */
export interface BomLineSource {
  id: string;
  itemId: string;
  quantity: number | string;
  uom?: string | null;
  item?: {
    itemCode?: string | null;
    itemName?: string | null;
    itemDescription?: string | null;
    baseUOM?: string | null;
    lastPurchasePrice?: number | string | null;
    standardCost?: number | string | null;
    averageCost?: number | string | null;
  } | null;
}

export interface RequestedLine {
  bomDetailId: string;
  quantity: number;
  preferredVendor?: string;
}

export interface RequisitionItem {
  lineNumber: number;
  itemId: string;
  itemCode: string;
  itemName: string;
  description: string;
  uom: string;
  quantity: number;
  estimatedUnitPrice: number;
  estimatedTotal: number;
  requiredDate: string;
  notes?: string;
}

const money = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Throws a plain Error with a user-facing message when a line is not usable. */
export function buildRequisitionItems(
  details: BomLineSource[],
  lines: RequestedLine[],
  requiredDate: string,
): RequisitionItem[] {
  if (!Array.isArray(lines) || lines.length === 0) {
    throw new Error('Pick at least one line to order');
  }
  const byId = new Map(details.map((d) => [d.id, d]));
  const seen = new Set<string>();
  return lines.map((line, i) => {
    const d = byId.get(line.bomDetailId);
    if (!d) throw new Error(`Line ${i + 1} is not on the project's released BOM`);
    if (seen.has(d.id)) throw new Error(`Line ${i + 1} is listed twice`);
    seen.add(d.id);
    const quantity = Number(line.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new Error(`Line ${i + 1}: quantity must be more than 0`);
    }
    const price =
      money(d.item?.lastPurchasePrice) || money(d.item?.standardCost) || money(d.item?.averageCost);
    const name = d.item?.itemName || d.item?.itemDescription || d.item?.itemCode || 'Item';
    const vendor = line.preferredVendor?.trim();
    return {
      lineNumber: i + 1,
      itemId: d.itemId,
      itemCode: d.item?.itemCode || d.itemId,
      itemName: name,
      description: name,
      uom: d.uom || d.item?.baseUOM || 'PCS',
      quantity,
      estimatedUnitPrice: price,
      estimatedTotal: Math.round(price * quantity * 100) / 100,
      requiredDate,
      ...(vendor && vendor !== 'Generic' ? { notes: `Preferred vendor: ${vendor}` } : {}),
    };
  });
}
