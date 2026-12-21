/**
 * Project BOM lines against stock, the same way reserveBOMItems decides.
 * Free stock per item = available stock minus every pending reservation.
 * A line this project already reserved is "Reserved"; otherwise lines take
 * free stock in BOM order: enough for the whole line = "Available" (it can
 * be reserved), else "Shortfall" with the quantity a requisition must buy.
 */
export type StockLineStatus = 'Reserved' | 'Available' | 'Shortfall';

export interface StockCheckInput {
  id: string;
  itemId: string;
  quantity: number;
}

export interface StockCheckResult {
  bomDetailId: string;
  itemId: string;
  requiredQty: number;
  reservedQty: number;
  freeQty: number;
  shortfallQty: number;
  status: StockLineStatus;
}

export function stockCheck(
  projectId: string,
  lines: StockCheckInput[],
  available: Map<string, number>,
  held: { projectId: string; bomDetailId: string | null; itemId: string; quantity: number }[],
): StockCheckResult[] {
  const free = new Map(available);
  for (const h of held) free.set(h.itemId, (free.get(h.itemId) ?? 0) - h.quantity);
  const mine = new Map<string, number>();
  for (const h of held) {
    if (h.projectId === projectId && h.bomDetailId)
      mine.set(h.bomDetailId, (mine.get(h.bomDetailId) ?? 0) + h.quantity);
  }
  return lines.map((line) => {
    const required = Math.max(0, line.quantity);
    const left = Math.max(0, free.get(line.itemId) ?? 0);
    const reserved = mine.get(line.id) ?? 0;
    if (reserved > 0) {
      return {
        bomDetailId: line.id,
        itemId: line.itemId,
        requiredQty: required,
        reservedQty: reserved,
        freeQty: left,
        shortfallQty: Math.max(0, required - reserved),
        status: 'Reserved',
      };
    }
    const take = Math.min(left, required);
    free.set(line.itemId, left - take);
    const shortfall = required - take;
    return {
      bomDetailId: line.id,
      itemId: line.itemId,
      requiredQty: required,
      reservedQty: 0,
      freeQty: left,
      shortfallQty: shortfall,
      status: shortfall > 0 ? 'Shortfall' : 'Available',
    };
  });
}

/** Where a BOM stands in the project procurement flow. */
export function bomStage(
  results: Pick<StockCheckResult, 'status'>[],
): 'Pending' | 'Processing' | 'Completed' {
  if (results.length === 0) return 'Pending';
  const reserved = results.filter((r) => r.status === 'Reserved').length;
  if (reserved === results.length) return 'Completed';
  return reserved > 0 ? 'Processing' : 'Pending';
}
