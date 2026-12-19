import { apiClient } from './api/client';

// ============================================================================
// TypeScript Interfaces
// ============================================================================

export enum StockEntryType {
  RECEIPT = 'RECEIPT',
  ISSUE = 'ISSUE',
  ADJUSTMENT = 'ADJUSTMENT',
  OPENING_BALANCE = 'OPENING_BALANCE',
  RETURN = 'RETURN',
  SCRAP = 'SCRAP',
}

export enum StockEntryStatus {
  DRAFT = 'DRAFT',
  SUBMITTED = 'SUBMITTED',
  PENDING_POST = 'PENDING_POST',
  POSTED = 'POSTED',
  CANCELLED = 'CANCELLED',
}

export interface StockEntryItem {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  uom: string;
  unitCost: number;
  totalCost: number;
  batchNumber?: string;
  serialNumbers?: string[];
  expiryDate?: string;
  sourceLocationId?: string;
  sourceLocationName?: string;
  targetLocationId?: string;
  targetLocationName?: string;
  remarks?: string;
}

export interface StockEntry {
  id: string;
  entryNumber: string;
  entryType: StockEntryType;
  status: StockEntryStatus;
  warehouseId: string;
  warehouseName: string;
  entryDate: string;
  postingDate?: string;
  referenceType?: string;
  referenceNumber?: string;
  referenceId?: string;
  supplierId?: string;
  supplierName?: string;
  customerId?: string;
  customerName?: string;
  items: StockEntryItem[];
  totalItems: number;
  totalQuantity: number;
  totalValue: number;
  remarks?: string;
  attachments?: string[];
  createdBy: string;
  createdByName: string;
  submittedBy?: string;
  submittedByName?: string;
  submittedAt?: string;
  postedBy?: string;
  postedByName?: string;
  postedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockLedgerEntry {
  id: string;
  entryDate: string;
  entryType: StockEntryType;
  entryNumber: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  warehouseId: string;
  warehouseName: string;
  locationId?: string;
  locationName?: string;
  inQuantity: number;
  outQuantity: number;
  balanceQuantity: number;
  unitCost: number;
  totalValue: number;
  runningBalance: number;
  referenceType?: string;
  referenceNumber?: string;
}

export interface CreateStockEntryDto {
  entryType: StockEntryType;
  warehouseId: string;
  entryDate: string;
  referenceType?: string;
  referenceNumber?: string;
  referenceId?: string;
  supplierId?: string;
  customerId?: string;
  items: {
    itemId: string;
    quantity: number;
    unitCost?: number;
    batchNumber?: string;
    serialNumbers?: string[];
    expiryDate?: string;
    sourceLocationId?: string;
    targetLocationId?: string;
    remarks?: string;
  }[];
  remarks?: string;
}

export interface StockEntryFilters {
  entryType?: StockEntryType;
  status?: StockEntryStatus;
  warehouseId?: string;
  itemId?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
}

export interface StockLedgerFilters {
  itemId?: string;
  warehouseId?: string;
  locationId?: string;
  fromDate?: string;
  toDate?: string;
  entryType?: StockEntryType;
}

// ============================================================================
// Stock Entry Service
// ============================================================================

/** The API's entry types, grouped under this screen model's types. */
const API_TYPES: Record<StockEntryType, string[]> = {
  [StockEntryType.RECEIPT]: ['Material Receipt', 'Purchase Receipt', 'Production Receipt'],
  // A purchase return sends stock back out to the vendor, so it is an issue here;
  // RETURN is inbound only (the receipts screen lists it).
  [StockEntryType.ISSUE]: ['Material Issue', 'Sales Issue', 'Production Issue', 'Purchase Return'],
  [StockEntryType.RETURN]: ['Sales Return'],
  [StockEntryType.ADJUSTMENT]: ['Stock Reconciliation', 'Material Transfer', 'Repack'],
  [StockEntryType.OPENING_BALANCE]: ['Opening Stock'],
  [StockEntryType.SCRAP]: ['Scrap'],
};

const toEntryType = (apiType: string): StockEntryType =>
  (Object.keys(API_TYPES) as StockEntryType[]).find((t) => API_TYPES[t].includes(apiType)) ??
  StockEntryType.ADJUSTMENT;

const toStatus = (s: string): StockEntryStatus =>
  (String(s ?? '').toUpperCase() as StockEntryStatus) || StockEntryStatus.DRAFT;

/** 'Purchase Order' -> 'PURCHASE_ORDER', as the screens compare it. */
const upperSnake = (v: unknown) =>
  v == null ? undefined : String(v).trim().replace(/[\s-]+/g, '_').toUpperCase();

/** A stock entry (with lines) as GET /inventory/stock-entries returns it. */
export function mapApiStockEntry(e: Record<string, any>): StockEntry {
  const lines: Array<Record<string, any>> = Array.isArray(e.lines) ? e.lines : [];
  const items: StockEntryItem[] = lines.map((l) => ({
    id: l.id,
    itemId: l.itemId,
    itemCode: l.itemCode,
    itemName: l.itemName,
    quantity: Number(l.quantity) || 0,
    uom: l.uom,
    unitCost: Number(l.rate) || 0,
    totalCost: Number(l.amount) || 0,
    batchNumber: l.batchNumber ?? undefined,
    serialNumbers: l.serialNumber ? [l.serialNumber] : undefined,
    sourceLocationId: l.fromLocationId ?? undefined,
    sourceLocationName: l.fromLocationName ?? undefined,
    targetLocationId: l.toLocationId ?? undefined,
    targetLocationName: l.toLocationName ?? undefined,
    remarks: l.remarks ?? undefined,
  }));
  const inbound = e.movementDirection !== 'Out';
  return {
    ...(e as StockEntry),
    entryType: toEntryType(e.entryType),
    status: toStatus(e.status),
    entryDate: e.postingDate,
    postingDate: e.postingDate,
    referenceType: upperSnake(e.referenceType),
    warehouseId: (inbound ? e.toWarehouseId ?? e.fromWarehouseId : e.fromWarehouseId ?? e.toWarehouseId) ?? '',
    warehouseName:
      (inbound ? e.toWarehouseName ?? e.fromWarehouseName : e.fromWarehouseName ?? e.toWarehouseName) ?? '',
    items,
    totalItems: items.length,
    totalQuantity: items.reduce((sum, i) => sum + i.quantity, 0),
    totalValue: Number(e.totalValue) || 0,
  };
}

class StockEntryService {
  private simulateDelay(ms: number = 300): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Get all stock entries with optional filters
   */
  /**
   * GET /inventory/stock-entries. The API filters by its own entry types and
   * status words, so this reads the list and filters on the mapped values.
   */
  async getAllStockEntries(filters?: StockEntryFilters): Promise<StockEntry[]> {
    const params = new URLSearchParams();
    if (filters?.warehouseId) params.append('warehouseId', filters.warehouseId);
    if (filters?.fromDate) params.append('startDate', filters.fromDate);
    if (filters?.toDate) params.append('endDate', filters.toDate);
    const qs = params.toString();
    const response = await apiClient.get<Record<string, any>[]>(`/inventory/stock-entries${qs ? `?${qs}` : ''}`);
    let entries = (Array.isArray(response.data) ? response.data : []).map(mapApiStockEntry);

    if (filters?.entryType) entries = entries.filter((e) => e.entryType === filters.entryType);
    if (filters?.status) entries = entries.filter((e) => e.status === filters.status);
    if (filters?.itemId) entries = entries.filter((e) => e.items.some((i) => i.itemId === filters.itemId));
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      entries = entries.filter(
        (e) =>
          e.entryNumber.toLowerCase().includes(q) ||
          (e.referenceNumber ?? '').toLowerCase().includes(q),
      );
    }
    return entries;
  }


