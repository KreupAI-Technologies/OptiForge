import { sessionFetch } from '@/lib/session';
import { apiClient } from './api/client';
import { config } from '@/lib/config';

// Base API URL for raw (blob) downloads that bypass the JSON apiClient.
const API_BASE_URL =
    process.env.NEXT_PUBLIC_API_URL ?? config.apiUrl ?? 'http://localhost:3001/api/v1';

export interface BarcodeImportRow {
    serialNumber?: string;
    barcode?: string;
    barcodeType?: string;
    itemId?: string;
    itemCode?: string;
    itemName?: string;
    warehouseId?: string;
    warehouseName?: string;
    locationId?: string;
    locationName?: string;
    batchNumber?: string;
}

export interface BarcodeImportResult {
    total: number;
    created: number;
    updated: number;
    skipped: number;
    errors: { row: number; reason: string }[];
}

export interface StockBalance {
    id: string;
    itemId: string;
    itemCode: string;
    itemName: string;
    itemCategory?: string | null;
    warehouseId: string;
    warehouseName: string;
    locationId?: string;
    locationName?: string;
    availableQuantity: number;
    reservedQuantity: number;
    freeQuantity: number;
    uom: string;
    stockValue: number;
    reorderLevel: number;
    reorderQuantity: number;
    belowReorderLevel: boolean;
    lastUpdated: string;
}

export interface AdjustmentReason {
    id: string;
    code: string;
    name: string;
    description?: string;
    reasonType: 'Positive' | 'Negative' | 'Both';
    status: 'Active' | 'Inactive';
    requiresApproval: boolean;
    approvalThreshold?: number | string | null;
    sortOrder: number;
    icon?: string;
    color?: string;
    createdBy?: string;
    createdAt: string;
    updatedAt: string;
}

export interface RealTimeBalance {
    itemId: string;
    warehouseId: string;
    totalAvailable: number;
    totalReserved: number;
    totalFree: number;
    locations: {
        locationId: string;
        locationName: string;
        available: number;
        reserved: number;
        free: number;
    }[];
}

export interface AgingReport {
    reportDate: string;
    warehouseId?: string;
    agingBuckets: {
        range: string;
        count: number;
        value: number;
    }[];
}

export interface ABCAnalysisItem {
    itemId: string;
    itemCode: string;
    itemName: string;
    value: number;
    quantity: number;
    cumulativePercentage: number;
    class: 'A' | 'B' | 'C';
}

/** Items ranked by stock value: A = first 80% of value, B the next 15%, C the rest. */
export interface ABCAnalysis {
    reportDate: string;
    warehouseId?: string;
    totalValue?: number;
    aClass: { count: number; value: number; percentage: number };
    bClass: { count: number; value: number; percentage: number };
    cClass: { count: number; value: number; percentage: number };
    items?: ABCAnalysisItem[];
}

export interface ValuationReport {
    reportDate: string;
    warehouseId?: string;
    totalValue: number;
    itemCount: number;
    byCategory: any[];
}

export interface ReorderAnalysis {
    reportDate: string;
    warehouseId?: string;
    itemsBelowReorder: {
        itemId: string;
        itemCode: string;
        itemName: string;
        currentQuantity: number;
        reorderLevel: number;
        reorderQuantity: number;
        shortage: number;
    }[];
}

export interface CycleCountSummary {
    id: string;
    countNumber: string;
    title?: string;
    warehouse: string;
    warehouseId?: string | null;
    zone: string;
    countType: 'ABC' | 'Random' | 'Full' | 'Spot';
    scheduledDate: string;
    assignedTo: string;
    itemsToCount: number;
    itemsCounted: number;
    variancesFound: number;
    status: 'scheduled' | 'in-progress' | 'completed' | 'reconciled';
    accuracy: number;
}

export interface MovementSummary {
    from: string;
    to: string;
    warehouses: Array<{
        warehouseId: string; warehouse: string; opening: number; receipts: number; issues: number;
        transfersIn: number; transfersOut: number; net: number; closing: number;
    }>;
    totals: { opening: number; receipts: number; issues: number; transfers: number; net: number; closing: number };
    receiptsByType: Array<{ entryType: string; quantity: number }>;
    issuesByType: Array<{ entryType: string; quantity: number }>;
    topItems: Array<{ itemId: string; itemCode: string; itemName: string; movements: number; quantity: number }>;
}

export interface StockEntryImpact {
    itemId: string; itemCode: string; itemName: string; warehouseId: string; warehouse: string;
    direction: 'in' | 'out'; quantity: number; before: number; after: number;
}

