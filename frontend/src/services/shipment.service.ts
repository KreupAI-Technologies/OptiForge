import { apiClient } from './api/client';

// ============================================================================
// Interfaces
// ============================================================================

export interface ShipmentItem {
    id: string;
    productId: string;
    productCode: string;
    productName: string;
    quantity: number;
    uom: string;
    weight: number;
    volume?: number;
}

export interface Shipment {
    id: string;
    shipmentNumber: string;
    orderId?: string;
    orderNumber?: string;
    customerId: string;
    customerName: string;
    deliveryAddress: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    /** Where it ships from (the company unless set). */
    origin?: string;
    contactPerson?: string;
    contactPhone?: string;
    declaredValue?: number;
    createdBy?: string;
    shipmentDate: string;
    expectedDeliveryDate: string;
    actualDeliveryDate?: string;
    dispatchDate?: string;
    status: 'Draft' | 'Pending' | 'Dispatched' | 'In Transit' | 'Delivered' | 'Cancelled' | 'Returned';
    priority: 'Low' | 'Normal' | 'High' | 'Urgent';
    carrierId?: string;
    carrierName?: string;
    vehicleId?: string;
    vehicleNumber?: string;
    driverId?: string;
    driverName?: string;
    trackingNumber?: string;
    items: ShipmentItem[];
    totalWeight: number;
    totalVolume?: number;
    totalItems: number;
    shippingCost?: number;
    notes?: string;
    createdAt: string;
    updatedAt: string;
}

export interface TrackingMilestone {
    key: 'created' | 'dispatched' | 'in_transit' | 'delivered' | 'cancelled';
    label: string;
    reached: boolean;
    at: string | null;
    /** `at` is the expected delivery date, not an event. */
    expected: boolean;
    location: string | null;
    detail: string | null;
}

export interface TrackingEventRow {
    eventType: string;
    eventTimestamp: string;
    locationName?: string | null;
    description?: string | null;
    severity?: string | null;
    isException?: boolean | null;
    vehicleNumber?: string | null;
    driverName?: string | null;
    recordedBy?: string | null;
    dataSource?: string | null;
}

export interface ShipmentTracking {
    shipmentNumber: string;
    status: string;
    origin: string | null;
    destination: string | null;
    milestones: TrackingMilestone[];
    events: TrackingEventRow[];
    currentLocation: string | null;
    lastUpdate: string | null;
    openExceptions: number;
}

export interface ShipmentFilters {
    status?: string;
    customerId?: string;
    dateFrom?: string;
    dateTo?: string;
    priority?: string;
    search?: string;
}

export interface CreateShipmentDto {
    orderId?: string;
    orderNumber?: string;
    /** Total weight in kg when the shipment has no item lines. */
    totalWeight?: number;
    customerId: string;
    customerName: string;
    deliveryAddress: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    expectedDeliveryDate: string;
    /** Planned pickup date (YYYY-MM-DD). */
    pickupDate?: string;
    originName?: string;
    contactPerson?: string;
    contactPhone?: string;
    freightCharges?: number;
    declaredValue?: number;
    priority?: 'Low' | 'Normal' | 'High' | 'Urgent';
    carrierId?: string;
    vehicleId?: string;
    driverId?: string;
    items: Omit<ShipmentItem, 'id'>[];
    notes?: string;
}

export interface UpdateShipmentDto extends Partial<CreateShipmentDto> {
    status?: Shipment['status'];
    trackingNumber?: string;
    dispatchDate?: string;
    actualDeliveryDate?: string;
}

// ============================================================================
// API mapping (/logistics/shipments)
// ============================================================================

/** A shipment as /logistics/shipments returns it (only the fields used here). */
export interface ApiShipment {
    id: string;
    shipmentNumber: string;
    referenceNumber?: string | null;
    trackingNumber?: string | null;
    status: string;
    priority?: string | null;
    salesOrderId?: string | null;
    destinationId?: string | null;
    destinationName?: string | null;
    destinationAddress?: string | null;
    destinationCity?: string | null;
    destinationState?: string | null;
    destinationPostalCode?: string | null;
    destinationCountry?: string | null;
    destinationContactPerson?: string | null;
    destinationContactPhone?: string | null;
    originName?: string | null;
    originCity?: string | null;
    declaredValue?: number | string | null;
    createdBy?: string | null;
    plannedPickupDate?: string | null;
    plannedDeliveryDate?: string | null;
    actualDeliveryDate?: string | null;
    dispatchedDate?: string | null;
    transportCompanyId?: string | null;
    transportCompanyName?: string | null;
    vehicleId?: string | null;
    driverId?: string | null;
    totalWeight?: number | string | null;
    totalVolume?: number | string | null;
    totalPackages?: number | string | null;
    freightCharges?: number | string | null;
    totalAmount?: number | string | null;
    specialInstructions?: string | null;
    items?: Array<{
        id: string;
        itemId: string;
        itemCode: string;
        itemName: string;
        shippedQuantity?: number | string;
        orderedQuantity?: number | string;
        unit?: string;
        weight?: number | string | null;
        volume?: number | string | null;
    }>;
    createdAt: string;
    updatedAt: string;
}

