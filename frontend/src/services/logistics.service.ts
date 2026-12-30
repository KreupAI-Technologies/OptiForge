/**
 * Logistics Service
 * Typed API client for logistics domain endpoints (NestJS, port 3001).
 */

import { sessionFetch } from '@/lib/session';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const response = await sessionFetch(`${API_BASE_URL}${endpoint}`, {
    // The session cookie scopes every call to the signed-in user's company.
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });
  if (!response.ok) {
    let message = `API Error: ${response.status} ${response.statusText}`;
    try {
      const body = await response.json();
      const m = body?.message;
      if (Array.isArray(m)) message = m.join('; ');
      else if (typeof m === 'string' && m) message = m;
    } catch {
      // not JSON
    }
    throw new Error(message);
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

// ============================================================================
// Delivery Coordination
// ============================================================================

export interface DeliveryCoordinationDto {
  id: string;
  woNumber: string;
  customerName: string;
  siteAddress?: string;
  siteGps?: string;
  siteLandmark?: string;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  contactRole?: string;
  preferredDate?: string;
  preferredTime?: string;
  timeSlot?: string;
  transportMethod?: string;
  transporter?: string;
  status?: string;
  transporterNotified?: boolean;
  siteContactNotified?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

// ============================================================================
// Fuel Records
// ============================================================================

export interface FuelRecordDto {
  id: string;
  fuelId: string;
  vehicleId?: string;
  vehicleNumber?: string;
  vehicleType?: string;
  driverName?: string;
  fuelType?: string;
  quantity?: number;
  unitPrice?: number;
  totalCost?: number;
  fuelStation?: string;
  location?: string;
  odometer?: number;
  previousOdometer?: number;
  distanceCovered?: number;
  fuelEfficiency?: number;
  fillType?: string;
  paymentMethod?: string;
  invoiceNumber?: string;
  filledBy?: string;
  filledDate?: string;
  filledTime?: string;
  tripId?: string | null;
  notes?: string;
  status?: string;
  verifiedBy?: string | null;
  expectedEfficiency?: number;
  efficiencyVariance?: number;
  anomalyDetected?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface GatePassDto {
  id: string;
  type: 'returnable' | 'non-returnable';
  referenceId?: string;
  vehicleNumber: string;
  driverName: string;
  status: 'Issued' | 'Checked Out' | 'Returned';
  issuedBy?: string;
  checkOutTime?: string | null;
  checkInTime?: string | null;
  createdAt?: string;
}

export class LogisticsService {
  // Gate passes live under /api/logistics/gate-pass (controller path keeps the
  // historical "api/" segment) and answer { success, data }.
  static async listGatePasses(): Promise<GatePassDto[]> {
    const res = await request<{ data?: GatePassDto[] }>('/api/logistics/gate-pass');
    return Array.isArray(res?.data) ? res.data : [];
  }

  static async createGatePass(data: {
    type: 'returnable' | 'non-returnable';
    vehicle: string;
    driver: string;
    referenceId?: string;
    items?: unknown[];
  }): Promise<GatePassDto> {
    const res = await request<{ data: GatePassDto }>('/api/logistics/gate-pass', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.data;
  }

  static async gatePassCheckOut(id: string): Promise<GatePassDto> {
    const res = await request<{ data: GatePassDto }>(`/api/logistics/gate-pass/${id}/check-out`, { method: 'POST', body: '{}' });
    return res.data;
  }

  static async gatePassCheckIn(id: string): Promise<GatePassDto> {
    const res = await request<{ data: GatePassDto }>(`/api/logistics/gate-pass/${id}/check-in`, { method: 'POST', body: '{}' });
    return res.data;
  }

  /** POST /logistics/<resource>: create a record. */
  static async createRecord<T = any>(resource: string, data: unknown): Promise<T> {
    return request<T>(`/logistics/${resource}`, { method: 'POST', body: JSON.stringify(data) });
  }

  /** PUT /logistics/<resource>/:id: update a record. */
  static async updateRecord<T = any>(resource: string, id: string, data: unknown): Promise<T> {
    return request<T>(`/logistics/${resource}/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }

  /** DELETE /logistics/<resource>/:id. */
  static async deleteRecord(resource: string, id: string): Promise<void> {
    await request<void>(`/logistics/${resource}/${id}`, { method: 'DELETE' });
  }

  /** POST /logistics/<resource>/:id/<action>, e.g. trips/:id/start. */
  static async recordAction<T = any>(resource: string, id: string, action: string, data?: unknown): Promise<T> {
    return request<T>(`/logistics/${resource}/${id}/${action}`, {
      method: 'POST',
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  }

  static async getDeliveryCoordinations(filters?: {
    status?: string;
    transportMethod?: string;
  }): Promise<DeliveryCoordinationDto[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.transportMethod)
      params.set('transportMethod', filters.transportMethod);
    const qs = params.toString();
    return request<DeliveryCoordinationDto[]>(
      `/logistics/delivery-coordinations${qs ? `?${qs}` : ''}`,
    );
  }

  static async createDeliveryCoordination(
    data: Partial<DeliveryCoordinationDto>,
  ): Promise<DeliveryCoordinationDto> {
    return request<DeliveryCoordinationDto>(`/logistics/delivery-coordinations`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async updateDeliveryCoordination(
    id: string,
    data: Partial<DeliveryCoordinationDto>,
  ): Promise<DeliveryCoordinationDto> {
    return request<DeliveryCoordinationDto>(
      `/logistics/delivery-coordinations/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(data),
      },
    );
  }

  static async getFuelRecords(filters?: {
    status?: string;
    fuelType?: string;
    vehicleNumber?: string;
  }): Promise<FuelRecordDto[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.fuelType) params.set('fuelType', filters.fuelType);
    if (filters?.vehicleNumber)
      params.set('vehicleNumber', filters.vehicleNumber);
    const qs = params.toString();
    return request<FuelRecordDto[]>(
      `/logistics/fuel-records${qs ? `?${qs}` : ''}`,
    );
  }

  static async getTrips(filters?: {
    status?: string;
    driverId?: string;
    vehicleId?: string;
  }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.driverId) params.set('driverId', filters.driverId);
    if (filters?.vehicleId) params.set('vehicleId', filters.vehicleId);
    const qs = params.toString();
    return request<any[]>(`/logistics/trips${qs ? `?${qs}` : ''}`);
  }

  static async getDrivers(filters?: {
    status?: string;
    availability?: string;
  }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.availability) params.set('availability', filters.availability);
    const qs = params.toString();
    return request<any[]>(`/logistics/drivers${qs ? `?${qs}` : ''}`);
  }

  static async getVehicles(filters?: {
    status?: string;
    vehicleType?: string;
  }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.vehicleType) params.set('vehicleType', filters.vehicleType);
    const qs = params.toString();
    return request<any[]>(`/logistics/vehicles${qs ? `?${qs}` : ''}`);
  }

  static async getRoutes(filters?: {
    status?: string;
    routeType?: string;
  }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.routeType) params.set('routeType', filters.routeType);
    const qs = params.toString();
    return request<any[]>(`/logistics/routes${qs ? `?${qs}` : ''}`);
  }

  static async getShipments(filters?: {
    status?: string;
    priority?: string;
  }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.priority) params.set('priority', filters.priority);
    const qs = params.toString();
    return request<any[]>(`/logistics/shipments${qs ? `?${qs}` : ''}`);
  }

  static async getShipmentById(id: string): Promise<any> {
    return request<any>(`/logistics/shipments/${id}`);
  }

  // Loading jobs aggregated over shipments (logistics loading page)
  static async getLoadingJobs(): Promise<Array<{
    id: string;
    woNumber: string;
    productName: string;
    quantity: number;
    packingComplete: boolean;
    status: 'Pending' | 'Loading' | 'Loaded' | 'Dispatched';
    loadingSupervisor: string;
    loadingDate?: string;
    dispatchBillNumber?: string;
    checklist: { id: string; item: string; checked: boolean }[];
  }>> {
    return request(`/logistics/shipments/loading-jobs`);
  }

  static async dispatchShipment(id: string): Promise<any> {
    return request<any>(`/logistics/shipments/${id}/dispatch`, { method: 'POST', body: '{}' });
  }

  static async updateShipment(id: string, data: any): Promise<any> {
    return request<any>(`/logistics/shipments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  static async getFreightCharges(filters?: {
    status?: string;
    carrier?: string;
  }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.carrier) params.set('carrier', filters.carrier);
    const qs = params.toString();
    return request<any[]>(`/logistics/freight-charges${qs ? `?${qs}` : ''}`);
  }

  static async getTransportCompanies(filters?: {
    status?: string;
    transportMode?: string;
  }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.transportMode)
      params.set('transportMode', filters.transportMode);
    const qs = params.toString();
    return request<any[]>(
      `/logistics/transport-companies${qs ? `?${qs}` : ''}`,
    );
  }

  static async createTransportCompany(data: any): Promise<any> {
    return request<any>(`/logistics/transport-companies`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async updateTransportCompany(id: string, data: any): Promise<any> {
    return request<any>(`/logistics/transport-companies/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  static async deleteTransportCompany(
    id: string,
  ): Promise<{ success: boolean }> {
    return request<{ success: boolean }>(
      `/logistics/transport-companies/${id}`,
      { method: 'DELETE' },
    );
  }

  static async getConsolidationOpportunities(): Promise<any[]> {
    return request<any[]>(`/logistics/consolidation/opportunities`);
  }

  static async getConsolidationReport(): Promise<any> {
    return request<any>(`/logistics/consolidation/report`);
  }

  static async createFreightCharge(data: any): Promise<any> {
    return request<any>(`/logistics/freight-charges`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async deleteFreightCharge(id: string): Promise<{ success: boolean }> {
    return request<{ success: boolean }>(`/logistics/freight-charges/${id}`, {
      method: 'DELETE',
    });
  }

  static async getTrackingEvents(filters?: {
    status?: string;
    eventType?: string;
    shipmentId?: string;
  }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.eventType) params.set('eventType', filters.eventType);
    if (filters?.shipmentId) params.set('shipmentId', filters.shipmentId);
    const qs = params.toString();
    return request<any[]>(`/logistics/tracking-events${qs ? `?${qs}` : ''}`);
  }

  static async getCarrierRates(filters?: {
    carrier?: string;
    serviceType?: string;
  }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.carrier) params.set('carrier', filters.carrier);
    if (filters?.serviceType) params.set('serviceType', filters.serviceType);
    const qs = params.toString();
    return request<any[]>(`/logistics/carrier-rates${qs ? `?${qs}` : ''}`);
  }

  static async getCarrierContracts(filters?: {
    status?: string;
    carrier?: string;
  }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.carrier) params.set('carrier', filters.carrier);
    const qs = params.toString();
    return request<any[]>(`/logistics/carrier-contracts${qs ? `?${qs}` : ''}`);
  }

  /** Carriers a contract can be made with. */
  static async getCarriers(): Promise<Array<{ id: string; code: string; name: string; type: string; status: string }>> {
    return request(`/logistics/carrier-contracts/carriers`);
  }

  static async getConsolidationPendingOrders(): Promise<any[]> {
    return request<any[]>(`/logistics/consolidation/pending-orders`);
  }

  /** Put shipments on one multi-drop trip with a vehicle and driver. */
  static async consolidate(data: {
    shipmentIds: string[];
    vehicleId: string;
    driverId: string;
    plannedStartTime: string;
    plannedDistance?: number;
    estimatedDurationMinutes?: number;
    notes?: string;
  }): Promise<any> {
    return request<any>(`/logistics/consolidation/consolidate`, { method: 'POST', body: JSON.stringify(data) });
  }

  static async getCrossDockOperations(filters?: {
    status?: string;
    priority?: string;
  }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.priority) params.set('priority', filters.priority);
    const qs = params.toString();
    return request<any[]>(
      `/logistics/cross-dock-operations${qs ? `?${qs}` : ''}`,
    );
  }

  static async getDockDoors(filters?: {
    status?: string;
    type?: string;
  }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.type) params.set('type', filters.type);
    const qs = params.toString();
    return request<any[]>(`/logistics/dock-doors${qs ? `?${qs}` : ''}`);
  }

  static async createDockDoor(data: Partial<DockDoorDto>): Promise<DockDoorDto> {
    return request<DockDoorDto>(`/logistics/dock-doors`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async updateDockDoor(
    id: string,
    data: Partial<DockDoorDto>,
  ): Promise<DockDoorDto> {
    return request<DockDoorDto>(`/logistics/dock-doors/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  static async getYardVehicles(filters?: {
    status?: string;
    vehicleType?: string;
  }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.vehicleType) params.set('vehicleType', filters.vehicleType);
    const qs = params.toString();
    return request<any[]>(`/logistics/yard-vehicles${qs ? `?${qs}` : ''}`);
  }

  // ==========================================================================
  // Port Master
  // ==========================================================================

  static async getPorts(filters?: {
    type?: string;
    status?: string;
  }): Promise<PortDto[]> {
    const params = new URLSearchParams();
    if (filters?.type) params.set('type', filters.type);
    if (filters?.status) params.set('status', filters.status);
    const qs = params.toString();
    return request<PortDto[]>(`/logistics/ports${qs ? `?${qs}` : ''}`);
  }

  static async createPort(data: Partial<PortDto>): Promise<PortDto> {
    return request<PortDto>(`/logistics/ports`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async updatePort(
    id: string,
    data: Partial<PortDto>,
  ): Promise<PortDto> {
    return request<PortDto>(`/logistics/ports/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  static async deletePort(id: string): Promise<{ success: boolean }> {
    return request<{ success: boolean }>(`/logistics/ports/${id}`, {
      method: 'DELETE',
    });
  }

  // ==========================================================================
  // Packaging Types
  // ==========================================================================

  static async getPackagingTypes(filters?: {
    type?: string;
    status?: string;
  }): Promise<PackagingTypeDto[]> {
    const params = new URLSearchParams();
    if (filters?.type) params.set('type', filters.type);
    if (filters?.status) params.set('status', filters.status);
    const qs = params.toString();
    return request<PackagingTypeDto[]>(
      `/logistics/packaging-types${qs ? `?${qs}` : ''}`,
    );
  }

  static async createPackagingType(
    data: Partial<PackagingTypeDto>,
  ): Promise<PackagingTypeDto> {
    return request<PackagingTypeDto>(`/logistics/packaging-types`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async updatePackagingType(
    id: string,
    data: Partial<PackagingTypeDto>,
  ): Promise<PackagingTypeDto> {
    return request<PackagingTypeDto>(`/logistics/packaging-types/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  static async deletePackagingType(
    id: string,
  ): Promise<{ success: boolean }> {
    return request<{ success: boolean }>(`/logistics/packaging-types/${id}`, {
      method: 'DELETE',
    });
  }

  // ==========================================================================
  // Logistics Management (fleet maintenance, driver compliance, load planning,
  // dispatch, analytics) — /logistics/management/*
  // ==========================================================================

  static async getVehicleMaintenance(filters?: {
    vehicleId?: string;
    maintenanceType?: string;
    status?: string;
  }): Promise<any[]> {
    const q = new URLSearchParams(
      Object.entries(filters || {}).filter(([, v]) => v != null) as [string, string][],
    ).toString();
    return request<any[]>(`/logistics/management/vehicle-maintenance${q ? `?${q}` : ''}`);
  }

  static async createVehicleMaintenance(data: any): Promise<any> {
    return request<any>('/logistics/management/vehicle-maintenance', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async updateVehicleMaintenance(id: string, data: any): Promise<any> {
    return request<any>(`/logistics/management/vehicle-maintenance/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  static async getDriverCompliance(filters?: {
    driverId?: string;
    complianceType?: string;
    status?: string;
  }): Promise<any[]> {
    const q = new URLSearchParams(
      Object.entries(filters || {}).filter(([, v]) => v != null) as [string, string][],
    ).toString();
    return request<any[]>(`/logistics/management/driver-compliance${q ? `?${q}` : ''}`);
  }

  static async createDriverCompliance(data: any): Promise<any> {
    return request<any>('/logistics/management/driver-compliance', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async updateDriverCompliance(id: string, data: any): Promise<any> {
    return request<any>(`/logistics/management/driver-compliance/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  static async getLoadPlans(filters?: {
    loadType?: string;
    status?: string;
  }): Promise<any[]> {
    const q = new URLSearchParams(
      Object.entries(filters || {}).filter(([, v]) => v != null) as [string, string][],
    ).toString();
    return request<any[]>(`/logistics/management/load-plans${q ? `?${q}` : ''}`);
  }

  static async createLoadPlan(data: any): Promise<any> {
    return request<any>('/logistics/management/load-plans', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async getDispatchBoard(filters?: {
    status?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<any[]> {
    const q = new URLSearchParams(
      Object.entries(filters || {}).filter(([, v]) => v != null) as [string, string][],
    ).toString();
    return request<any[]>(`/logistics/management/dispatch-board${q ? `?${q}` : ''}`);
  }

  static async getLogisticsDashboard(): Promise<any> {
    return request<any>('/logistics/management/dashboard');
  }

  static async getDeliveryPerformance(startDate?: string, endDate?: string): Promise<any> {
    const q = new URLSearchParams(
      Object.entries({ startDate, endDate }).filter(([, v]) => v != null) as [string, string][],
    ).toString();
    return request<any>(`/logistics/management/delivery-performance${q ? `?${q}` : ''}`);
  }

  /** Logistics spend for a period against the period of equal length before it. */
  static async getSpendAnalytics(startDate?: string, endDate?: string): Promise<LogisticsSpendAnalytics> {
    const q = new URLSearchParams(
      Object.entries({ startDate, endDate }).filter(([, v]) => v != null) as [string, string][],
    ).toString();
    return request<LogisticsSpendAnalytics>(`/logistics/management/spend-analytics${q ? `?${q}` : ''}`);
  }

  // ==========================================================================
  // Notifications — records a notification event (no external provider).
  // ==========================================================================

  /** Carriers, drivers, installers and site contact on record for a project. */
  static async getNotifyRecipients(
    projectId: string,
    audience: 'transporter' | 'site',
    woNumber?: string,
  ): Promise<NotifyRecipientDto[]> {
    const params = new URLSearchParams({ projectId, audience });
    if (woNumber) params.set('woNumber', woNumber);
    return request<NotifyRecipientDto[]>(`/logistics/notifications/recipients?${params.toString()}`);
  }

  /** Shipments of a project (raw API shape). */
  static async getProjectShipments(projectId: string): Promise<any[]> {
    return request<any[]>(`/logistics/shipments?projectId=${encodeURIComponent(projectId)}`);
  }

  /** Emails the recipients; the log says per recipient whether it went out. */
  static async notify(data: LogisticsNotifyDto): Promise<NotificationLogDto> {
    return request<NotificationLogDto>(`/logistics/notifications/notify`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // ==========================================================================
  // Delivery confirmation — resolve the shipment linked to a project/work
  // order and mark it delivered.
  // ==========================================================================

  static async deliverByProject(data: {
    shipmentId?: string;
    woNumber?: string;
    deliveryDetails?: Record<string, unknown>;
  }): Promise<any> {
    return request<any>(`/logistics/shipments/deliver-by-project`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }
}

export interface DockDoorDto {
  id?: string;
  doorNo?: string;
  doorName?: string;
  type?: string;
  status?: string;
  currentVehicle?: string;
  carrier?: string;
  waitTime?: number;
  assignedTo?: string;
  location?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface NotifyRecipientDto {
  name: string;
  role?: string;
  phone?: string;
  email?: string;
  source?: string;
}

export interface LogisticsNotifyDto {
  audience: 'site' | 'transporter' | 'customer' | 'other';
  /** Email is the only channel that is delivered. */
  channel?: 'email';
  projectId?: string;
  woNumber?: string;
  coordinationId?: string;
  subject: string;
  message: string;
  recipients: NotifyRecipientDto[];
}

export interface NotificationLogDto {
  id: string;
  audience: string;
  channel: string;
  projectId?: string;
  woNumber?: string;
  coordinationId?: string;
  subject?: string;
  message?: string;
  recipients?: string;
  recipientCount: number;
  status: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PortDto {
  id: string;
  code: string;
  name: string;
  portCode?: string;
  type?: string;
  country?: string;
  state?: string;
  city?: string;
  facilities?: string[];
  customsAvailable?: boolean;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PackagingTypeDto {
  id: string;
  code: string;
  name: string;
  type?: string;
  material?: string;
  dimensions?: string;
  maxWeight?: number;
  cost?: number;
  reusable?: boolean;
  recyclable?: boolean;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const logisticsService = LogisticsService;

export interface LogisticsSpendAnalytics {
  period: { from: string; to: string; previousFrom: string; previousTo: string };
  total: number;
  previousTotal: number;
  change: number | null;
  deliveries: number;
  costPerDelivery: number | null;
  trips: number;
  distanceKm: number;
  costPerKm: number | null;
  categories: Array<{ category: string; current: number; previous: number; share: number; change: number | null }>;
  monthly: Array<{ month: string; total: number; byCategory: Record<string, number> }>;
  vendors: Array<{
    vendor: string;
    invoices: number;
    spend: number;
    avgInvoice: number;
    outstanding: number;
    paidOnTime: number | null;
  }>;
}
