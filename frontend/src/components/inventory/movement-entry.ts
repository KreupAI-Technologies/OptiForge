import { listStart } from '@/lib/option-lists';

/**
 * The single-item "record movement" form as a POST /inventory/stock-entries
 * body. An adjustment states the new balance; it becomes a receipt or an issue
 * of the difference.
 */
export interface MovementInput {
  movementType: 'receipt' | 'issue' | 'adjustment' | 'return';
  movementDate: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  currentStock: number;
  /** Quantity moved; for an adjustment, the counted new balance. */
  quantity: number;
  uom: string;
  unitCost: number;
  warehouseId: string;
  referenceType: string;
  referenceNumber: string;
  reason: string;
  remarks: string;
  batchNumber: string;
  serialNumbers: string[];
  fromLocation?: string;
  toLocation?: string;
}

export type MovementEntry =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; error: string };

export function movementEntry(m: MovementInput): MovementEntry {
  let direction: 'in' | 'out';
  let qty: number;
  if (m.movementType === 'adjustment') {
    const diff = m.quantity - m.currentStock;
    if (diff === 0) return { ok: false, error: 'The new balance equals the current stock: nothing to adjust.' };
    direction = diff > 0 ? 'in' : 'out';
    qty = Math.abs(diff);
  } else {
    direction = m.movementType === 'issue' ? 'out' : 'in';
    qty = m.quantity;
  }
  if (!(qty > 0)) return { ok: false, error: 'Quantity must be greater than 0.' };
  if (m.serialNumbers.length > 0 && m.serialNumbers.length !== qty) {
    return { ok: false, error: `Enter ${qty} serial numbers (one per unit) or none.` };
  }

  const base = {
    itemId: m.itemId,
    itemCode: m.itemCode,
    itemName: m.itemName,
    uom: m.uom || listStart('units'),
    batchNumber: m.batchNumber.trim() || undefined,
    fromLocationName: m.fromLocation?.trim() || undefined,
    toLocationName: m.toLocation?.trim() || undefined,
    rate: direction === 'in' && m.unitCost > 0 ? m.unitCost : undefined,
  };
  const lines = m.serialNumbers.length
    ? m.serialNumbers.map((serialNumber, i) => ({ ...base, lineNumber: i + 1, quantity: 1, serialNumber }))
    : [{ ...base, lineNumber: 1, quantity: qty }];

  const referenceType =
    m.movementType === 'return' ? 'Material Return' : m.movementType === 'adjustment' ? `Stock Adjustment: ${m.referenceType}` : m.referenceType;
  return {
    ok: true,
    body: {
      entryType: direction === 'in' ? 'Material Receipt' : 'Material Issue',
      postingDate: m.movementDate,
      ...(direction === 'in' ? { toWarehouseId: m.warehouseId } : { fromWarehouseId: m.warehouseId }),
      referenceType: referenceType || undefined,
      referenceNumber: m.referenceNumber.trim() || undefined,
      remarks: [m.reason.trim(), m.remarks.trim()].filter(Boolean).join(' · ') || undefined,
      lines,
    },
  };
}
