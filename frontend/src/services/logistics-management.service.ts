// Logistics Management Service
// Handles all Logistics related API calls and data management

import { sessionFetch } from '@/lib/session';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

async function apiRequest<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const response = await sessionFetch(`${API_BASE_URL}${endpoint}`, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });
  if (!response.ok) {
    throw new Error(`API Error: ${response.status} ${response.statusText}`);
  }
  return response.json();
}

// ============================================
// ENUMS
// ============================================

export enum ShipmentType {
  INBOUND = 'inbound',
  OUTBOUND = 'outbound',
  TRANSFER = 'transfer',
}

export enum ShipmentMode {
  ROAD = 'road',
  RAIL = 'rail',
  AIR = 'air',
  SEA = 'sea',
  MULTIMODAL = 'multimodal',
}

export enum ShipmentStatus {
  DRAFT = 'draft',
  CONFIRMED = 'confirmed',
  PICKED_UP = 'picked_up',
  IN_TRANSIT = 'in_transit',
  OUT_FOR_DELIVERY = 'out_for_delivery',
  DELIVERED = 'delivered',
  RETURNED = 'returned',
  CANCELLED = 'cancelled',
}

export enum VehicleStatus {
  AVAILABLE = 'available',
  IN_USE = 'in_use',
  UNDER_MAINTENANCE = 'under_maintenance',
  OUT_OF_SERVICE = 'out_of_service',
}

export enum DriverStatus {
  AVAILABLE = 'available',
  ON_TRIP = 'on_trip',
  ON_LEAVE = 'on_leave',
  INACTIVE = 'inactive',
}

export enum CarrierStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  SUSPENDED = 'suspended',
  BLACKLISTED = 'blacklisted',
}

export enum GatePassType {
  INWARD = 'inward',
  OUTWARD = 'outward',
  RETURNABLE = 'returnable',
  NON_RETURNABLE = 'non_returnable',
}

export enum GatePassStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  COMPLETED = 'completed',
  REJECTED = 'rejected',
  CANCELLED = 'cancelled',
}

export enum ExceptionType {
  DELAY = 'delay',
  DAMAGE = 'damage',
  SHORTAGE = 'shortage',
  LOSS = 'loss',
  WRONG_DELIVERY = 'wrong_delivery',
  REFUSED = 'refused',
  ADDRESS_ISSUE = 'address_issue',
}

export enum ExceptionSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

// ============================================
// INTERFACES
// ============================================

export interface Transporter {
  id: string;
  transporterCode: string;
  transporterName: string;
  transporterType: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  gstNumber?: string;
  panNumber?: string;
  status: string;
  rating?: number;
}

export interface LogisticsRoute {
  id: string;
  routeCode: string;
  routeName: string;
  routeType: string;
  originCity: string;
  originState?: string;
  destinationCity: string;
  destinationState?: string;
  distance?: number;
  estimatedTime?: number;
  tollCharges?: number;
  fuelCost?: number;
  status: string;
}

export interface PackagingType {
  id: string;
  packagingCode: string;
  packagingName: string;
  category: string;
  materialType?: string;
  length?: number;
  width?: number;
  height?: number;
  maxWeight?: number;
  tareWeight?: number;
  isReusable: boolean;
}

export interface FreightTerm {
  id: string;
  termCode: string;
  termName: string;
  description?: string;
  incoterm?: string;
  riskTransferPoint?: string;
  costTransferPoint?: string;
}

export interface Port {
  id: string;
  portCode: string;
  portName: string;
  portType: string;
  country: string;
  city?: string;
  timeZone?: string;
  status: string;
}

export interface Vehicle {
  id: string;
  vehicleCode: string;
  vehicleNumber: string;
  vehicleType: string;
  make?: string;
  model?: string;
  year?: number;
  capacityWeight?: number;
  capacityVolume?: number;
  fuelType?: string;
  ownershipType: string;
  status: string;
  currentOdometer?: number;
  insuranceExpiry?: string;
  fitnessExpiry?: string;
  permitExpiry?: string;
  lastMaintenanceDate?: string;
  nextMaintenanceDate?: string;
}

export interface VehicleMaintenance {
  id: string;
  maintenanceCode: string;
  vehicleId: string;
  vehicleNumber?: string;
  maintenanceType: string;
  maintenanceDate: string;
  odometerReading?: number;
  description?: string;
  laborCost?: number;
  partsCost?: number;
  totalCost?: number;
  status: string;
  performedBy?: string;
  vendorName?: string;
  nextServiceDate?: string;
}

