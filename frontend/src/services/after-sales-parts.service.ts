/**
 * After-sales spare parts: catalog, requisitions (raise → approve / reject →
 * issue from stock) and consumption. Each part is linked to the inventory
 * item it is stocked as; issuing posts a Material Issue in the inventory
 * stock ledger from a warehouse and records a consumption (SPC-…) against
 * the job. Catalog stock is the inventory on-hand of the linked item.
 */
import apiClient from '@/lib/api-client';
import { stockLocationService, WarehouseOption } from '@/services/stock-location.service';

export type { WarehouseOption };

/** An inventory item a spare part can be linked to. */
export interface InventoryItemOption {
  id: string;
  itemCode: string;
  itemName: string;
  baseUOM?: string;
}

export interface CatalogPart {
  id: string;
  partNumber: string;
  name: string;
  description: string | null;
  category: string | null;
  price: number | string;
  /** Inventory on-hand of the linked item over all warehouses; null when the part is not linked. */
  stockLevel: number | null;
  stockSource: 'inventory' | 'unlinked';
  itemId: string | null;
  itemCode: string | null;
  itemName: string | null;
  imageUrl: string | null;
  compatibility: string[] | null;
  leadTimeDays: number;
}

export interface RaiseRequisitionInput {
  items: { partId: string; quantity: number }[];
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  department?: string;
  serviceRequestId?: string;
  customerName?: string;
  requiredDate?: string;
  deliveryLocation?: string;
  justification?: string;
  /** Warehouse the parts are to be issued from; the company's main store when left out. */
  warehouseId?: string;
}

/** Requisition / consumption records come back flattened (page fields + id, status, items). */
export type PartsRecord = Record<string, any> & { id: string; status: string; items: any[] };

const BASE = '/after-sales/parts';

export const AfterSalesPartsService = {
  async catalog(filters?: { category?: string; search?: string }): Promise<CatalogPart[]> {
    return (await apiClient.get<CatalogPart[]>('/after-sales/spare-parts', { params: filters })).data;
  },
  async requisitions(): Promise<PartsRecord[]> {
    return (await apiClient.get<PartsRecord[]>(`${BASE}/requisitions`)).data;
  },
  async consumption(): Promise<PartsRecord[]> {
    return (await apiClient.get<PartsRecord[]>(`${BASE}/consumption`)).data;
  },
  async raise(body: RaiseRequisitionInput): Promise<PartsRecord> {
    return (await apiClient.post<PartsRecord>(`${BASE}/requisitions/raise`, body)).data;
  },
  async approve(id: string, note?: string): Promise<PartsRecord> {
    return (await apiClient.post<PartsRecord>(`${BASE}/requisitions/${id}/approve`, { note })).data;
  },
  async reject(id: string, note: string): Promise<PartsRecord> {
    return (await apiClient.post<PartsRecord>(`${BASE}/requisitions/${id}/reject`, { note })).data;
  },
  /** Posts the stock issue; warehouseId overrides the requisition's warehouse. */
  async issue(id: string, note?: string, warehouseId?: string): Promise<PartsRecord> {
    return (
      await apiClient.post<PartsRecord>(`${BASE}/requisitions/${id}/issue`, {
        note,
        ...(warehouseId ? { warehouseId } : {}),
      })
    ).data;
  },
  /** Links a part to an inventory item (null unlinks it). */
  async linkItem(partId: string, itemId: string | null): Promise<CatalogPart> {
    return (await apiClient.put<CatalogPart>(`/after-sales/spare-parts/${partId}/item`, { itemId })).data;
  },
  async searchItems(search: string): Promise<InventoryItemOption[]> {
    const { data } = await apiClient.get<{ data: InventoryItemOption[] } | InventoryItemOption[]>('/core/items', {
      params: { search: search || undefined, limit: 20 },
    });
    return Array.isArray(data) ? data : (data?.data ?? []);
  },
  async warehouses(): Promise<WarehouseOption[]> {
    return stockLocationService.warehouses();
  },
};
