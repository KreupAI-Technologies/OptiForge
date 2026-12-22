import apiClient from '@/lib/api-client';

// ==================== TypeScript Interfaces ====================

export type GRStatus = 'Pending' | 'Quality Check' | 'Passed' | 'Partially Passed' | 'Failed' | 'Posted to Inventory' | 'Returned';
export type QualityCheckResult = 'Passed' | 'Failed' | 'Conditional Pass';

export interface GoodsReceiptItem {
  id: string;
  poItemId: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  description?: string;
  orderedQuantity: number;
  receivedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  unit: string;
  unitPrice: number;
  totalAmount: number;
  batchNumber?: string;
  serialNumbers?: string[];
  expiryDate?: string;
  warehouseId: string;
  warehouseName: string;
  locationId?: string;
  locationName?: string;
  qualityCheckStatus?: QualityCheckResult;
  qualityCheckDate?: string;
  qualityCheckBy?: string;
  qualityCheckNotes?: string;
}

export interface GoodsReceipt {
  id: string;
  grNumber: string;
  poId: string;
  poNumber: string;
  vendorId: string;
  vendorCode: string;
  vendorName: string;
  receiptDate: string;
  deliveryNoteNumber?: string;
  deliveryDate: string;
  status: GRStatus;
  warehouseId: string;
  warehouseName: string;
  items: GoodsReceiptItem[];
  totalItems: number;
  totalQuantityOrdered: number;
  totalQuantityReceived: number;
  totalQuantityAccepted: number;
  totalQuantityRejected: number;
  totalAmount: number;
  notes?: string;
  receivedBy: string;
  receivedByName: string;
  qualityInspector?: string;
  qualityInspectorName?: string;
  postedToInventoryAt?: string;
  postedBy?: string;
  postedByName?: string;
  attachments?: {
    id: string;
    fileName: string;
    fileType: string;
    fileUrl: string;
    uploadedAt: string;
  }[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateGoodsReceiptDto {
  poId: string;
  warehouseName?: string;
  deliveryNoteNumber?: string;
  deliveryDate: string;
  warehouseId: string;
  notes?: string;
  items: {
    poItemId: string;
    receivedQuantity: number;
    batchNumber?: string;
    serialNumbers?: string[];
    expiryDate?: string;
    locationId?: string;
  }[];
}

export interface UpdateGoodsReceiptDto {
  deliveryNoteNumber?: string;
  notes?: string;
  items?: {
    id: string;
    receivedQuantity?: number;
    batchNumber?: string;
    serialNumbers?: string[];
    expiryDate?: string;
    locationId?: string;
  }[];
}

export interface QualityCheckDto {
  items: {
    itemId: string;
    result: QualityCheckResult;
    acceptedQuantity: number;
    rejectedQuantity: number;
    notes?: string;
  }[];
  overallNotes?: string;
}

export interface GoodsReceiptFilters {
  status?: GRStatus;
  vendorId?: string;
  warehouseId?: string;
  poNumber?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  page?: number;
  limit?: number;
}

// ==================== Backend mapping ====================
// Backend: procurement/controllers/goods-receipt.controller.ts (/procurement/goods-receipts).

interface BackendGRNItem {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  description?: string;
  unit: string;
  orderedQuantity: number;
  receivedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  unitPrice: number;
  batchNumber?: string;
  status: string;
  qualityCheckNotes?: string;
  rejectionReason?: string;
  isReturnedToVendor: boolean;
  purchaseReturnNumber?: string;
}

interface BackendGRN {
  id: string;
  grnNumber: string;
  grnDate: string;
  status: string;
  vendorId?: string;
  vendorCode?: string;
  vendorName: string;
  purchaseOrderId?: string;
  poNumber?: string;
  warehouseId?: string;
  warehouseName: string;
  deliveryNoteNumber?: string;
  receivedByName?: string;
  totalReceivedAmount: number;
  qualityCheckCompleted?: boolean;
  isPostedToInventory: boolean;
  items?: BackendGRNItem[];
  createdAt: string;
}

const STATUS: Record<string, GRStatus> = {
  Draft: 'Pending',
  Submitted: 'Pending',
  'Quality Check Pending': 'Quality Check',
  'Quality Check Passed': 'Passed',
  Accepted: 'Passed',
  'Partially Accepted': 'Partially Passed',
  'Quality Check Failed': 'Failed',
  Rejected: 'Failed',
  Posted: 'Posted to Inventory',
  Cancelled: 'Failed',
};

const LINE_RESULT: Record<string, QualityCheckResult | undefined> = {
  Accepted: 'Passed',
  'Partially Accepted': 'Conditional Pass',
  Rejected: 'Failed',
  Returned: 'Failed',
};

function toGoodsReceipt(raw: BackendGRN): GoodsReceipt {
  const items = (raw.items ?? []).map<GoodsReceiptItem>((i) => ({
    id: i.id,
    poItemId: '',
    itemId: i.itemId,
    itemCode: i.itemCode,
    itemName: i.itemName,
    description: i.description,
    orderedQuantity: i.orderedQuantity,
    receivedQuantity: i.receivedQuantity,
    acceptedQuantity: i.acceptedQuantity,
    rejectedQuantity: i.rejectedQuantity,
    unit: i.unit,
    unitPrice: i.unitPrice,
    totalAmount: i.receivedQuantity * i.unitPrice,
    batchNumber: i.batchNumber,
    warehouseId: raw.warehouseId ?? '',
    warehouseName: raw.warehouseName,
    qualityCheckStatus: LINE_RESULT[i.status],
    qualityCheckNotes: i.rejectionReason || i.qualityCheckNotes,
  }));
  const sum = (f: (i: GoodsReceiptItem) => number) => items.reduce((s, i) => s + f(i), 0);
  const allReturned =
    items.length > 0 &&
    items.every((i, idx) => i.acceptedQuantity === 0 && (raw.items ?? [])[idx]?.isReturnedToVendor);
  const day = (v?: string) => (v ? String(v).slice(0, 10) : '');
  return {
    id: raw.id,
    grNumber: raw.grnNumber,
    poId: raw.purchaseOrderId ?? '',
    poNumber: raw.poNumber ?? '',
    vendorId: raw.vendorId ?? '',
    vendorCode: raw.vendorCode ?? '',
    vendorName: raw.vendorName,
    receiptDate: day(raw.grnDate),
    deliveryNoteNumber: raw.deliveryNoteNumber,
    deliveryDate: day(raw.grnDate),
    status: allReturned ? 'Returned' : STATUS[raw.status] ?? 'Pending',
    warehouseId: raw.warehouseId ?? '',
    warehouseName: raw.warehouseName,
    items,
    totalItems: items.length,
    totalQuantityOrdered: sum((i) => i.orderedQuantity),
    totalQuantityReceived: sum((i) => i.receivedQuantity),
    totalQuantityAccepted: sum((i) => i.acceptedQuantity),
    totalQuantityRejected: sum((i) => i.rejectedQuantity),
    totalAmount: Number(raw.totalReceivedAmount ?? 0),
    receivedBy: raw.receivedByName ?? '',
    receivedByName: raw.receivedByName ?? '',
    createdAt: raw.createdAt,
    updatedAt: raw.createdAt,
  };
}

async function call<T>(request: Promise<{ data: T }>): Promise<T> {
  try {
    return (await request).data;
  } catch (err: unknown) {
    const e = err as { response?: { data?: { message?: string | string[] } }; message?: string };
    const msg = e.response?.data?.message;
    throw new Error(Array.isArray(msg) ? msg.join(', ') : msg || e.message || 'Request failed');
  }
}

// ==================== Service Class ====================

class GoodsReceiptService {
  async getAllGoodsReceipts(filters?: GoodsReceiptFilters): Promise<{ data: GoodsReceipt[]; total: number }> {
    const rows = await call<BackendGRN[]>(apiClient.get('/procurement/goods-receipts'));
    let data = rows.map(toGoodsReceipt);
    if (filters?.status) data = data.filter((g) => g.status === filters.status);
    if (filters?.vendorId) data = data.filter((g) => g.vendorId === filters.vendorId);
    if (filters?.warehouseId) data = data.filter((g) => g.warehouseId === filters.warehouseId);
    if (filters?.poNumber) data = data.filter((g) => g.poNumber === filters.poNumber);
    if (filters?.fromDate) data = data.filter((g) => g.receiptDate >= filters.fromDate!);
    if (filters?.toDate) data = data.filter((g) => g.receiptDate <= filters.toDate!);
    if (filters?.search) {
      const q = (filters.search ?? '').toLowerCase();
      data = data.filter((g) =>
        [g.grNumber, g.poNumber, g.vendorName, g.deliveryNoteNumber ?? ''].some((v) => v.toLowerCase().includes(q)),
      );
    }
    return { data, total: data.length };
  }

  async getGoodsReceiptById(id: string): Promise<GoodsReceipt> {
    return toGoodsReceipt(await call<BackendGRN>(apiClient.get(`/procurement/goods-receipts/${id}`)));
  }

  async getPendingReceipts(): Promise<GoodsReceipt[]> {
    const { data } = await this.getAllGoodsReceipts();
    return data.filter((g) => ['Pending', 'Quality Check', 'Passed', 'Partially Passed'].includes(g.status));
  }

  /** Receive goods against an approved purchase order. */
  async createGoodsReceipt(data: CreateGoodsReceiptDto): Promise<GoodsReceipt> {
    const raw = await call<BackendGRN>(
      apiClient.post('/procurement/goods-receipts/from-po', {
        purchaseOrderId: data.poId,
        deliveryNoteNumber: data.deliveryNoteNumber,
        deliveryDate: data.deliveryDate || undefined,
        warehouseId: data.warehouseId,
        warehouseName: data.warehouseName,
        notes: data.notes,
        items: data.items.map((i) => ({
          poItemId: i.poItemId,
          receivedQuantity: i.receivedQuantity,
          batchNumber: i.batchNumber,
        })),
      }),
    );
    return toGoodsReceipt(raw);
  }

  /** Corrections before inspection (delivery note, notes, batch numbers). */
  async updateGoodsReceipt(id: string, data: UpdateGoodsReceiptDto): Promise<GoodsReceipt> {
    return toGoodsReceipt(
      await call<BackendGRN>(
        apiClient.put(`/procurement/goods-receipts/${id}`, {
          deliveryNoteNumber: data.deliveryNoteNumber,
          notes: data.notes,
          items: data.items?.map((i) => ({ id: i.id, receivedQuantity: i.receivedQuantity, batchNumber: i.batchNumber })),
        }),
      ),
    );
  }

  /** Record inspection: accepted and rejected quantity for every line. */
  async qualityCheck(id: string, data: QualityCheckDto): Promise<GoodsReceipt> {
    return toGoodsReceipt(
      await call<BackendGRN>(
        apiClient.post(`/procurement/goods-receipts/${id}/quality-check`, {
          items: data.items.map((i) => ({
            itemId: i.itemId,
            result: i.result,
            acceptedQuantity: i.acceptedQuantity,
            rejectedQuantity: i.rejectedQuantity,
            notes: i.notes,
            rejectionReason: i.rejectedQuantity > 0 ? i.notes : undefined,
          })),
          overallNotes: data.overallNotes,
        }),
      ),
    );
  }

  /** Accept every received line in full. */
  async acceptAll(id: string, notes?: string): Promise<GoodsReceipt> {
    const grn = await this.getGoodsReceiptById(id);
    return this.qualityCheck(id, {
      items: grn.items.map((i) => ({ itemId: i.id, result: 'Passed', acceptedQuantity: i.receivedQuantity, rejectedQuantity: 0 })),
      overallNotes: notes,
    });
  }

  /** Reject every received line in full. */
  async rejectAll(id: string, reason: string): Promise<GoodsReceipt> {
    const grn = await this.getGoodsReceiptById(id);
    return this.qualityCheck(id, {
      items: grn.items.map((i) => ({ itemId: i.id, result: 'Failed', acceptedQuantity: 0, rejectedQuantity: i.receivedQuantity, notes: reason })),
      overallNotes: reason,
    });
  }

  async postToInventory(id: string): Promise<GoodsReceipt> {
    return toGoodsReceipt(await call<BackendGRN>(apiClient.post(`/procurement/goods-receipts/${id}/post-to-inventory`, {})));
  }

  /** Put the rejected goods on a draft purchase return to the vendor. */
  async returnToVendor(id: string, reason: string): Promise<GoodsReceipt> {
    return toGoodsReceipt(await call<BackendGRN>(apiClient.post(`/procurement/goods-receipts/${id}/return`, { reason })));
  }

  async getReceiptsByPO(poId: string): Promise<GoodsReceipt[]> {
    const { data } = await this.getAllGoodsReceipts();
    return data.filter((g) => g.poId === poId);
  }

  async getReceiptStats(): Promise<{
    totalReceipts: number;
    pendingCount: number;
    qualityCheckCount: number;
    postedCount: number;
    failedCount: number;
  }> {
    const { data } = await this.getAllGoodsReceipts();
    return {
      totalReceipts: data.length,
      pendingCount: data.filter((g) => g.status === 'Pending').length,
      qualityCheckCount: data.filter((g) => g.status === 'Quality Check').length,
      postedCount: data.filter((g) => g.status === 'Posted to Inventory').length,
      failedCount: data.filter((g) => ['Failed', 'Returned'].includes(g.status)).length,
    };
  }
}

export const goodsReceiptService = new GoodsReceiptService();
