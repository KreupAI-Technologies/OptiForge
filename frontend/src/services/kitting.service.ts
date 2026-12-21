import apiClient from '@/lib/api-client';

export interface KitComponent {
  itemCode: string;
  itemName?: string;
  quantity: number;
  uom?: string;
}

export interface Kit {
  id: string;
  kitNumber: string;
  kitName: string;
  category: string | null;
  components: KitComponent[] | null;
  componentCount: number;
  outputQuantity: number;
  outputUOM: string | null;
  /** The item the kit makes; completing an assembly receives it into stock. */
  outputItemId: string | null;
  outputItemCode: string | null;
  outputItemName: string | null;
  status: string;
  assemblyCount: number;
  lastAssembled: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface KitInput {
  kitName: string;
  category?: string;
  components: KitComponent[];
  componentCount?: number;
  outputQuantity?: number;
  outputUOM?: string;
  /** Item code of the item the kit makes; empty clears it. */
  outputItemCode?: string;
  status?: string;
}

export type KittingOrderType = 'assembly' | 'disassembly';
export type KittingAction = 'start' | 'hold' | 'complete' | 'cancel';

export interface KittingOrder {
  id: string;
  orderNumber: string;
  orderType: KittingOrderType;
  orderDate: string;
  kitNumber: string | null;
  kitName: string | null;
  quantityOrdered: number;
  quantityDone: number;
  handledBy: string | null;
  warehouse: string | null;
  reason: string | null;
  status: string;
  priority: string;
  startDate: string | null;
  completionDate: string | null;
  expectedDate: string | null;
  /** The posted stock entry that moved the order's stock when it completed. */
  stockEntryId: string | null;
}

export interface KittingOrderInput {
  kitNumber: string;
  kitName: string;
  quantityOrdered: number;
  handledBy?: string;
  warehouse?: string;
  reason?: string;
  priority?: string;
  expectedDate?: string;
}

const BASE = '/inventory/kitting';

/** Kit definitions and assembly / disassembly orders (backend: inventory/kitting). */
export const kittingService = {
  async kits(): Promise<Kit[]> {
    const { data } = await apiClient.get<Kit[]>(`${BASE}/kits`);
    return data ?? [];
  },
  async createKit(input: KitInput): Promise<Kit> {
    const { data } = await apiClient.post<Kit>(`${BASE}/kits`, input);
    return data;
  },
  async updateKit(id: string, input: KitInput): Promise<Kit> {
    const { data } = await apiClient.put<Kit>(`${BASE}/kits/${id}`, input);
    return data;
  },
  async orders(type: KittingOrderType): Promise<KittingOrder[]> {
    const { data } = await apiClient.get<KittingOrder[]>(`${BASE}/${type}`);
    return data ?? [];
  },
  async createOrder(type: KittingOrderType, input: KittingOrderInput): Promise<KittingOrder> {
    const { data } = await apiClient.post<KittingOrder>(`${BASE}/${type}`, input);
    return data;
  },
  async transition(id: string, action: KittingAction, quantityDone?: number): Promise<KittingOrder> {
    const { data } = await apiClient.post<KittingOrder>(`${BASE}/orders/${id}/transition`, {
      action,
      quantityDone,
    });
    return data;
  },
};
