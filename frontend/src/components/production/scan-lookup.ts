import apiClient from '@/lib/api-client';
import type { ScanLookupResult, ScannedItem, WIPStatus } from '@/components/industry4/BarcodeScanner';

type Row = Record<string, any>;

const WIP_STATUS: Record<string, WIPStatus['status']> = {
  'In Progress': 'in-progress',
  Completed: 'completed',
  Closed: 'completed',
  'On Hold': 'on-hold',
};

/** Work order (GET production/work-order/by-number/:n) -> scanner result. */
export function workOrderScan(wo: Row, barcode: string): ScanLookupResult {
  const status = WIP_STATUS[wo.status] ?? 'pending';
  const item: ScannedItem = {
    id: wo.id,
    barcode,
    type: 'work-order',
    name: `Work Order ${wo.workOrderNumber}`,
    description: [wo.itemCode, wo.itemName].filter(Boolean).join(' - ') || undefined,
    status: wo.status,
    quantity: Number(wo.plannedQuantity) || 0,
    location: wo.workCenterCode ?? undefined,
    workOrder: wo.workOrderNumber,
    timestamp: new Date().toISOString(),
  };
  const wipStatus: WIPStatus = {
    workOrderId: wo.id,
    workOrderName: wo.workOrderNumber,
    partNumber: wo.itemCode ?? '',
    partName: wo.itemName ?? '',
    currentOperation: wo.workCenterCode ?? '—',
    quantity: Number(wo.plannedQuantity) || 0,
    completedQty: Number(wo.producedQuantity) || 0,
    location: wo.workCenterCode ?? '',
    startTime: wo.actualStartDate ? String(wo.actualStartDate) : '',
    status,
  };
  const cancelled = wo.status === 'Cancelled' || wo.status === 'Draft';
  return {
    result: cancelled ? 'warning' : 'success',
    item,
    wipStatus,
    message: cancelled ? `Work order is ${wo.status}` : `Work order ${wo.workOrderNumber} (${wo.status})`,
  };
}

/** Item master row -> scanner result when the code is its item code, barcode or SKU. */
export function itemScan(rows: Row[], barcode: string): ScanLookupResult | null {
  const key = barcode.trim().toLowerCase();
  const hit = rows.find((r) => [r.itemCode, r.barcode, r.sku].some((v) => v && String(v).toLowerCase() === key));
  if (!hit) return null;
  return {
    result: 'success',
    item: {
      id: hit.id,
      barcode,
      type: 'part',
      name: hit.itemName ?? hit.itemCode,
      description: hit.itemCode,
      status: hit.status,
      quantity: hit.currentStock !== undefined ? Number(hit.currentStock) : undefined,
      timestamp: new Date().toISOString(),
    },
    wipStatus: null,
    message: `Item ${hit.itemCode}`,
  };
}

const notFound = (barcode: string): ScanLookupResult => ({
  result: 'not-found',
  item: null,
  wipStatus: null,
  message: `No work order or item matches "${barcode}"`,
});

/** Resolve a scanned code: work order number first, then item code / barcode / SKU. */
export async function lookupBarcode(barcode: string): Promise<ScanLookupResult> {
  const code = barcode.trim();
  if (!code) return notFound(barcode);
  try {
    const { data } = await apiClient.get(`/production/work-order/by-number/${encodeURIComponent(code)}`);
    if (data?.id) return workOrderScan(data, code);
  } catch (e: any) {
    if (e?.response?.status !== 404) throw e;
  }
  const { data } = await apiClient.get('/core/items', { params: { search: code } });
  const rows: Row[] = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : Array.isArray(data?.items) ? data.items : [];
  return itemScan(rows, code) ?? notFound(code);
}
