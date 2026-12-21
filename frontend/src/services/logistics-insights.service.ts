/**
 * Read models for the logistics advanced-features tabs: carrier scorecard,
 * freight charges, dock doors and yard vehicles (NestJS logistics module).
 */
import apiClient from '@/lib/api-client';

export interface CarrierScore {
  shipments: number;
  active: number;
  delivered: number;
  measured: number;
  onTime: number;
  late: number;
  onTimeRate: number | null;
  failed: number;
  freightCost: number;
  avgCostPerShipment: number;
  avgTransitDays: number | null;
}

export interface CarrierScorecardRow {
  id: string;
  companyCode: string;
  companyName: string;
  companyType: string;
  status: string;
  city?: string | null;
  performanceRating?: number | string | null;
  score: CarrierScore;
}

/** Performance of one carrier (logistics/transport-companies/:id/performance). */
export interface CarrierPerformance extends CarrierScore {
  companyCode: string;
  companyName: string;
  performanceRating: number | string | null;
}

export interface FreightChargeRow {
  id: string;
  shipmentId: string | null;
  chargeType: string;
  chargeName: string;
  totalAmount: number | string | null;
  isPaid: boolean;
  transportCompanyName?: string | null;
  createdAt: string;
}

export interface DockDoorRow {
  id: string;
  doorNo: string;
  doorName: string | null;
  type: string;
  status: string;
  currentVehicle: string | null;
  carrier: string | null;
  waitTime: number | string | null;
  location: string | null;
}

export interface YardVehicleRow {
  id: string;
  vehicleNo: string;
  carrierName: string | null;
  driverName: string | null;
  checkInTime: string | null;
  vehicleType: string;
  status: string;
  appointmentNo: string | null;
  dockAssigned: string | null;
  estimatedDeparture: string | null;
  waitTime: number | string | null;
}

/** Delivery performance (logistics/shipments/delivery-analytics). */
export interface DeliveryMetrics {
  shipments: number;
  delivered: number;
  inTransit: number;
  failed: number;
  measured: number;
  onTime: number;
  late: number;
  onTimeRate: number | null;
  avgTransitHours: number | null;
  totalDistance: number;
  avgDistance: number | null;
  totalCost: number;
  costPerShipment: number | null;
}

export interface DeliveryLane extends DeliveryMetrics {
  lane: string;
  origin: string;
  destination: string;
  rating: 'excellent' | 'good' | 'average' | 'poor' | 'unmeasured';
}

export interface DeliveryAnalytics {
  periodDays: number;
  from: string;
  to: string;
  current: DeliveryMetrics;
  previous: DeliveryMetrics;
  lanes: DeliveryLane[];
  trend: Array<{ month: string; shipments: number; onTime: number; late: number; failed: number; onTimeRate: number | null }>;
  filters: { states: string[]; modes: string[] };
}

export const logisticsInsightsService = {
  async deliveryAnalytics(days: number, state = 'all', mode = 'all'): Promise<DeliveryAnalytics> {
    const params = new URLSearchParams({ days: String(days) });
    if (state !== 'all') params.set('state', state);
    if (mode !== 'all') params.set('mode', mode);
    return (await apiClient.get<DeliveryAnalytics>(`/logistics/shipments/delivery-analytics?${params.toString()}`)).data;
  },

  /** Carriers with their scorecard; `since` (ISO date) limits it to shipments created from then. */
  async carrierScorecard(since?: string): Promise<CarrierScorecardRow[]> {
    return (
      await apiClient.get<CarrierScorecardRow[]>('/logistics/transport-companies/scorecard', {
        params: since ? { since } : undefined,
      })
    ).data;
  },
  async carrierPerformance(id: string): Promise<CarrierPerformance> {
    return (await apiClient.get<CarrierPerformance>(`/logistics/transport-companies/${id}/performance`)).data;
  },
  /** One carrier (transport company) with every stored field. */
  async carrier(id: string): Promise<Record<string, unknown>> {
    return (await apiClient.get<Record<string, unknown>>(`/logistics/transport-companies/${id}`)).data;
  },
  async setCarrierActive(id: string, active: boolean): Promise<void> {
    if (active) await apiClient.post(`/logistics/transport-companies/${id}/activate`);
    else await apiClient.post(`/logistics/transport-companies/${id}/deactivate`);
  },
  async deleteCarrier(id: string): Promise<void> {
    await apiClient.delete(`/logistics/transport-companies/${id}`);
  },
  async freightCharges(): Promise<FreightChargeRow[]> {
    return (await apiClient.get<FreightChargeRow[]>('/logistics/freight-charges')).data;
  },
  async dockDoors(): Promise<DockDoorRow[]> {
    return (await apiClient.get<DockDoorRow[]>('/logistics/dock-doors')).data;
  },
  async yardVehicles(): Promise<YardVehicleRow[]> {
    return (await apiClient.get<YardVehicleRow[]>('/logistics/yard-vehicles')).data;
  },
};
