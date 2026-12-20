/** Rows of the replenishment screen: items at or below their reorder point and the requisition covering each. */

export interface SuggestionInput {
  id: string;
  itemId?: string;
  itemCode: string;
  itemName: string;
  currentStock: number | string;
  reorderPoint: number | string;
  suggestedQuantity: number | string;
  minimumStock?: number | string;
  maximumStock?: number | string;
  uom?: string;
  category?: string;
  vendorName?: string;
  leadTimeDays?: number | string;
  expectedDeliveryDate?: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
}

export interface OpenLine {
  itemId: string;
  prId: string;
  prNumber: string;
  status: string;
  quantity: number;
}

export interface ReplenishmentRow {
  itemId: string;
  itemCode: string;
  itemName: string;
  category: string;
  currentStock: number;
  minLevel: number;
  maxLevel: number;
  reorderPoint: number;
  suggestedQty: number;
  uom: string;
  supplier: string;
  leadTime: number;
  expectedBy: string;
  priority: SuggestionInput['priority'];
  /** needs-requisition = nothing open yet; requisitioned = on an open replenishment PR. */
  status: 'needs-requisition' | 'requisitioned';
  prId?: string;
  prNumber?: string;
  prStatus?: string;
  onOrderQty?: number;
}

const n = (v: unknown) => Number(v) || 0;
const RANK = { critical: 0, high: 1, medium: 2, low: 3 } as const;

export function replenishmentRows(suggestions: SuggestionInput[], open: OpenLine[]): ReplenishmentRow[] {
  const byItem = new Map<string, OpenLine>();
  for (const l of open) if (!byItem.has(l.itemId)) byItem.set(l.itemId, l);
  return suggestions
    .map((s) => {
      const itemId = s.itemId ?? s.id;
      const pr = byItem.get(itemId);
      return {
        itemId,
        itemCode: s.itemCode,
        itemName: s.itemName,
        category: s.category ?? '',
        currentStock: n(s.currentStock),
        minLevel: n(s.minimumStock),
        maxLevel: n(s.maximumStock),
        reorderPoint: n(s.reorderPoint),
        suggestedQty: n(s.suggestedQuantity),
        uom: s.uom ?? '',
        supplier: s.vendorName ?? '',
        leadTime: n(s.leadTimeDays),
        expectedBy: s.expectedDeliveryDate ?? '',
        priority: s.priority,
        status: pr ? 'requisitioned' : 'needs-requisition',
        prId: pr?.prId,
        prNumber: pr?.prNumber,
        prStatus: pr?.status,
        onOrderQty: pr?.quantity,
      } as ReplenishmentRow;
    })
    .sort((a, b) => (a.status === b.status ? RANK[a.priority] - RANK[b.priority] : a.status === 'needs-requisition' ? -1 : 1));
}

export function replenishmentCounts(rows: ReplenishmentRow[]) {
  return {
    critical: rows.filter((r) => r.priority === 'critical').length,
    needsRequisition: rows.filter((r) => r.status === 'needs-requisition').length,
    requisitioned: rows.filter((r) => r.status === 'requisitioned').length,
    total: rows.length,
  };
}