export interface FuelRecord {
  id: string;
  fuelCode: string;
  vehicleId: string;
  vehicleNumber?: string;
  fuelDate: string;
  fuelType: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  odometerReading?: number;
  fuelStationName?: string;
  filledBy?: string;
}

export interface Driver {
  id: string;
  driverCode: string;
  driverName: string;
  driverType: string;
  contactPhone?: string;
  email?: string;
  licenseNumber?: string;
  licenseType?: string;
  licenseExpiry?: string;
  dateOfBirth?: string;
  dateOfJoining?: string;
  status: string;
  totalTrips?: number;
  totalDistance?: number;
  rating?: number;
  currentVehicle?: string;
}

export interface DriverAssignment {
  id: string;
  assignmentCode: string;
  driverId: string;
  driverName?: string;
  vehicleId?: string;
  vehicleNumber?: string;
  tripId?: string;
  assignmentDate: string;
  assignmentType: string;
  startTime?: string;
  endTime?: string;
  status: string;
}

export interface DriverCompliance {
  id: string;
  complianceCode: string;
  driverId: string;
  driverName?: string;
  complianceType: string;
  documentNumber?: string;
  issueDate?: string;
  expiryDate?: string;
  status: string;
  verifiedBy?: string;
  verifiedAt?: string;
  remarks?: string;
}

export interface Carrier {
  id: string;
  carrierCode: string;
  carrierName: string;
  carrierType: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  serviceArea?: string[];
  transportModes?: string[];
  status: string;
  rating?: number;
  totalShipments?: number;
  onTimeDeliveryRate?: number;
  damageRate?: number;
}

export interface CarrierRate {
  id: string;
  rateCode: string;
  carrierId: string;
  carrierName?: string;
  rateType: string;
  originCity?: string;
  destinationCity?: string;
  vehicleType?: string;
  weightFrom?: number;
  weightTo?: number;
  baseRate: number;
  perKgRate?: number;
  perKmRate?: number;
  minCharge?: number;
  fuelSurcharge?: number;
  effectiveFrom: string;
  effectiveTo?: string;
  status: string;
}

export interface CarrierContract {
  id: string;
  contractCode: string;
  carrierId: string;
  carrierName?: string;
  contractName: string;
  contractType: string;
  startDate: string;
  endDate: string;
  contractValue?: number;
  minCommitment?: number;
  maxCommitment?: number;
  paymentTerms?: string;
  status: string;
}

export interface CarrierPerformance {
  id: string;
  carrierId: string;
  carrierName?: string;
  periodStart: string;
  periodEnd: string;
  totalShipments: number;
  onTimeDeliveries: number;
  delayedDeliveries: number;
  damagedShipments: number;
  lostShipments: number;
  onTimePercentage?: number;
  damagePercentage?: number;
  overallRating?: number;
}

export interface LogisticsShipment {
  id: string;
  shipmentCode: string;
  shipmentNumber: string;
  shipmentType: string;
  shipmentMode: string;
  originAddress?: string;
  originCity?: string;
  originState?: string;
  originPincode?: string;
  destinationAddress?: string;
  destinationCity?: string;
  destinationState?: string;
  destinationPincode?: string;
  shipmentDate: string;
  expectedDeliveryDate?: string;
  deliveryDate?: string;
  carrierId?: string;
  carrierName?: string;
  vehicleNumber?: string;
  driverName?: string;
  totalWeight?: number;
  totalVolume?: number;
  totalPackages?: number;
  freightValue?: number;
  insuranceValue?: number;
  status: string;
  trackingNumber?: string;
  podReceived?: boolean;
  podDocument?: string;
  isDelayed?: boolean;
  delayReason?: string;
  items?: LogisticsShipmentItem[];
  trackingHistory?: LogisticsShipmentTracking[];
  exceptions?: LogisticsDeliveryException[];
}

export interface LogisticsShipmentItem {
  id: string;
  shipmentId: string;
  lineNumber: number;
  productCode?: string;
  productName: string;
  description?: string;
  quantity: number;
  unit: string;
  packageCount: number;
  packageType?: string;
  weight?: number;
  volume?: number;
  unitValue?: number;
  totalValue?: number;
  isHazardous?: boolean;
}

export interface LogisticsShipmentTracking {
  id: string;
  trackingCode: string;
  shipmentId: string;
  eventDateTime: string;
  eventType: string;
  eventStatus: string;
  location?: string;
  city?: string;
  state?: string;
  description?: string;
  updatedByName?: string;
  source?: string;
}