export interface StockLedgerRow {
    at: string;
    entryId: string;
    entryNumber: string;
    entryType: string;
    warehouseId: string;
    location: string | null;
    direction: 'in' | 'out';
    quantity: number;
    rate: number;
    value: number;
    reference: string | null;
    party: string | null;
    postedBy: string | null;
    remarks: string | null;
    transfer: boolean;
    inQty: number;
    outQty: number;
    balanceAfter: number;
}

export interface StockItemInsights {
    balance: Record<string, any> & {
        itemCode: string; itemName: string; warehouseName: string; uom: string; currency: string; valuationMethod: string;
    };
    ledger: { summary: { openingBalance: number; totalIn: number; totalOut: number; closingBalance: number }; rows: StockLedgerRow[] };
    locations: Array<{
        id: string; warehouseId: string; warehouseName: string; locationName: string | null; batchNumber: string | null;
        quantity: number; available: number; lastCycleCountDate: string | null; current: boolean;
    }>;
    analytics: {
        consumedLast365: number;
        consumedLast90: number;
        averageDailyUsage: number;
        averageStock: number;
        turnover: number | null;
        daysOfCover: number | null;
        daysToReorder: number | null;
        projectedStockOut: string | null;
        monthly: Array<{ month: string; received: number; issued: number }>;
        receiptRates: { receipts: number; min: number; max: number; latest: number; average: number | null } | null;
        stockValue: number;
        recentReceipts: Omit<StockLedgerRow, 'inQty' | 'outQty' | 'balanceAfter'>[];
    };
}

export interface WarehouseZoneRow {
    zone: string;
    locations: number;
    occupiedLocations: number;
    aisles: number;
    capacity: number;
    utilized: number;
    itemsStored: number;
    utilizationPercentage: number;
}

export interface WarehouseInsights {
    layout: { zones: number; aisles: number; racks: number; bins: number; locations: number; occupiedLocations: number };
    capacity: { storageCapacity: number; locationCapacity: number; quantityInBins: number; quantityOnHand: number; utilizationPercentage: number };
    zones: WarehouseZoneRow[];
    stock: {
        items: number;
        quantity: number;
        value: number;
        byCategory: { category: string; itemCount: number; totalQuantity: number; totalValue: number; percentage: number }[];
    };
    movement: {
        receiptsLast30: number;
        issuesLast30: number;
        entriesLast30: number;
        consumedLast365: number;
        averageStock: number;
        turnover: number | null;
        daysOfCover: number | null;
        monthly: { month: string; received: number; issued: number }[];
    };
    activity: { at: string; entryId: string; entryNumber: string; entryType: string; inQty: number; outQty: number; lines: number; postedBy: string | null; transfer: boolean }[];
    attention: { severity: 'critical' | 'warning' | 'info'; title: string; detail: string }[];
}

export interface AutoReplenishmentRunLine {
    itemId: string;
    itemCode: string;
    itemName: string;
    quantity: number;
    uom?: string;
    totalCost?: number;
    action: 'raised' | 'submitted' | 'skipped' | 'failed';
    prId?: string;
    prNumber?: string;
    reason: string;
}

export interface AutoReplenishmentRun {
    id: string;
    configId: string;
    configName: string;
    trigger: 'schedule' | 'low-stock' | 'manual';
    ranAt: string;
    raised: number;
    submitted: number;
    skipped: number;
    failed: number;
    lines: AutoReplenishmentRunLine[];
}

class InventoryService {
    async getStockBalances(filters?: { itemId?: string; warehouseId?: string; locationId?: string }): Promise<StockBalance[]> {
        const params = new URLSearchParams();
        if (filters?.itemId) params.append('itemId', filters.itemId);
        if (filters?.warehouseId) params.append('warehouseId', filters.warehouseId);
        if (filters?.locationId) params.append('locationId', filters.locationId);

        const response = await apiClient.get<StockBalance[]>(`/inventory/stock-balances?${params.toString()}`);
        return response.data || [];
    }

    async getRealTimeBalance(itemId: string, warehouseId: string): Promise<RealTimeBalance> {
        const params = new URLSearchParams({ itemId, warehouseId });
        const response = await apiClient.get<RealTimeBalance>(`/inventory/stock-balances/real-time?${params.toString()}`);
        return response.data;
    }

    async getAgingReport(warehouseId?: string): Promise<AgingReport> {
        const params = new URLSearchParams();
        if (warehouseId) params.append('warehouseId', warehouseId);
        const response = await apiClient.get<AgingReport>(`/inventory/stock-balances/aging-report?${params.toString()}`);
        return response.data;
    }

