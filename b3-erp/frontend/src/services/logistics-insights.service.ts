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

export const logisticsInsightsService = {
  /** Carriers with their scorecard; `since` (ISO date) limits it to shipments created from then. */
  async carrierScorecard(since?: string): Promise<CarrierScorecardRow[]> {
    return (
      await apiClient.get<CarrierScorecardRow[]>('/logistics/transport-companies/scorecard', {
        params: since ? { since } : undefined,
      })
    ).data;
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
