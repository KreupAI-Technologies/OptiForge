/**
 * GPS tracking: fleet positions, trip / shipment traces, tracking exceptions
 * and proof of delivery (NestJS /logistics/tracking/*).
 */
import apiClient from '@/lib/api-client';
import { AttachmentsService } from '@/services/attachments.service';

export interface TracePoint {
  latitude: number;
  longitude: number;
  speed?: number | null;
  heading?: number | null;
  recordedAt: string;
  source?: string;
}

export interface GeoPlace {
  name?: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface TrackingEventRow {
  id: string;
  eventNumber: string;
  eventType: string;
  severity: string;
  shipmentId?: string | null;
  tripId?: string | null;
  locationName?: string | null;
  city?: string | null;
  state?: string | null;
  latitude?: string | number | null;
  longitude?: string | number | null;
  eventTimestamp: string;
  plannedTimestamp?: string | null;
  delayMinutes?: number | null;
  description: string;
  status?: string | null;
  vehicleNumber?: string | null;
  driverName?: string | null;
  isException: boolean;
  exceptionType?: string | null;
  exceptionReason?: string | null;
  resolutionAction?: string | null;
  isResolved: boolean;
  resolvedAt?: string | null;
  resolvedBy?: string | null;
  exceptionStatus?: ExceptionStatus | null;
  acknowledgedAt?: string | null;
  acknowledgedBy?: string | null;
  escalatedAt?: string | null;
  escalatedBy?: string | null;
  escalatedTo?: string | null;
  receivedByName?: string | null;
  receivedByDesignation?: string | null;
  signatureUrl?: string | null;
  photos?: Array<{ url: string; description: string; uploadedAt: string }> | null;
  notes?: string | null;
}

export type ExceptionStatus = 'Open' | 'Acknowledged' | 'Escalated' | 'Resolved';

export interface TrackingException extends TrackingEventRow {
  exceptionStatus: ExceptionStatus;
  shipmentNumber: string | null;
  customerName: string | null;
  tripNumber: string | null;
  driverPhone: string | null;
}

export interface Trace {
  kind: 'trip' | 'shipment';
  id: string;
  number: string;
  status: string;
  vehicle: string | null;
  driver: string | null;
  trip?: { id: string; tripNumber: string; status: string } | null;
  origin: GeoPlace;
  destination: GeoPlace;
  plannedArrival: string | null;
  arrivedAt: string | null;
  points: TracePoint[];
  events: TrackingEventRow[];
  distanceTravelledKm: number;
  distanceRemainingKm: number | null;
  lastPosition: { latitude: number; longitude: number; recordedAt: string } | null;
  shipment?: LogisticsShipment;
}

export interface FleetVehicle {
  vehicleId: string;
  registrationNumber: string;
  vehicleName: string;
  vehicleType: string;
  vehicleStatus: string;
  driverName: string | null;
  latitude: number | null;
  longitude: number | null;
  speed: number | null;
  heading: number | null;
  recordedAt: string | null;
  minutesSinceFix: number | null;
  moving: boolean;
  silent: boolean;
  trip: {
    id: string;
    tripNumber: string;
    status: string;
    destinationName: string;
    destinationLatitude: number | null;
    destinationLongitude: number | null;
    plannedEndTime: string;
    completionPercentage: number | null;
    arrivedAt: string | null;
  } | null;
}

/** The logistics shipment (NestJS logistics_shipments). */
export interface LogisticsShipment {
  id: string;
  shipmentNumber: string;
  trackingNumber?: string | null;
  referenceNumber?: string | null;
  status: string;
  priority?: string;
  shipmentMode?: string;
  projectId?: string | null;
  originName?: string | null;
  originCity?: string | null;
  originState?: string | null;
  destinationName?: string | null;
  destinationAddress?: string | null;
  destinationCity?: string | null;
  destinationState?: string | null;
  destinationContactPerson?: string | null;
  destinationContactPhone?: string | null;
  destinationLatitude?: string | number | null;
  destinationLongitude?: string | number | null;
  tripId?: string | null;
  vehicleId?: string | null;
  driverId?: string | null;
  transportCompanyId?: string | null;
  transportCompanyName?: string | null;
  freightCharges?: string | number | null;
  totalPackages?: number;
  totalWeight?: string | number;
  weightUnit?: string;
  plannedPickupDate?: string | null;
  actualPickupDate?: string | null;
  plannedDeliveryDate?: string | null;
  estimatedDeliveryDate?: string | null;
  actualDeliveryDate?: string | null;
  dispatchedDate?: string | null;
  arrivedAt?: string | null;
  requiresSignature?: boolean;
  deliveredToName?: string | null;
  deliveredToDesignation?: string | null;
  deliverySignatureUrl?: string | null;
  deliveryPhotos?: Array<{ url: string; description: string; uploadedAt: string }> | null;
  deliveryLatitude?: string | number | null;
  deliveryLongitude?: string | number | null;
  deliveryRemarks?: string | null;
  notes?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface IngestResult {
  accepted: number;
  duplicates: number;
  rejected: Array<{ index: number; reason: string }>;
  tripId: string | null;
  arrivals: string[];
}

export interface ProofOfDelivery {
  receivedByName: string;
  receivedByDesignation?: string;
  signatureAttachmentId?: string;
  photoAttachmentIds?: string[];
  latitude?: number;
  longitude?: number;
  remarks?: string;
  /** Per-line site count; a short or damaged line makes the delivery partial. */
  lines?: Array<{ shipmentItemId: string; deliveredQuantity: number; damagedQuantity?: number; notes?: string }>;
}

const BASE = '/logistics/tracking';
/** Attachment owner type for proof-of-delivery files. */
export const POD_ENTITY_TYPE = 'logistics-shipment-pod';

export const gpsTrackingService = {
  async fleet(): Promise<FleetVehicle[]> {
    return (await apiClient.get<FleetVehicle[]>(`${BASE}/fleet`)).data;
  },
  async tripTrace(id: string): Promise<Trace> {
    return (await apiClient.get<Trace>(`${BASE}/trips/${id}/trace`)).data;
  },
  async shipmentTrace(id: string): Promise<Trace> {
    return (await apiClient.get<Trace>(`${BASE}/shipments/${id}/trace`)).data;
  },
  async sendPositions(body: {
    vehicleId: string;
    tripId?: string;
    shipmentId?: string;
    source?: 'driver-app' | 'device' | 'manual';
    points: Array<{ latitude: number; longitude: number; speed?: number; heading?: number; accuracy?: number; recordedAt: string }>;
  }): Promise<IngestResult> {
    return (await apiClient.post<IngestResult>(`${BASE}/positions`, body)).data;
  },
  async exceptions(status?: ExceptionStatus | 'all'): Promise<TrackingException[]> {
    const q = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    return (await apiClient.get<TrackingException[]>(`${BASE}/exceptions${q}`)).data;
  },
  async reportException(body: {
    shipmentId?: string;
    tripId?: string;
    exceptionType: string;
    severity?: 'Info' | 'Warning' | 'Error' | 'Critical';
    description: string;
    locationName?: string;
  }): Promise<TrackingEventRow> {
    return (await apiClient.post<TrackingEventRow>(`${BASE}/exceptions`, body)).data;
  },
  async scanExceptions(): Promise<{ raised: number }> {
    return (await apiClient.post<{ raised: number }>(`${BASE}/exceptions/scan`, {})).data;
  },
  async acknowledge(id: string, note?: string): Promise<TrackingEventRow> {
    return (await apiClient.post<TrackingEventRow>(`${BASE}/exceptions/${id}/acknowledge`, { note })).data;
  },
  async escalate(id: string, escalatedTo: string, note?: string): Promise<TrackingEventRow> {
    return (await apiClient.post<TrackingEventRow>(`${BASE}/exceptions/${id}/escalate`, { escalatedTo, note })).data;
  },
  async resolve(id: string, resolution: string): Promise<TrackingEventRow> {
    return (await apiClient.post<TrackingEventRow>(`${BASE}/exceptions/${id}/resolve`, { resolution })).data;
  },
  async podQueue(): Promise<{ pending: LogisticsShipment[]; delivered: LogisticsShipment[] }> {
    return (await apiClient.get<{ pending: LogisticsShipment[]; delivered: LogisticsShipment[] }>(`${BASE}/pod`)).data;
  },
  async uploadPodFile(shipmentId: string, file: File) {
    return AttachmentsService.upload(file, POD_ENTITY_TYPE, shipmentId);
  },
  async recordPod(shipmentId: string, body: ProofOfDelivery): Promise<LogisticsShipment> {
    return (await apiClient.post<LogisticsShipment>(`${BASE}/shipments/${shipmentId}/pod`, body)).data;
  },
  // Logistics shipments (cookie-authenticated, unlike the older LogisticsService fetch wrapper).
  async shipments(filters?: { status?: string; projectId?: string; transportCompanyId?: string }): Promise<LogisticsShipment[]> {
    const qs = new URLSearchParams();
    if (filters?.transportCompanyId) qs.set('transportCompanyId', filters.transportCompanyId);
    if (filters?.status) qs.set('status', filters.status);
    if (filters?.projectId) qs.set('projectId', filters.projectId);
    const q = qs.toString();
    return (await apiClient.get<LogisticsShipment[]>(`/logistics/shipments${q ? `?${q}` : ''}`)).data;
  },
  async shipment(id: string): Promise<LogisticsShipment> {
    return (await apiClient.get<LogisticsShipment>(`/logistics/shipments/${id}`)).data;
  },
  async updateShipment(id: string, body: Partial<LogisticsShipment>): Promise<LogisticsShipment> {
    return (await apiClient.put<LogisticsShipment>(`/logistics/shipments/${id}`, body)).data;
  },
  /** New draft shipment (POST /logistics/shipments). */
  async createShipment(body: {
    shipmentNumber: string;
    projectId?: string;
    originName: string;
    originAddress: string;
    destinationName: string;
    destinationAddress: string;
    notes?: string;
  }): Promise<LogisticsShipment> {
    return (await apiClient.post<LogisticsShipment>('/logistics/shipments', body)).data;
  },
  /** Draft -> Confirmed (the backend only dispatches confirmed shipments). */
  async confirm(id: string): Promise<LogisticsShipment> {
    return (await apiClient.post<LogisticsShipment>(`/logistics/shipments/${id}/confirm`, {})).data;
  },
  /** Confirms a draft first, then dispatches. */
  async confirmAndDispatch(shipment: { id: string; status: string }): Promise<LogisticsShipment> {
    if (shipment.status === 'Draft') await this.confirm(shipment.id);
    return this.dispatch(shipment.id);
  },
  async dispatch(id: string): Promise<LogisticsShipment> {
    return (await apiClient.post<LogisticsShipment>(`/logistics/shipments/${id}/dispatch`, {})).data;
  },
  async markInTransit(id: string): Promise<LogisticsShipment> {
    return (await apiClient.post<LogisticsShipment>(`/logistics/shipments/${id}/in-transit`, {})).data;
  },
  async trips(status?: string): Promise<Array<{ id: string; tripNumber: string; status: string; destinationName: string }>> {
    return (await apiClient.get(`/logistics/trips${status ? `?status=${encodeURIComponent(status)}` : ''}`)).data;
  },
};

/** Coordinates come back from numeric columns as strings. */
export const toNum = (v: unknown): number | null =>
  v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v);

export const osmUrl = (lat: number, lng: number, zoom = 15) =>
  `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=${zoom}/${lat}/${lng}`;

/** Asks the browser for the current position (null when refused or unavailable). */
export function currentPosition(): Promise<{ latitude: number; longitude: number; accuracy: number } | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  });
}