  /**
   * Get stock entry by ID
   */
  async getStockEntryById(id: string): Promise<StockEntry> {
    const response = await apiClient.get<StockEntry>(`/inventory/stock-entries/${id}`);
    return response.data;
  }

  /**
   * Get entries pending posting
   */
  async getPendingEntries(): Promise<StockEntry[]> {
    const response = await apiClient.get<StockEntry[]>('/inventory/stock-entries/pending-post');
    return response.data || [];
  }

  /**
   * Get stock ledger with filters
   */
  async getStockLedger(filters: StockLedgerFilters): Promise<StockLedgerEntry[]> {
    const params = new URLSearchParams();
    if (filters.itemId) params.append('itemId', filters.itemId);
    if (filters.warehouseId) params.append('warehouseId', filters.warehouseId);
    if (filters.locationId) params.append('locationId', filters.locationId);
    if (filters.fromDate) params.append('fromDate', filters.fromDate);
    if (filters.toDate) params.append('toDate', filters.toDate);
    if (filters.entryType) params.append('entryType', filters.entryType);

    const response = await apiClient.get<StockLedgerEntry[]>(`/inventory/stock-entries/stock-ledger?${params.toString()}`);
    return response.data || [];
  }

  /**
   * Create a new stock entry
   */
  async createStockEntry(data: CreateStockEntryDto): Promise<StockEntry> {
    const response = await apiClient.post<StockEntry>('/inventory/stock-entries', data);
    return response.data;
  }

  /**
   * Submit stock entry for approval
   */
  async submitStockEntry(id: string): Promise<StockEntry> {
    const response = await apiClient.post<StockEntry>(`/inventory/stock-entries/${id}/submit`, {});
    return response.data;
  }

  /**
   * Post stock entry to update inventory
   */
  async postStockEntry(id: string): Promise<StockEntry> {
    const response = await apiClient.post<StockEntry>(`/inventory/stock-entries/${id}/post`, {});
    return response.data;
  }
}

export const stockEntryService = new StockEntryService();