    async getABCAnalysis(warehouseId?: string): Promise<ABCAnalysis> {
        const params = new URLSearchParams();
        if (warehouseId) params.append('warehouseId', warehouseId);
        const response = await apiClient.get<ABCAnalysis>(`/inventory/stock-balances/abc-analysis?${params.toString()}`);
        return response.data;
    }

    async getValuationReport(warehouseId?: string, asOfDate?: string): Promise<ValuationReport> {
        const params = new URLSearchParams();
        if (warehouseId) params.append('warehouseId', warehouseId);
        if (asOfDate) params.append('asOfDate', asOfDate);
        const response = await apiClient.get<ValuationReport>(`/inventory/stock-balances/valuation-report?${params.toString()}`);
        return response.data;
    }

    async getReorderAnalysis(warehouseId?: string): Promise<ReorderAnalysis> {
        const params = new URLSearchParams();
        if (warehouseId) params.append('warehouseId', warehouseId);
        const response = await apiClient.get<ReorderAnalysis>(`/inventory/stock-balances/reorder-analysis?${params.toString()}`);
        return response.data;
    }

    async getReorderSuggestions(): Promise<any[]> {
        const response = await apiClient.get<any[]>('/inventory/reorder/suggestions');
        return response.data;
    }

    async approveReorderSuggestion(id: string, approvedBy: string, quantity?: number): Promise<any> {
        const response = await apiClient.post<any>(`/inventory/reorder/suggestions/${id}/approve`, { approvedBy, quantity });
        return response.data;
    }

    /** Items already on an open replenishment requisition. */
    async getOpenReplenishment(): Promise<Array<{ itemId: string; prId: string; prNumber: string; status: string; quantity: number }>> {
        const response = await apiClient.get<any[]>('/inventory/reorder/open-requisitions');
        return this.unwrapArray(response);
    }

    /**
     * Raises a draft replenishment requisition for an item (suggestion id =
     * item id), or returns the one already open for it (created = false).
     */
    async createPurchaseRequisition(
        itemId: string,
        quantity?: number,
        extra: { priority?: string; requiredBy?: string; notes?: string } = {},
    ): Promise<{ prId: string; prNumber: string; created: boolean; quantity: number }> {
        const body: Record<string, unknown> = { ...extra };
        if (quantity) body.quantity = quantity;
        for (const k of Object.keys(body)) if (body[k] === '' || body[k] === undefined) delete body[k];
        const response = await apiClient.post<any>(`/inventory/reorder/suggestions/${itemId}/create-pr`, body);
        return (response as any)?.data ?? response;
    }

    // Raw ORM-shaped list endpoints. Callers apply their own defensive mapping.
    // These NestJS routes return a bare JSON array (no { data } envelope), so we
    // unwrap defensively: accept either the array itself or a { data } wrapper.
    private unwrapArray(response: any): any[] {
        if (Array.isArray(response)) return response;
        if (response && Array.isArray(response.data)) return response.data;
        return [];
    }

    async getStockLocations(warehouseId?: string): Promise<any[]> {
        const path = warehouseId
            ? `/inventory/stock-locations/warehouse/${warehouseId}`
            : '/inventory/stock-locations';
        const response = await apiClient.get<any[]>(path);
        return this.unwrapArray(response);
    }

    async getWarehouses(): Promise<any[]> {
        const response = await apiClient.get<any[]>('/inventory/warehouses');
        return this.unwrapArray(response);
    }

    async getStockEntries(): Promise<any[]> {
        const response = await apiClient.get<any[]>('/inventory/stock-entries');
        return this.unwrapArray(response);
    }

    async getStockEntry(id: string): Promise<any> {
        const response = await apiClient.get<any>(`/inventory/stock-entries/${id}`);
        return (response as any)?.data ?? response;
    }

    async getReorderItemAnalysis(): Promise<any[]> {
        const response = await apiClient.get<any[]>('/inventory/reorder/analysis');
        return this.unwrapArray(response);
    }

    async getCapacityUtilization(): Promise<any[]> {
        const response = await apiClient.get<any[]>('/inventory/warehouses/capacity-utilization');
        return this.unwrapArray(response);
    }

    async getWarehouse(id: string): Promise<any> {
        const response = await apiClient.get<any>(`/inventory/warehouses/${id}`);
        return (response as any)?.data ?? response;
    }

