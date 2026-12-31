import apiClient from '@/lib/api-client';
import { inventoryService } from '@/services/InventoryService';
import type { AddStockItemData, QuickAdjustmentData, StockItem } from '@/components/inventory/InventoryStockModals';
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
  /** Zone, aisle, rack and bin the item is normally kept in, such as A-01-AA-001. */
  storageLocation?: string;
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
    customFields: f.storageLocation ? { storageLocation: f.storageLocation } : undefined,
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

const amount = (v: unknown) => Number(v) || 0;

/** An item master record with its stock in every warehouse, as the stock dialogs show it. */
export async function loadStockItem(itemId: string, balances?: any[]): Promise<StockItem> {
  const [{ data }, rows] = await Promise.all([
    apiClient.get<any>(`/core/items/${itemId}`),
    balances ? Promise.resolve(balances) : inventoryService.getStockBalances(),
  ]);
  const item = data?.data ?? data;
  const own = (rows as any[]).filter((b) => String(b.itemId) === String(itemId));
  const total = (key: string) => own.reduce((sum, b) => sum + amount(b[key]), 0);
  return {
    id: String(item.id),
    itemCode: item.itemCode ?? '',
    itemName: item.itemName ?? '',
    description: item.itemDescription ?? '',
    category: item.category ?? '',
    uom: item.baseUOM ?? own[0]?.uom ?? '',
    barcode: item.barcode ?? '',
    currentQuantity: total('totalQuantity'),
    available: total('availableQuantity'),
    reserved: total('reservedQuantity'),
    onOrder: total('inTransitQuantity'),
    minLevel: amount(item.safetyStock),
    maxLevel: amount(item.maximumStock),
    reorderPoint: amount(item.reorderLevel),
    safetyStock: amount(item.safetyStock),
    costPrice: amount(item.standardCost),
    sellingPrice: amount(item.standardSellingPrice),
    supplier: item.preferredVendorName ?? '',
    leadTime: amount(item.leadTimeDays),
    valuationMethod: item.valuationMethod ?? 'Weighted Average',
    enableSerial: Boolean(item.trackSerialNumber),
    enableBatch: Boolean(item.trackBatchNumber),
    trackExpiry: Boolean(item.trackExpiryDate),
    status: item.status === 'Active' ? 'active' : 'inactive',
    locations: own.map((b) => ({
      warehouse: b.warehouseName ?? '',
      zone: b.locationName ?? '',
      bin: b.batchNumber ?? '',
      quantity: amount(b.totalQuantity),
      status: 'active',
    })),
    lastModifiedBy: item.updatedBy ?? item.createdBy ?? '',
    lastModifiedDate: item.updatedAt ? String(item.updatedAt).slice(0, 10) : '',
  };
}

/** PUT /core/items/:id body for what the edit dialog changes. */
export function toUpdateItemBody(d: Partial<AddStockItemData>): Record<string, unknown> {
  const body: Record<string, unknown> = {
    itemName: d.itemName?.trim(),
    itemDescription: d.description?.trim(),
    category: d.category,
    maximumStock: d.maxLevel,
    reorderLevel: d.reorderPoint,
    safetyStock: d.safetyStock,
    standardCost: d.costPrice,
    standardSellingPrice: d.sellingPrice,
    preferredVendorName: d.supplier?.trim(),
    leadTimeDays: d.leadTime,
    trackSerialNumber: d.enableSerial,
    trackBatchNumber: d.enableBatch,
    trackExpiryDate: d.trackExpiry,
  };
  for (const k of Object.keys(body)) if (body[k] === undefined) delete body[k];
  return body;
}

export async function updateStockItem(itemId: string, d: Partial<AddStockItemData>): Promise<void> {
  await apiClient.put(`/core/items/${itemId}`, toUpdateItemBody(d));
}

/**
 * Body of the draft stock adjustment behind the "quick adjust" dialog. The
 * adjustment belongs to one warehouse: the given balance row.
 */
export function toStockAdjustmentBody(balance: any, shown: number, d: QuickAdjustmentData): Record<string, unknown> {
  const change = d.adjustmentType === 'set' ? d.quantity - shown : d.adjustmentType === 'increase' ? d.quantity : -d.quantity;
  const system = amount(balance.totalQuantity ?? balance.availableQuantity);
  const physical = system + change;
  if (physical < 0) {
    throw new Error(`${balance.warehouseName ?? 'This warehouse'} holds only ${system} ${balance.uom ?? ''}`.trim());
  }
  return {
    adjustmentType: 'Physical Inventory',
    adjustmentDate: d.date || new Date().toISOString().slice(0, 10),
    warehouseId: balance.warehouseId,
    warehouseName: balance.warehouseName,
    ...(balance.locationId ? { locationId: balance.locationId } : {}),
    reason: d.reason,
    remarks: d.notes,
    lines: [
      {
        lineNumber: 1,
        itemId: String(balance.itemId),
        itemCode: balance.itemCode,
        itemName: balance.itemName,
        ...(balance.locationId ? { locationId: balance.locationId } : {}),
        ...(balance.batchId ? { batchId: balance.batchId } : {}),
        systemQuantity: system,
        physicalQuantity: physical,
        uom: balance.uom,
        adjustmentReason: d.reason,
        remarks: d.notes,
      },
    ],
  };
}

/** Saves the draft adjustment and returns its number. */
export async function quickAdjustStock(balance: any, shown: number, d: QuickAdjustmentData): Promise<string> {
  if (!balance) throw new Error('This item has no stock record in any warehouse yet. Receive it first from Movements.');
  const saved = await inventoryService.createStockAdjustment(toStockAdjustmentBody(balance, shown, d));
  return saved?.adjustmentNumber ?? '';
}
