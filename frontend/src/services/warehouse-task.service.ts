import apiClient from '@/lib/api-client';

export type WarehouseTaskType = 'PUTAWAY' | 'PICK';
export type WarehouseTaskStatus = 'OPEN' | 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type WarehouseTaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface WarehouseTask {
  id: string;
  taskNumber: string;
  taskType: WarehouseTaskType;
  status: WarehouseTaskStatus;
  priority: WarehouseTaskPriority;
  warehouseId: string;
  itemId: string;
  itemCode: string | null;
  itemName: string | null;
  uom: string | null;
  quantity: number | string;
  fromLocationId: string | null;
  fromLocationCode: string | null;
  toLocationId: string | null;
  toLocationCode: string | null;
  suggestedLocationId: string | null;
  suggestedLocationCode: string | null;
  suggestionReason: string | null;
  sourceType: string | null;
  sourceId: string | null;
  sourceReference: string | null;
  stockEntryId: string | null;
  assignedTo: string | null;
  dueAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  completedBy: string | null;
  remarks: string | null;
  createdAt: string;
}

export interface BinSuggestion {
  locationId: string;
  locationCode: string;
  zone: string | null;
  freeCapacity: number | null;
  reason: string;
}

export interface BinStockRow {
  id: string;
  warehouseId: string;
  locationId: string;
  itemId: string;
  itemCode: string | null;
  itemName: string | null;
  uom: string | null;
  quantity: number | string;
}

export interface CreateWarehouseTaskInput {
  taskType: WarehouseTaskType;
  warehouseId: string;
  itemId: string;
  itemCode?: string;
  itemName?: string;
  uom?: string;
  quantity: number;
  fromLocationId?: string;
  toLocationId?: string;
  priority?: WarehouseTaskPriority;
  assignedTo?: string;
  dueAt?: string;
  remarks?: string;
}

const BASE = '/inventory/warehouse-tasks';

/** Putaway and pick tasks (backend: inventory/warehouse-tasks). */
export const warehouseTaskService = {
  async list(filters: {
    taskType?: WarehouseTaskType;
    status?: WarehouseTaskStatus | 'ACTIVE';
    warehouseId?: string;
    assignedTo?: string;
  } = {}): Promise<WarehouseTask[]> {
    const { data } = await apiClient.get<WarehouseTask[]>(BASE, { params: filters });
    return data ?? [];
  },
  async get(id: string): Promise<WarehouseTask> {
    const { data } = await apiClient.get<WarehouseTask>(`${BASE}/${id}`);
    return data;
  },
  async suggestion(id: string): Promise<BinSuggestion | null> {
    const { data } = await apiClient.get<BinSuggestion | null>(`${BASE}/${id}/suggestion`);
    return data || null;
  },
  async create(input: CreateWarehouseTaskInput): Promise<WarehouseTask> {
    const { data } = await apiClient.post<WarehouseTask>(BASE, input);
    return data;
  },
  /** Creates putaway tasks for posted goods receipts that have none yet. */
  async syncPutaway(): Promise<{ created: number }> {
    const { data } = await apiClient.post<{ created: number }>(`${BASE}/putaway/sync`, {});
    return data;
  },
  async assign(id: string, assignedTo: string): Promise<WarehouseTask> {
    const { data } = await apiClient.post<WarehouseTask>(`${BASE}/${id}/assign`, { assignedTo });
    return data;
  },
  async start(id: string): Promise<WarehouseTask> {
    const { data } = await apiClient.post<WarehouseTask>(`${BASE}/${id}/start`, {});
    return data;
  },
  async confirm(id: string, body: { locationId?: string; remarks?: string } = {}): Promise<WarehouseTask> {
    const { data } = await apiClient.post<WarehouseTask>(`${BASE}/${id}/confirm`, body);
    return data;
  },
  async cancel(id: string, reason?: string): Promise<WarehouseTask> {
    const { data } = await apiClient.post<WarehouseTask>(`${BASE}/${id}/cancel`, { reason });
    return data;
  },
  async binStock(filters: { warehouseId?: string; locationId?: string; itemId?: string } = {}): Promise<BinStockRow[]> {
    const { data } = await apiClient.get<BinStockRow[]>(`${BASE}/bin-stock`, { params: filters });
    return data ?? [];
  },
  /** Distinct items and total quantity held in each location (every location with stock). */
  async binStockSummary(warehouseId?: string): Promise<BinStockSummaryRow[]> {
    const { data } = await apiClient.get<BinStockSummaryRow[]>(`${BASE}/bin-stock/summary`, {
      params: warehouseId ? { warehouseId } : {},
    });
    return data ?? [];
  },
};

export interface BinStockSummaryRow {
  locationId: string;
  items: number;
  quantity: number;
}

/** The message the backend sent with an error, or a fallback. */
export function apiErrorMessage(err: unknown, fallback = 'Request failed'): string {
  const e = err as { response?: { data?: { message?: string | string[] } }; message?: string };
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(', ') : m || e?.message || fallback;
}
