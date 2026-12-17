import apiClient from '@/lib/api-client';

export type StockLocationType =
  | 'Bin'
  | 'Rack'
  | 'Shelf'
  | 'Pallet'
  | 'Floor'
  | 'Zone'
  | 'Aisle'
  | 'Receiving Area'
  | 'Dispatch Area'
  | 'Quarantine'
  | 'Staging Area';

export type StockLocationStatus = 'Active' | 'Inactive' | 'Full' | 'Blocked' | 'Under Maintenance';

export const STOCK_LOCATION_TYPES: StockLocationType[] = [
  'Bin',
  'Rack',
  'Shelf',
  'Pallet',
  'Floor',
  'Zone',
  'Aisle',
  'Receiving Area',
  'Dispatch Area',
  'Quarantine',
  'Staging Area',
];

export interface StockLocation {
  id: string;
  warehouseId: string;
  locationCode: string;
  locationName: string;
  locationType: StockLocationType;
  status: StockLocationStatus;
  zone: string | null;
  aisle: string | null;
  rack: string | null;
  shelf: string | null;
  bin: string | null;
  level: number | null;
  maxCapacity: number | string | null;
  currentCapacity: number | string;
  utilizationPercentage: number | string;
  pickingSequence: number;
  putawaySequence: number;
  isMixedItemAllowed: boolean;
  isFixedLocation: boolean;
  fixedItemId: string | null;
  fixedItemName: string | null;
  isTemperatureControlled: boolean;
  description: string | null;
}

/** Optional fields sent as null are cleared on update. */
export interface StockLocationInput {
  warehouseId: string;
  locationCode: string;
  locationName: string;
  locationType?: StockLocationType;
  zone?: string | null;
  aisle?: string | null;
  rack?: string | null;
  shelf?: string | null;
  bin?: string | null;
  maxCapacity?: number | null;
  pickingSequence?: number;
  putawaySequence?: number;
  isMixedItemAllowed?: boolean;
  isFixedLocation?: boolean;
  fixedItemId?: string | null;
  fixedItemName?: string | null;
  isTemperatureControlled?: boolean;
  description?: string | null;
}

export interface WarehouseOption {
  id: string;
  warehouseCode: string;
  warehouseName: string;
  status?: string;
}

const BASE = '/inventory/stock-locations';

/** Storage locations (bins, racks, receiving and staging areas) of warehouses. */
export const stockLocationService = {
  async warehouses(): Promise<WarehouseOption[]> {
    const { data } = await apiClient.get<WarehouseOption[]>('/inventory/warehouses');
    return data ?? [];
  },
  async list(filters: { warehouseId?: string; status?: string } = {}): Promise<StockLocation[]> {
    const { data } = await apiClient.get<StockLocation[]>(BASE, { params: filters });
    return data ?? [];
  },
  async create(input: StockLocationInput): Promise<StockLocation> {
    const { data } = await apiClient.post<StockLocation>(BASE, input);
    return data;
  },
  async update(id: string, input: Partial<StockLocationInput>): Promise<StockLocation> {
    const { data } = await apiClient.put<StockLocation>(`${BASE}/${id}`, input);
    return data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`${BASE}/${id}`);
  },
  async block(id: string): Promise<StockLocation> {
    const { data } = await apiClient.post<StockLocation>(`${BASE}/${id}/block`, {});
    return data;
  },
  async unblock(id: string): Promise<StockLocation> {
    const { data } = await apiClient.post<StockLocation>(`${BASE}/${id}/unblock`, {});
    return data;
  },
};

export const num = (v: unknown): number => Number(v ?? 0) || 0;

/** Storage location types (where goods are kept, not handling areas). */
export const STORAGE_LOCATION_TYPES: StockLocationType[] = ['Bin', 'Rack', 'Shelf', 'Pallet', 'Floor'];

export interface CapacitySummary {
  key: string;
  locations: number;
  freeLocations: number;
  capacity: number;
  used: number;
  available: number;
  utilization: number;
}

/**
 * Capacity of a group of locations: those with a maximum capacity count
 * towards it; a location with nothing stored is free.
 */
export function summarizeCapacity(key: string, locations: StockLocation[]): CapacitySummary {
  const capped = locations.filter((l) => l.maxCapacity != null && num(l.maxCapacity) > 0);
  const capacity = capped.reduce((s, l) => s + num(l.maxCapacity), 0);
  const used = locations.reduce((s, l) => s + num(l.currentCapacity), 0);
  const usedCapped = capped.reduce((s, l) => s + num(l.currentCapacity), 0);
  return {
    key,
    locations: locations.length,
    freeLocations: locations.filter((l) => num(l.currentCapacity) <= 0 && l.status === 'Active').length,
    capacity,
    used,
    available: Math.max(capacity - usedCapped, 0),
    utilization: capacity > 0 ? Math.round((usedCapped / capacity) * 1000) / 10 : 0,
  };
}

/** Groups items by a key, keeping first-seen order. */
export function groupBy<T>(rows: T[], key: (r: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const r of rows) out.set(key(r), [...(out.get(key(r)) ?? []), r]);
  return out;
}