    async updateWarehouse(id: string, data: any): Promise<any> {
        const response = await apiClient.put<any>(`/inventory/warehouses/${id}`, data);
        return (response as any)?.data ?? response;
    }

    async getWarehouseLocations(id: string): Promise<any[]> {
        const response = await apiClient.get<any[]>(`/inventory/warehouses/${id}/locations`);
        return this.unwrapArray(response);
    }

    async getWarehouseInsights(id: string): Promise<WarehouseInsights> {
        const response = await apiClient.get<WarehouseInsights>(`/inventory/warehouses/${id}/insights`);
        return ((response as any)?.data ?? response) as WarehouseInsights;
    }

    async getWarehouseStockSummary(id: string): Promise<any> {
        const response = await apiClient.get<any>(`/inventory/warehouses/${id}/stock-summary`);
        return (response as any)?.data ?? response;
    }

    async getStockTransfers(): Promise<any[]> {
        const response = await apiClient.get<any[]>('/inventory/stock-transfers');
        return this.unwrapArray(response);
    }

    async getStockAdjustments(): Promise<any[]> {
        const response = await apiClient.get<any[]>('/inventory/stock-adjustments');
        return this.unwrapArray(response);
    }

    async deleteStockAdjustment(id: string): Promise<void> {
        await apiClient.delete(`/inventory/stock-adjustments/${id}`);
    }

    async submitStockAdjustment(id: string): Promise<any> {
        const response = await apiClient.post<any>(`/inventory/stock-adjustments/${id}/submit`, {});
        return (response as any)?.data ?? response;
    }

    async approveStockAdjustment(id: string): Promise<any> {
        const response = await apiClient.post<any>(`/inventory/stock-adjustments/${id}/approve`, {});
        return (response as any)?.data ?? response;
    }

    async rejectStockAdjustment(id: string, reason?: string): Promise<any> {
        const response = await apiClient.post<any>(`/inventory/stock-adjustments/${id}/reject`, {
            reason,
        });
        return (response as any)?.data ?? response;
    }

    async postStockAdjustment(id: string): Promise<any> {
        const response = await apiClient.post<any>(`/inventory/stock-adjustments/${id}/post`, {});
        return (response as any)?.data ?? response;
    }

    async getStockAdjustment(id: string): Promise<any> {
        const response = await apiClient.get<any>(`/inventory/stock-adjustments/${id}`);
        return (response as any)?.data ?? response;
    }

    async getSerialNumbers(): Promise<any[]> {
        const response = await apiClient.get<any[]>('/inventory/serial-numbers');
        return this.unwrapArray(response);
    }

    async updateSerialNumber(
        id: string,
        data: { status?: string; warrantyEndDate?: string; remarks?: string },
    ): Promise<any> {
        const response = await apiClient.put<any>(`/inventory/serial-numbers/${id}`, data);
        return response.data;
    }

    async getBatchNumbers(): Promise<any[]> {
        const response = await apiClient.get<any[]>('/inventory/batch-numbers');
        return this.unwrapArray(response);
    }

    async getExpiringBatches(): Promise<any[]> {
        const response = await apiClient.get<any[]>('/inventory/batch-numbers/expiring-soon');
        return this.unwrapArray(response);
    }

    /** Balance row + its warehouse ledger, the item's other balances and movement analytics. */
    async getStockBalanceInsights(id: string): Promise<StockItemInsights> {
        const response = await apiClient.get<any>(`/inventory/stock-balances/${id}/insights`);
        return ((response as any)?.data ?? response) as StockItemInsights;
    }

    async getStockBalance(id: string): Promise<any> {
        const response = await apiClient.get<any>(`/inventory/stock-balances/${id}`);
        const data = (response as any)?.data ?? response;
        return data ?? null;
    }

    /**
     * Stock of one item, by the id of a stock balance or of the item itself
     * (reports link with the item id). By item id, quantities are totals over
     * its balances and the other fields come from the largest one.
     */
    async getItemStock(id: string): Promise<any> {
        const rows = (await this.getStockBalances({ itemId: id })) as any[];
        if (!Array.isArray(rows) || rows.length === 0) return this.getStockBalance(id);
        const sum = (key: string) => rows.reduce((t, r) => t + (Number(r?.[key]) || 0), 0);
        const largest = [...rows].sort((a, b) => (Number(b.totalQuantity) || 0) - (Number(a.totalQuantity) || 0))[0];
        return {
            ...largest,
            availableQuantity: sum('availableQuantity'),
            reservedQuantity: sum('reservedQuantity'),
            freeQuantity: sum('freeQuantity'),
            totalQuantity: sum('totalQuantity'),
            stockValue: sum('stockValue'),
        };
    }

