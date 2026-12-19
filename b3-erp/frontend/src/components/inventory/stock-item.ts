import apiClient from '@/lib/api-client';
import { inventoryService } from '@/services/InventoryService';
import { findItemByCode, toPickedItem, type PickedItem } from '@/components/inventory/StockPickers';

/** What the "add stock item" screens collect: an item master record plus its opening stock. */
export interface NewStockItem {
  itemCode: string;
  itemName: string;
  description?: string;
  category?: string;
  subCategory?: string;
  uom: string;
  hsnCode?: string;
  barcode?: string;
  reorderLevel?: number;
  reorderQuantity?: number;
  safetyStock?: number;
  maxLevel?: number;
  leadTimeDays?: number;
  minOrderQty?: number;
  costPrice?: number;
  sellingPrice?: number;
  valuationMethod?: string;
  enableSerial?: boolean;
  enableBatch?: boolean;
  trackExpiry?: boolean;
  supplier?: string;
  active?: boolean;
  initialQuantity: number;
  warehouseId: string;
  remarks?: string;
}

const ITEM_TYPE_BY_CATEGORY: Record<string, string> = {
  'raw materials': 'Raw Material',
  components: 'Raw Material',
  'work in progress': 'Semi-Finished Good',
  'finished goods': 'Finished Good',
  consumables: 'Consumable',
  'packaging materials': 'Consumable',
  packaging: 'Consumable',
  'spare parts': 'Spare Part',
  'tools & equipment': 'Asset',
};

const VALUATION = ['FIFO', 'LIFO', 'Weighted Average', 'Standard Cost'];

const num = (v: unknown): number | undefined => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

/** POST /core/items body (CreateItemDto keys only). */
export function toCreateItemBody(f: NewStockItem): Record<string, unknown> {
  const body: Record<string, unknown> = {
    itemCode: f.itemCode.trim(),
    itemName: f.itemName.trim(),
    itemDescription: f.description?.trim() || undefined,
    itemType: ITEM_TYPE_BY_CATEGORY[(f.category ?? '').trim().toLowerCase()] ?? 'Raw Material',
    status: f.active === false ? 'Inactive' : 'Active',
    category: f.category || undefined,
    subCategory: f.subCategory || undefined,
    barcode: f.barcode?.trim() || undefined,
    hsnCode: f.hsnCode?.trim() || undefined,
    baseUOM: f.uom,
    maintainStock: true,
    trackSerialNumber: Boolean(f.enableSerial),
    trackBatchNumber: Boolean(f.enableBatch),
    trackExpiryDate: Boolean(f.trackExpiry),
    reorderLevel: num(f.reorderLevel),
    reorderQuantity: num(f.reorderQuantity),
    safetyStock: num(f.safetyStock),
    maximumStock: num(f.maxLevel),
    leadTimeDays: num(f.leadTimeDays),
    minimumOrderQuantity: num(f.minOrderQty),
    standardCost: num(f.costPrice),
    standardSellingPrice: num(f.sellingPrice),
    valuationMethod: VALUATION.includes(String(f.valuationMethod)) ? f.valuationMethod : undefined,
    preferredVendorName: f.supplier?.trim() || undefined,
    isPurchased: true,
  };
  for (const k of Object.keys(body)) if (body[k] === undefined) delete body[k];
  return body;
}

/**
 * Creates the item in the item master when its code is new, then a draft
 * Opening Stock entry for the initial quantity (submitted and posted from
 * the movement page, like every stock entry).
 */
export async function addStockItem(f: NewStockItem): Promise<{ item: PickedItem; created: boolean; entryNumber?: string; entryId?: string }> {
  if (!f.itemCode.trim() || !f.itemName.trim()) throw new Error('Item code and name are required');
  if (f.initialQuantity > 0 && !f.warehouseId) throw new Error('Choose the warehouse that holds the opening stock');

  let item = await findItemByCode(f.itemCode);
  let created = false;
  if (!item) {
    const { data } = await apiClient.post<any>('/core/items', toCreateItemBody(f));
    item = toPickedItem(data?.data ?? data);
    created = true;
  }
  if (!(f.initialQuantity > 0)) return { item, created };

  const entry = await inventoryService.createStockEntry({
    entryType: 'Opening Stock',
    postingDate: new Date().toISOString().slice(0, 10),
    toWarehouseId: f.warehouseId,
    remarks: f.remarks?.trim() || `Opening stock for ${item.code}`,
    lines: [
      {
        lineNumber: 1,
        itemId: item.id,
        itemCode: item.code,
        itemName: item.name,
        quantity: Number(f.initialQuantity),
        uom: item.uom || f.uom,
        rate: num(f.costPrice),
      },
    ],
  });
  return { item, created, entryNumber: entry?.entryNumber, entryId: entry?.id };
}