export interface LogisticsDeliveryException {
  id: string;
  exceptionCode: string;
  shipmentId: string;
  exceptionType: string;
  severity: string;
  exceptionDateTime: string;
  location?: string;
  description: string;
  rootCause?: string;
  affectedQuantity?: number;
  affectedValue?: number;
  status: string;
  resolutionType?: string;
  resolutionDetails?: string;
  resolvedAt?: string;
}

export interface TripPlan {
  id: string;
  tripCode: string;
  tripName?: string;
  tripType: string;
  tripDate: string;
  vehicleId?: string;
  vehicleNumber?: string;
  driverId?: string;
  driverName?: string;
  startLocation?: string;
  endLocation?: string;
  plannedDistance?: number;
  actualDistance?: number;
  plannedDuration?: number;
  actualDuration?: number;
  fuelAllowance?: number;
  status: string;
  stops?: any[];
  shipmentIds?: string[];
}

export interface LoadPlan {
  id: string;
  loadCode: string;
  loadName?: string;
  loadType: string;
  planDate: string;
  vehicleId?: string;
  vehicleNumber?: string;
  vehicleCapacity?: number;
  plannedWeight?: number;
  actualWeight?: number;
  utilizationPercent?: number;
  status: string;
  shipmentIds?: string[];
}

export interface DispatchBoard {
  id: string;
  dispatchCode: string;
  shipmentId?: string;
  shipmentNumber?: string;
  dispatchDate: string;
  dispatchTime?: string;
  scheduledPickup?: string;
  scheduledDelivery?: string;
  vehicleNumber?: string;
  driverName?: string;
  dispatchStatus: string;
  priority: string;
  notes?: string;
}

export interface DockSchedule {
  id: string;
  scheduleCode: string;
  warehouseId?: string;
  warehouseName?: string;
  dockNumber: string;
  dockType: string;
  scheduledDate: string;
  scheduledTime: string;
  duration?: number;
  shipmentId?: string;
  shipmentNumber?: string;
  carrierName?: string;
  vehicleNumber?: string;
  status: string;
  actualArrival?: string;
  actualDeparture?: string;
}

export interface YardManagement {
  id: string;
  yardCode: string;
  warehouseId?: string;
  warehouseName?: string;
  yardZone?: string;
  spotNumber?: string;
  vehicleNumber?: string;
  trailerNumber?: string;
  driverName?: string;
  checkInTime: string;
  checkOutTime?: string;
  status: string;
  purpose?: string;
  shipmentId?: string;
}

export interface FreightQuote {
  id: string;
  quoteCode: string;
  quoteDate: string;
  carrierId?: string;
  carrierName?: string;
  transportMode: string;
  originCity?: string;
  destinationCity?: string;
  weight?: number;
  volume?: number;
  quoteAmount: number;
  transitDays?: number;
  validUntil?: string;
  quoteStatus: string;
}

export interface FreightBooking {
  id: string;
  bookingCode: string;
  bookingDate: string;
  quoteId?: string;
  carrierId?: string;
  carrierName?: string;
  transportMode: string;
  originCity?: string;
  destinationCity?: string;
  pickupDate?: string;
  expectedDelivery?: string;
  bookedAmount: number;
  bookingStatus: string;
}

export interface FreightInvoice {
  id: string;
  invoiceCode: string;
  invoiceNumber: string;
  invoiceDate: string;
  carrierId?: string;
  carrierName?: string;
  invoiceType: string;
  shipmentIds?: string[];
  freightAmount: number;
  fuelSurcharge?: number;
  otherCharges?: number;
  taxAmount?: number;
  totalAmount: number;
  dueDate?: string;
  invoiceStatus: string;
  paidAmount?: number;
  paidDate?: string;
}

export interface FreightAudit {
  id: string;
  auditCode: string;
  invoiceId?: string;
  invoiceNumber?: string;
  auditDate: string;
  auditedBy?: string;
  invoicedAmount: number;
  calculatedAmount: number;
  discrepancyAmount?: number;
  discrepancyReason?: string;
  auditStatus: string;
  adjustmentType?: string;
  adjustedAmount?: number;
}

export interface GatePass {
  id: string;
  gatePassCode: string;
  gatePassNumber: string;
  gatePassType: string;
  passDate: string;
  passTime?: string;
  vehicleNumber?: string;
  driverName?: string;
  driverPhone?: string;
  visitorName?: string;
  visitorCompany?: string;
  purpose: string;
  approvedBy?: string;
  approverName?: string;
  status: string;
  checkInTime?: string;
  checkOutTime?: string;
  expectedReturnDate?: string;
  actualReturnDate?: string;
  remarks?: string;
  items?: GatePassItem[];
}