    /** Planning levels of an item (reorder level and quantity, safety and maximum stock). */
    async getItemPlanning(itemId: string): Promise<any> {
        const response = await apiClient.get<any>(`/core/items/${itemId}`);
        return (response as any)?.data ?? response;
    }

    async updateItemPlanning(itemId: string, levels: Record<string, number>): Promise<void> {
        await apiClient.put(`/core/items/${itemId}`, levels);
    }

    async getAdjustmentReasons(filters?: { status?: string; reasonType?: string; search?: string }): Promise<AdjustmentReason[]> {
        const params = new URLSearchParams();
        if (filters?.status) params.append('status', filters.status);
        if (filters?.reasonType) params.append('reasonType', filters.reasonType);
        if (filters?.search) params.append('search', filters.search);
        const response = await apiClient.get<AdjustmentReason[]>(`/inventory/adjustment-reasons?${params.toString()}`);
        return this.unwrapArray(response) as AdjustmentReason[];
    }

    async createAdjustmentReason(data: Partial<Pick<AdjustmentReason, 'code' | 'name' | 'description' | 'reasonType' | 'status' | 'requiresApproval'>>): Promise<AdjustmentReason> {
        const response = await apiClient.post<AdjustmentReason>('/inventory/adjustment-reasons', data);
        return response.data;
    }

    async updateAdjustmentReason(id: string, data: Partial<Pick<AdjustmentReason, 'code' | 'name' | 'description' | 'reasonType' | 'status' | 'requiresApproval'>>): Promise<AdjustmentReason> {
        const response = await apiClient.put<AdjustmentReason>(`/inventory/adjustment-reasons/${id}`, data);
        return response.data;
    }

    async deleteAdjustmentReason(id: string): Promise<void> {
        await apiClient.delete(`/inventory/adjustment-reasons/${id}`);
    }

    async getCycleCounts(filters?: { status?: string; search?: string; warehouseId?: string }): Promise<CycleCountSummary[]> {
        const params = new URLSearchParams();
        if (filters?.status && filters.status !== 'all') params.append('status', filters.status);
        if (filters?.search) params.append('search', filters.search);
        if (filters?.warehouseId) params.append('warehouseId', filters.warehouseId);
        const response = await apiClient.get<CycleCountSummary[]>(`/inventory/cycle-counts?${params.toString()}`);
        return this.unwrapArray(response) as CycleCountSummary[];
    }

    async getCycleCount(id: string): Promise<any> {
        const response = await apiClient.get<any>(`/inventory/cycle-counts/${id}`);
        return (response as any)?.data ?? response;
    }

    async createCycleCount(body: {
        title: string;
        scheduledDate: string;
        warehouseId: string;
        warehouseName?: string;
        locationId?: string;
        abcClass?: string;
        itemGroups?: string[];
        assignedTo?: string;
        remarks?: string;
    }): Promise<any> {
        const response = await apiClient.post<any>(`/inventory/cycle-counts`, body);
        return (response as any)?.data ?? response;
    }

    async startCycleCount(id: string): Promise<any> {
        const response = await apiClient.post<any>(`/inventory/cycle-counts/${id}/start`, {});
        return (response as any)?.data ?? response;
    }

    async saveCycleCountItems(id: string, results: { itemId: string; actualQty: number }[]): Promise<any> {
        const response = await apiClient.put<any>(`/inventory/cycle-counts/${id}/items`, { results });
        return (response as any)?.data ?? response;
    }

    async completeCycleCount(id: string, results?: { itemId: string; actualQty: number }[]): Promise<any> {
        const response = await apiClient.post<any>(`/inventory/cycle-counts/${id}/complete`, { results: results ?? [] });
        return (response as any)?.data ?? response;
    }

    // ---- Derived analytics (GET /inventory/analytics/*) ----
    async getAgingItems(warehouseId?: string): Promise<any> {
        const params = new URLSearchParams();
        if (warehouseId) params.append('warehouseId', warehouseId);
        const response = await apiClient.get<any>(`/inventory/analytics/aging?${params.toString()}`);
        return (response as any)?.data ?? response;
    }

    async getDeadStock(warehouseId?: string): Promise<any> {
        const params = new URLSearchParams();
        if (warehouseId) params.append('warehouseId', warehouseId);
        const response = await apiClient.get<any>(`/inventory/analytics/dead-stock?${params.toString()}`);
        return (response as any)?.data ?? response;
    }