const num = (v: unknown) => Number(v ?? 0) || 0;
const opt = <T,>(v: T | null | undefined): T | undefined => (v == null ? undefined : v);
const day = (v: string | null | undefined) => (v ? String(v).slice(0, 10) : '');

const STATUS: Record<string, Shipment['status']> = {
    Draft: 'Draft',
    Confirmed: 'Pending',
    Dispatched: 'Dispatched',
    'In Transit': 'In Transit',
    'Out for Delivery': 'In Transit',
    Delivered: 'Delivered',
    'Partially Delivered': 'Delivered',
    Failed: 'Returned',
    Returned: 'Returned',
    Cancelled: 'Cancelled',
};

export function mapApiShipment(s: ApiShipment): Shipment {
    const items: ShipmentItem[] = (s.items ?? []).map((i) => ({
        id: i.id,
        productId: i.itemId,
        productCode: i.itemCode,
        productName: i.itemName,
        quantity: num(i.shippedQuantity ?? i.orderedQuantity),
        uom: i.unit ?? '',
        weight: num(i.weight),
        volume: i.volume == null ? undefined : num(i.volume),
    }));
    return {
        id: s.id,
        shipmentNumber: s.shipmentNumber,
        orderId: opt(s.salesOrderId),
        orderNumber: opt(s.referenceNumber),
        customerId: s.destinationId ?? '',
        customerName: s.destinationName ?? '',
        deliveryAddress: s.destinationAddress ?? '',
        city: s.destinationCity ?? '',
        state: s.destinationState ?? '',
        postalCode: s.destinationPostalCode ?? '',
        country: s.destinationCountry ?? '',
        origin: opt(s.originName ?? s.originCity),
        contactPerson: opt(s.destinationContactPerson),
        contactPhone: opt(s.destinationContactPhone),
        declaredValue: s.declaredValue == null ? undefined : num(s.declaredValue),
        createdBy: opt(s.createdBy),
        shipmentDate: day(s.plannedPickupDate ?? s.createdAt),
        expectedDeliveryDate: day(s.plannedDeliveryDate),
        actualDeliveryDate: day(s.actualDeliveryDate) || undefined,
        dispatchDate: day(s.dispatchedDate) || undefined,
        status: STATUS[s.status] ?? 'Draft',
        priority: (['Low', 'Normal', 'High', 'Urgent'].includes(String(s.priority)) ? s.priority : 'Normal') as Shipment['priority'],
        carrierId: opt(s.transportCompanyId),
        carrierName: opt(s.transportCompanyName),
        vehicleId: opt(s.vehicleId),
        driverId: opt(s.driverId),
        trackingNumber: opt(s.trackingNumber),
        items,
        totalWeight: num(s.totalWeight) || items.reduce((sum, i) => sum + i.weight * i.quantity, 0),
        totalVolume: s.totalVolume == null ? undefined : num(s.totalVolume),
        totalItems: items.reduce((sum, i) => sum + i.quantity, 0),
        shippingCost: s.totalAmount == null && s.freightCharges == null ? undefined : num(s.totalAmount ?? s.freightCharges),
        notes: opt(s.specialInstructions),
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
    };
}

/** The screen's create form as a /logistics/shipments body (outbound, to the customer). */
export function toApiShipment(data: CreateShipmentDto): Record<string, unknown> {
    return {
        shipmentType: 'Outbound',
        priority: data.priority ?? 'Normal',
        salesOrderId: data.orderId || undefined,
        referenceNumber: data.orderNumber || undefined,
        destinationType: 'Customer',
        destinationId: data.customerId || undefined,
        destinationName: data.customerName,
        destinationAddress: data.deliveryAddress,
        destinationCity: data.city,
        destinationState: data.state,
        destinationPostalCode: data.postalCode,
        destinationCountry: data.country,
        destinationContactPerson: data.contactPerson || undefined,
        destinationContactPhone: data.contactPhone || undefined,
        originName: data.originName || undefined,
        plannedPickupDate: data.pickupDate || undefined,
        plannedDeliveryDate: data.expectedDeliveryDate || undefined,
        freightCharges: data.freightCharges || undefined,
        declaredValue: data.declaredValue || undefined,
        transportCompanyId: data.carrierId || undefined,
        vehicleId: data.vehicleId || undefined,
        driverId: data.driverId || undefined,
        totalWeight: data.totalWeight ?? data.items.reduce((sum, i) => sum + (i.weight || 0) * (i.quantity || 0), 0),
        totalPackages: data.items.reduce((sum, i) => sum + (i.quantity || 0), 0),
        specialInstructions: data.notes || undefined,
        items: data.items.map((i) => ({
            itemId: i.productId,
            itemCode: i.productCode,
            itemName: i.productName,
            orderedQuantity: i.quantity,
            shippedQuantity: i.quantity,
            unit: i.uom,
            weight: i.weight,
            volume: i.volume,
        })),
    };
}