export interface GatePassItem {
  id: string;
  gatePassId: string;
  lineNumber: number;
  itemType: string;
  itemCode?: string;
  itemName: string;
  description?: string;
  quantity: number;
  unit: string;
  value?: number;
  serialNumbers?: string[];
  isReturnable: boolean;
  returnedQuantity?: number;
  returnedDate?: string;
}

export interface LogisticsSettings {
  id: string;
  companyId: string;
  autoGenerateShipmentCode: boolean;
  shipmentCodePrefix?: string;
  shipmentCodeLength?: number;
  autoGenerateGatePassCode: boolean;
  gatePassCodePrefix?: string;
  defaultShipmentMode?: string;
  defaultCarrierId?: string;
  enableGpsTracking: boolean;
  trackingUpdateInterval?: number;
  enableAutoAlerts: boolean;
  delayAlertThreshold?: number;
  requirePodForDelivery: boolean;
  requireGatePassApproval: boolean;
}

export interface LogisticsDashboard {
  summary: {
    totalShipments: number;
    pendingShipments: number;
    inTransitShipments: number;
    deliveredThisMonth: number;
    activeVehicles: number;
    activeDrivers: number;
    activeCarriers: number;
    openExceptions: number;
    todayDispatches: number;
    pendingGatePasses: number;
  };
}

// ============================================
// SERVICE CLASS
// ============================================

class LogisticsManagementService {
  // ============================================
  // DASHBOARD
  // ============================================

  static async getDashboard(): Promise<LogisticsDashboard> {
    // Backend controller route: @Controller('logistics/management') -> @Get('dashboard')
    // Returns { summary: {...} } with real Prisma counts.
    const res = await apiRequest<{ summary?: Record<string, any> }>(
      '/logistics/management/dashboard'
    );
    const s = (res && typeof res === 'object' && res.summary) ? res.summary : {};
    const num = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
    return {
      summary: {
        totalShipments: num(s.totalShipments),
        pendingShipments: num(s.pendingShipments),
        inTransitShipments: num(s.inTransitShipments),
        deliveredThisMonth: num(s.deliveredThisMonth),
        activeVehicles: num(s.activeVehicles),
        activeDrivers: num(s.activeDrivers),
        activeCarriers: num(s.activeCarriers),
        openExceptions: num(s.openExceptions),
        todayDispatches: num(s.todayDispatches),
        pendingGatePasses: num(s.pendingGatePasses),
      },
    };
  }

  // ============================================
  // TRANSPORTERS
  // ============================================

  static async getTransporters(filters?: {
    transporterType?: string;
    status?: string;
    search?: string;
  }): Promise<Transporter[]> {
    throw new Error('API not implemented');
  }

  static async getTransporterById(id: string): Promise<Transporter | null> {
    throw new Error('API not implemented');
  }

  // ============================================
  // ROUTES
  // ============================================

  static async getRoutes(filters?: {
    routeType?: string;
    status?: string;
    originCity?: string;
    destinationCity?: string;
  }): Promise<LogisticsRoute[]> {
    throw new Error('API not implemented');
  }

  // ============================================
  // VEHICLES
  // ============================================

  static async getVehicles(filters?: {
    vehicleType?: string;
    status?: string;
    ownershipType?: string;
  }): Promise<Vehicle[]> {
    throw new Error('API not implemented');
  }

  static async getVehicleById(id: string): Promise<Vehicle | null> {
    throw new Error('API not implemented');
  }

  // ============================================
  // DRIVERS
  // ============================================

  static async getDrivers(filters?: {
    status?: string;
    driverType?: string;
    search?: string;
  }): Promise<Driver[]> {
    throw new Error('API not implemented');
  }

  static async getDriverById(id: string): Promise<Driver | null> {
    throw new Error('API not implemented');
  }

  // ============================================
  // CARRIERS
  // ============================================

  static async getCarriers(filters?: {
    carrierType?: string;
    status?: string;
    search?: string;
  }): Promise<Carrier[]> {
    throw new Error('API not implemented');
  }

  static async getCarrierById(id: string): Promise<Carrier | null> {
    throw new Error('API not implemented');
  }

  // ============================================
  // SHIPMENTS
  // ============================================