    async getVelocity(warehouseId?: string): Promise<any> {
        const params = new URLSearchParams();
        if (warehouseId) params.append('warehouseId', warehouseId);
        const response = await apiClient.get<any>(`/inventory/analytics/velocity?${params.toString()}`);
        return (response as any)?.data ?? response;
    }

    async getTurnover(warehouseId?: string): Promise<any> {
        const params = new URLSearchParams();
        if (warehouseId) params.append('warehouseId', warehouseId);
        const response = await apiClient.get<any>(`/inventory/analytics/turnover?${params.toString()}`);
        return (response as any)?.data ?? response;
    }

    async getCarryingCost(warehouseId?: string): Promise<any> {
        const params = new URLSearchParams();
        if (warehouseId) params.append('warehouseId', warehouseId);
        const response = await apiClient.get<any>(`/inventory/analytics/carrying-cost?${params.toString()}`);
        return (response as any)?.data ?? response;
    }

    async getOptimization(warehouseId?: string): Promise<any> {
        const params = new URLSearchParams();
        if (warehouseId) params.append('warehouseId', warehouseId);
        const response = await apiClient.get<any>(`/inventory/analytics/optimization?${params.toString()}`);
        return (response as any)?.data ?? response;
    }

    // ---- Stock entries create/update (Material Receipt/Issue), used by stock add/edit ----
    async createStockEntry(data: any): Promise<any> {
        const response = await apiClient.post<any>('/inventory/stock-entries', data);
        return (response as any)?.data ?? response;
    }

    async updateStockEntry(id: string, data: any): Promise<any> {
        const response = await apiClient.put<any>(`/inventory/stock-entries/${id}`, data);
        return (response as any)?.data ?? response;
    }

    async updateStockBalance(id: string, data: any): Promise<any> {
        const response = await apiClient.put<any>(`/inventory/stock-balances/${id}`, data);
        return (response as any)?.data ?? response;
    }

    // ---- Stock transfers ----
    async getStockTransfer(id: string): Promise<any> {
        const response = await apiClient.get<any>(`/inventory/stock-transfers/${id}`);
        return (response as any)?.data ?? response;
    }

    async createStockTransfer(data: any): Promise<any> {
        const response = await apiClient.post<any>('/inventory/stock-transfers', data);
        return (response as any)?.data ?? response;
    }

    async submitStockTransfer(id: string): Promise<any> {
        const response = await apiClient.post<any>(`/inventory/stock-transfers/${id}/submit`, {});
        return (response as any)?.data ?? response;
    }

    async approveStockTransfer(id: string): Promise<any> {
        const response = await apiClient.post<any>(`/inventory/stock-transfers/${id}/approve`, {});
        return (response as any)?.data ?? response;
    }

    async rejectStockTransfer(id: string, rejectionReason: string): Promise<any> {
        const response = await apiClient.post<any>(`/inventory/stock-transfers/${id}/reject`, { rejectionReason });
        return (response as any)?.data ?? response;
    }

    /** Dispatch with the carrier's details; blank ones are left out. */
    async dispatchStockTransfer(id: string, carriage: Record<string, string> = {}): Promise<any> {
        const filled = Object.fromEntries(Object.entries(carriage).filter(([, v]) => v.trim()));
        const response = await apiClient.post<any>(`/inventory/stock-transfers/${id}/dispatch`, filled);
        return (response as any)?.data ?? response;
    }

    async receiveStockTransfer(id: string, receiveData?: any): Promise<any> {
        const response = await apiClient.post<any>(`/inventory/stock-transfers/${id}/receive`, receiveData ?? {});
        return (response as any)?.data ?? response;
    }

    async cancelStockTransfer(id: string): Promise<any> {
        const response = await apiClient.post<any>(`/inventory/stock-transfers/${id}/cancel`, {});
        return (response as any)?.data ?? response;
    }

    // ---- Reorder parameters (optimization / rules) ----
    async updateReorderParameters(id: string, params: any): Promise<any> {
        const response = await apiClient.put<any>(`/inventory/reorder/items/${id}/parameters`, params);
        return (response as any)?.data ?? response;
    }

    async getReorderReport(): Promise<any> {
        const response = await apiClient.get<any>('/inventory/reorder/report');
        return (response as any)?.data ?? response;
    }

    // ---- Auto-replenishment configs ----
    async getReplenishmentConfigs(): Promise<any[]> {
        const response = await apiClient.get<any[]>('/inventory/replenishment/configs');
        return this.unwrapArray(response);
    }