// ============================================================================
// Service Class
// ============================================================================

const BASE = '/logistics/shipments';
const OUTSTANDING: Shipment['status'][] = ['Pending', 'Dispatched', 'In Transit'];

class ShipmentService {
    async getAllShipments(filters?: ShipmentFilters): Promise<{ data: Shipment[]; total: number }> {
        const response = await apiClient.get<ApiShipment[]>(BASE);
        let rows = (response.data ?? []).map(mapApiShipment);
        if (filters?.status) rows = rows.filter((s) => s.status === filters.status);
        if (filters?.customerId) rows = rows.filter((s) => s.customerId === filters.customerId);
        if (filters?.priority) rows = rows.filter((s) => s.priority === filters.priority);
        if (filters?.dateFrom) rows = rows.filter((s) => s.shipmentDate >= filters.dateFrom!);
        if (filters?.dateTo) rows = rows.filter((s) => s.shipmentDate <= filters.dateTo!);
        if (filters?.search) {
            const q = (filters.search ?? '').toLowerCase();
            rows = rows.filter((s) =>
                [s.shipmentNumber, s.customerName, s.trackingNumber ?? ''].some((v) => v.toLowerCase().includes(q)),
            );
        }
        return { data: rows, total: rows.length };
    }

    async getShipmentById(id: string): Promise<Shipment> {
        const response = await apiClient.get<ApiShipment>(`${BASE}/${id}`);
        return mapApiShipment(response.data);
    }

    /** Confirmed, dispatched and in-transit shipments. */
    async getOutstandingShipments(): Promise<Shipment[]> {
        const { data } = await this.getAllShipments();
        return data.filter((s) => OUTSTANDING.includes(s.status));
    }

    async createShipment(data: CreateShipmentDto): Promise<Shipment> {
        const response = await apiClient.post<ApiShipment>(BASE, toApiShipment(data));
        return mapApiShipment(response.data);
    }

    /**
     * Status changes go through the shipment lifecycle (confirm, in transit,
     * cancel); dispatch and delivery have their own methods. Notes are saved
     * as special instructions.
     */
    async updateShipment(id: string, data: UpdateShipmentDto): Promise<Shipment> {
        let latest: ApiShipment | undefined;
        if (data.status) {
            const step: Partial<Record<Shipment['status'], () => Promise<{ data: ApiShipment }>>> = {
                Pending: () => apiClient.post<ApiShipment>(`${BASE}/${id}/confirm`, {}),
                Dispatched: () => apiClient.post<ApiShipment>(`${BASE}/${id}/dispatch`, {}),
                'In Transit': () => apiClient.post<ApiShipment>(`${BASE}/${id}/in-transit`, {}),
                Delivered: () => apiClient.post<ApiShipment>(`${BASE}/${id}/deliver`, {}),
                Cancelled: () => apiClient.post<ApiShipment>(`${BASE}/${id}/cancel`, { reason: data.notes ?? '' }),
            };
            const run = step[data.status];
            if (!run) throw new Error(`A shipment can't be set to ${data.status} here`);
            latest = (await run()).data;
        }
        if (data.notes !== undefined && data.status !== 'Cancelled') {
            latest = (await apiClient.put<ApiShipment>(`${BASE}/${id}`, { specialInstructions: data.notes })).data;
        }
        return latest ? mapApiShipment(latest) : this.getShipmentById(id);
    }

    /** Loads it and sets off; the sales order moves to shipped. */
    async dispatchShipment(id: string): Promise<Shipment> {
        const response = await apiClient.post<ApiShipment>(`${BASE}/${id}/dispatch`, {});
        return mapApiShipment(response.data);
    }

    async deleteShipment(id: string): Promise<{ success: boolean }> {
        await apiClient.delete(`${BASE}/${id}`);
        return { success: true };
    }

    /** Marks it delivered; the sales order moves to delivered. */
    async deliverShipment(id: string): Promise<Shipment> {
        const response = await apiClient.post<ApiShipment>(`${BASE}/${id}/deliver`, {});
        return mapApiShipment(response.data);
    }

    /** Recorded tracking events and the milestone timeline built from them. */
    async getTracking(id: string): Promise<ShipmentTracking> {
        const response = await apiClient.get<ShipmentTracking>(`${BASE}/${id}/tracking`);
        return response.data;
    }

    /** Carriers (transport companies) a shipment can be booked with. */
    async listCarriers(): Promise<Array<{ id: string; name: string; phone?: string }>> {
        const response = await apiClient.get<Array<{ id: string; companyName: string; phone?: string | null }>>(
            '/logistics/transport-companies',
        );
        return (response.data ?? []).map((c) => ({ id: c.id, name: c.companyName, phone: c.phone ?? undefined }));
    }
}

export const shipmentService = new ShipmentService();