  static async getShipments(filters?: {
    shipmentType?: string;
    shipmentMode?: string;
    status?: string;
    carrierId?: string;
  }): Promise<LogisticsShipment[]> {
    throw new Error('API not implemented');
  }

  static async getShipmentById(id: string): Promise<LogisticsShipment | null> {
    throw new Error('API not implemented');
  }

  static async trackShipment(trackingNumber: string): Promise<LogisticsShipmentTracking[]> {
    throw new Error('API not implemented');
  }

  // ============================================
  // GATE PASSES
  // ============================================

  static async getGatePasses(filters?: {
    gatePassType?: string;
    status?: string;
  }): Promise<GatePass[]> {
    // Backend controller route: @Controller('api/logistics/gate-pass')
    // Response envelope: { success: boolean; data: GatePass[] }
    const res = await apiRequest<{ success?: boolean; data?: any[] }>(
      '/api/logistics/gate-pass'
    );
    const rows = Array.isArray(res?.data) ? res.data : Array.isArray(res as any) ? (res as any) : [];
    return (rows as any[]).map((g: any) => ({
      id: String(g?.id ?? ''),
      gatePassCode: g?.gatePassCode ?? g?.referenceId ?? g?.gatePassNumber ?? '',
      gatePassNumber: g?.gatePassNumber ?? g?.referenceId ?? '',
      gatePassType: g?.gatePassType ?? g?.type ?? '',
      passDate: g?.passDate ?? g?.createdAt ?? '',
      passTime: g?.passTime ?? undefined,
      vehicleNumber: g?.vehicleNumber ?? g?.vehicle ?? undefined,
      driverName: g?.driverName ?? g?.driver ?? undefined,
      driverPhone: g?.driverPhone ?? undefined,
      purpose: g?.purpose ?? '',
      approvedBy: g?.approvedBy ?? undefined,
      approverName: g?.approverName ?? undefined,
      status: g?.status ?? '',
      checkInTime: g?.checkInTime ?? undefined,
      checkOutTime: g?.checkOutTime ?? undefined,
      expectedReturnDate: g?.expectedReturnDate ?? undefined,
      actualReturnDate: g?.actualReturnDate ?? undefined,
      remarks: g?.remarks ?? undefined,
    })) as GatePass[];
  }

  static async getGatePassById(id: string): Promise<GatePass | null> {
    throw new Error('API not implemented');
  }

  static async approveGatePass(id: string): Promise<boolean> {
    throw new Error('API not implemented');
  }

  // ============================================
  // DELIVERY EXCEPTIONS
  // ============================================

  static async getDeliveryExceptions(filters?: {
    shipmentId?: string;
    exceptionType?: string;
    severity?: string;
    status?: string;
  }): Promise<LogisticsDeliveryException[]> {
    throw new Error('API not implemented');
  }

  // ============================================
  // DISPATCH BOARD
  // ============================================

  static async getDispatchBoard(filters?: {
    dispatchStatus?: string;
    priority?: string;
    date?: string;
  }): Promise<DispatchBoard[]> {
    throw new Error('API not implemented');
  }

  // ============================================
  // DOCK SCHEDULING
  // ============================================

  static async getDockSchedules(filters?: {
    warehouseId?: string;
    dockType?: string;
    status?: string;
    date?: string;
  }): Promise<DockSchedule[]> {
    throw new Error('API not implemented');
  }

  // ============================================
  // FREIGHT MANAGEMENT
  // ============================================

  static async getFreightQuotes(filters?: {
    quoteStatus?: string;
    transportMode?: string;
  }): Promise<FreightQuote[]> {
    throw new Error('API not implemented');
  }

  static async getFreightInvoices(filters?: {
    invoiceStatus?: string;
    carrierId?: string;
  }): Promise<FreightInvoice[]> {
    throw new Error('API not implemented');
  }

  // ============================================
  // ANALYTICS & REPORTS
  // ============================================

  static async getDeliveryPerformanceReport(startDate: string, endDate: string): Promise<{
    totalDeliveries: number;
    onTimeDeliveries: number;
    delayedDeliveries: number;
    onTimePercentage: number;
    byCarrier: Record<string, { total: number; onTime: number; delayed: number }>;
  }> {
    throw new Error('API not implemented');
  }

  static async getFreightSpendAnalysis(startDate: string, endDate: string): Promise<{
    totalSpend: number;
    byCarrier: Record<string, number>;
    byMode: Record<string, number>;
    invoiceCount: number;
  }> {
    throw new Error('API not implemented');
  }
}

export default LogisticsManagementService;