    async createReplenishmentConfig(data: any): Promise<any> {
        const response = await apiClient.post<any>('/inventory/replenishment/configs', data);
        return (response as any)?.data ?? response;
    }

    async updateReplenishmentConfig(id: string, data: any): Promise<any> {
        const response = await apiClient.put<any>(`/inventory/replenishment/configs/${id}`, data);
        return (response as any)?.data ?? response;
    }

    async toggleReplenishmentConfig(id: string, enabled: boolean): Promise<any> {
        const response = await apiClient.patch<any>(`/inventory/replenishment/configs/${id}/toggle`, { enabled });
        return (response as any)?.data ?? response;
    }

    async deleteReplenishmentConfig(id: string): Promise<void> {
        await apiClient.delete(`/inventory/replenishment/configs/${id}`);
    }

    // ---- Reorder rules ----
    async getReorderRules(): Promise<any[]> {
        const response = await apiClient.get<any[]>('/inventory/replenishment/rules');
        return this.unwrapArray(response);
    }

    async createReorderRule(data: any): Promise<any> {
        const response = await apiClient.post<any>('/inventory/replenishment/rules', data);
        return (response as any)?.data ?? response;
    }

    async updateReorderRule(id: string, data: any): Promise<any> {
        const response = await apiClient.put<any>(`/inventory/replenishment/rules/${id}`, data);
        return (response as any)?.data ?? response;
    }

    async toggleReorderRule(id: string, isActive: boolean): Promise<any> {
        const response = await apiClient.patch<any>(`/inventory/replenishment/rules/${id}/toggle`, { isActive });
        return (response as any)?.data ?? response;
    }

    async emailLowStock(recipients: string[], warehouseId?: string): Promise<{ items: number; sent: string[]; failed: string[] }> {
        const response = await apiClient.post<any>('/inventory/replenishment/low-stock/email', { recipients, ...(warehouseId ? { warehouseId } : {}) });
        return (response as any)?.data ?? response;
    }

    async deleteReorderRule(id: string): Promise<void> {
        await apiClient.delete(`/inventory/replenishment/rules/${id}`);
    }

    // ---- Auto-replenishment runs ----
    async runReplenishmentConfig(id: string): Promise<AutoReplenishmentRun> {
        const response = await apiClient.post<any>(`/inventory/replenishment/configs/${id}/run`, {});
        return (response as any)?.data ?? response;
    }

    async getReplenishmentRuns(configId?: string): Promise<AutoReplenishmentRun[]> {
        const q = configId ? `?configId=${encodeURIComponent(configId)}` : '';
        const response = await apiClient.get<any[]>(`/inventory/replenishment/runs${q}`);
        return this.unwrapArray(response);
    }

    // ---- Stock adjustments ----
    async createStockAdjustment(data: any): Promise<any> {
        const response = await apiClient.post<any>('/inventory/stock-adjustments', data);
        return (response as any)?.data ?? response;
    }

    // ---- Kitting (kits / assembly / disassembly) ----
    async getKits(filters?: { status?: string; search?: string }): Promise<any[]> {
        const params = new URLSearchParams();
        if (filters?.status) params.append('status', filters.status);
        if (filters?.search) params.append('search', filters.search);
        const response = await apiClient.get<any[]>(`/inventory/kitting/kits?${params.toString()}`);
        return this.unwrapArray(response);
    }

    async createKit(data: any): Promise<any> {
        const response = await apiClient.post<any>('/inventory/kitting/kits', data);
        return (response as any)?.data ?? response;
    }

    async updateKit(id: string, data: any): Promise<any> {
        const response = await apiClient.put<any>(`/inventory/kitting/kits/${id}`, data);
        return (response as any)?.data ?? response;
    }

    async deleteKit(id: string): Promise<void> {
        await apiClient.delete(`/inventory/kitting/kits/${id}`);
    }

    async getAssemblyOrders(filters?: { status?: string; search?: string }): Promise<any[]> {
        const params = new URLSearchParams();
        if (filters?.status) params.append('status', filters.status);
        if (filters?.search) params.append('search', filters.search);
        const response = await apiClient.get<any[]>(`/inventory/kitting/assembly?${params.toString()}`);
        return this.unwrapArray(response);
    }

    async createAssemblyOrder(data: any): Promise<any> {
        const response = await apiClient.post<any>('/inventory/kitting/assembly', data);
        return (response as any)?.data ?? response;
    }

    async getDisassemblyOrders(filters?: { status?: string; search?: string }): Promise<any[]> {
        const params = new URLSearchParams();
        if (filters?.status) params.append('status', filters.status);
        if (filters?.search) params.append('search', filters.search);
        const response = await apiClient.get<any[]>(`/inventory/kitting/disassembly?${params.toString()}`);
        return this.unwrapArray(response);
    }

    async createDisassemblyOrder(data: any): Promise<any> {
        const response = await apiClient.post<any>('/inventory/kitting/disassembly', data);
        return (response as any)?.data ?? response;
    }

    async updateKittingOrder(id: string, data: any): Promise<any> {
        const response = await apiClient.put<any>(`/inventory/kitting/orders/${id}`, data);
        return (response as any)?.data ?? response;
    }

    // ---- Inventory policies (settings/policies) ----
    async getPolicies(filters?: { policyType?: string; status?: string; search?: string }): Promise<any[]> {
        const params = new URLSearchParams();
        if (filters?.policyType) params.append('policyType', filters.policyType);
        if (filters?.status) params.append('status', filters.status);
        if (filters?.search) params.append('search', filters.search);
        const response = await apiClient.get<any[]>(`/inventory/policies?${params.toString()}`);
        return this.unwrapArray(response);
    }

    async createPolicy(data: any): Promise<any> {
        const response = await apiClient.post<any>('/inventory/policies', data);
        return (response as any)?.data ?? response;
    }

    async updatePolicy(id: string, data: any): Promise<any> {
        const response = await apiClient.put<any>(`/inventory/policies/${id}`, data);
        return (response as any)?.data ?? response;
    }

    async deletePolicy(id: string): Promise<void> {
        await apiClient.delete(`/inventory/policies/${id}`);
    }

    // ---- Stock locations (settings/storage) ----
    async createStockLocation(data: any): Promise<any> {
        const response = await apiClient.post<any>('/inventory/stock-locations', data);
        return (response as any)?.data ?? response;
    }

    async updateStockLocation(id: string, data: any): Promise<any> {
        const response = await apiClient.put<any>(`/inventory/stock-locations/${id}`, data);
        return (response as any)?.data ?? response;
    }

    async deleteStockLocation(id: string): Promise<void> {
        await apiClient.delete(`/inventory/stock-locations/${id}`);
    }

    // ---- Stock ledger (movements) ----
    /** Receipts, issues and transfers per warehouse from posted stock entries. */
    async getMovementSummary(filters: { startDate?: string; endDate?: string; warehouseId?: string } = {}): Promise<MovementSummary> {
        const params = new URLSearchParams();
        if (filters.startDate) params.append('startDate', filters.startDate);
        if (filters.endDate) params.append('endDate', filters.endDate);
        if (filters.warehouseId) params.append('warehouseId', filters.warehouseId);
        const response = await apiClient.get<any>(`/inventory/stock-entries/movement-summary?${params.toString()}`);
        return ((response as any)?.data ?? response) as MovementSummary;
    }

    /** Ledger quantity before/after a posted stock entry, per item and warehouse. */
    async getStockEntryImpact(id: string): Promise<StockEntryImpact[]> {
        const response = await apiClient.get<any>(`/inventory/stock-entries/${id}/impact`);
        return this.unwrapArray(response);
    }

    // ---- Barcodes ----
    /** Bulk-import parsed barcode rows and attach them to serial-number records. */
    async bulkImportBarcodes(rows: BarcodeImportRow[]): Promise<BarcodeImportResult> {
        const response = await apiClient.post<BarcodeImportResult>('/inventory/barcodes/bulk-import', rows);
        return ((response as any)?.data ?? response) as BarcodeImportResult;
    }

    /**
     * Download a printable PDF label sheet for the given barcode ids. Returns a
     * Blob; the caller is responsible for triggering the browser download.
     */
    async downloadBarcodeLabels(ids: string[], format: 'pdf' = 'pdf'): Promise<Blob> {
        const params = new URLSearchParams();
        params.append('ids', ids.join(','));
        params.append('format', format);
        const res = await sessionFetch(`${API_BASE_URL}/inventory/barcodes/labels?${params.toString()}`, {
            method: 'GET',
            credentials: 'include',
        });
        if (!res.ok) {
            let message = res.statusText || `HTTP ${res.status}`;
            try {
                const body = await res.json();
                if (body?.message) message = Array.isArray(body.message) ? body.message.join('; ') : body.message;
            } catch {
                // keep statusText fallback
            }
            throw new Error(message);
        }
        return res.blob();
    }
}

export const inventoryService = new InventoryService();
