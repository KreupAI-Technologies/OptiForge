/**
 * The "new shipment" form as a POST /logistics/shipments body, and the freight
 * estimate from the carrier's rate card.
 */
export interface ShipmentFormInput {
  referenceType: string;
  referenceNumber: string;
  trackingNumber: string;
  carrierService: string;
  vehicleNumber: string;
  vehicleType: string;
  driverName: string;
  driverPhone: string;
  driverLicense: string;
  fromWarehouse: string;
  fromAddress: string;
  fromCity: string;
  fromState: string;
  fromPincode: string;
  fromContactPerson: string;
  fromContactPhone: string;
  toCustomer: string;
  toAddress: string;
  toCity: string;
  toState: string;
  toPincode: string;
  toContactPerson: string;
  toContactPhone: string;
  priority: 'standard' | 'express' | 'urgent';
  scheduledPickupDate: string;
  scheduledPickupTime: string;
  expectedDeliveryDate: string;
  expectedDeliveryTime: string;
  shipmentType: string;
  serviceType: string;
  paymentTerms: string;
  insuranceRequired: boolean;
  insuranceValue: number;
  freightCharges: number;
  insuranceCharges: number;
  loadingCharges: number;
  unloadingCharges: number;
  packagingCharges: number;
  otherCharges: number;
  specialInstructions: string;
  remarks: string;
}

export interface ShipmentFormItem {
  itemId?: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  weight: number;
  volume: number;
  packageType: string;
  remarks: string;
}

export interface ShipmentFormRefs {
  transportCompanyId?: string;
  warehouseName?: string;
  salesOrderId?: string;
}

const PRIORITY: Record<string, string> = { standard: 'Normal', express: 'High', urgent: 'Urgent' };
const TYPE: Record<string, string> = {
  'Purchase Order': 'Inbound',
  'Transfer Order': 'Inter-warehouse',
};

const at = (date: string, time: string) => (date ? new Date(`${date}T${time || '00:00'}:00`).toISOString() : undefined);
const opt = (v: string) => (v && v.trim() ? v.trim() : undefined);

export function shipmentBody(f: ShipmentFormInput, items: ShipmentFormItem[], refs: ShipmentFormRefs) {
  const lines = items.filter((i) => i.itemCode.trim() && i.quantity > 0);
  const transportNotes = [
    f.vehicleNumber && `Vehicle ${f.vehicleNumber}${f.vehicleType ? ` (${f.vehicleType})` : ''}`,
    f.driverName && `Driver ${f.driverName}${f.driverPhone ? `, ${f.driverPhone}` : ''}${f.driverLicense ? `, licence ${f.driverLicense}` : ''}`,
    f.carrierService && `Carrier service ${f.carrierService}`,
    `${f.shipmentType}, ${f.serviceType}, ${f.paymentTerms}`,
  ].filter(Boolean);
  return {
    shipmentType: TYPE[f.referenceType] ?? 'Outbound',
    priority: PRIORITY[f.priority] ?? 'Normal',
    shipmentMode: /air/i.test(f.carrierService) ? 'Air' : 'Road',
    referenceNumber: opt(f.referenceNumber),
    trackingNumber: opt(f.trackingNumber),
    salesOrderId: f.referenceType === 'Sales Order' ? refs.salesOrderId : undefined,
    transportCompanyId: refs.transportCompanyId,
    originType: 'Warehouse',
    originId: opt(f.fromWarehouse),
    originName: refs.warehouseName || opt(f.fromWarehouse),
    originAddress: opt(f.fromAddress),
    originCity: opt(f.fromCity),
    originState: opt(f.fromState),
    originPostalCode: opt(f.fromPincode),
    originContactPerson: opt(f.fromContactPerson),
    originContactPhone: opt(f.fromContactPhone),
    destinationType: 'Customer',
    destinationName: f.toCustomer.trim(),
    destinationAddress: opt(f.toAddress),
    destinationCity: opt(f.toCity),
    destinationState: opt(f.toState),
    destinationPostalCode: opt(f.toPincode),
    destinationContactPerson: opt(f.toContactPerson),
    destinationContactPhone: opt(f.toContactPhone),
    plannedPickupDate: at(f.scheduledPickupDate, f.scheduledPickupTime),
    plannedDeliveryDate: at(f.expectedDeliveryDate, f.expectedDeliveryTime),
    totalPackages: lines.reduce((s, i) => s + i.quantity, 0),
    totalWeight: Math.round(lines.reduce((s, i) => s + i.weight * i.quantity, 0) * 100) / 100,
    weightUnit: 'kg',
    declaredValue: f.insuranceRequired && f.insuranceValue > 0 ? f.insuranceValue : undefined,
    requiresInsurance: f.insuranceRequired,
    freightCharges: f.freightCharges || 0,
    insuranceCharges: f.insuranceCharges || 0,
    packagingCharges: f.packagingCharges || 0,
    handlingCharges: (f.loadingCharges || 0) + (f.unloadingCharges || 0),
    otherCharges: f.otherCharges || 0,
    specialInstructions: opt(f.specialInstructions),
    notes: [opt(f.remarks), ...transportNotes].filter(Boolean).join('\n'),
    items: lines.map((i) => ({
      itemId: i.itemId || i.itemCode,
      itemCode: i.itemCode,
      itemName: i.itemName || i.itemCode,
      itemDescription: [i.packageType, i.remarks].filter(Boolean).join(' · ') || undefined,
      orderedQuantity: i.quantity,
      shippedQuantity: i.quantity,
      unit: 'Nos',
      weight: i.weight || 0,
      volume: i.volume || 0,
    })),
  };
}

/** A rate-card line as GET /logistics/carrier-rates returns it. */
export interface CarrierRateLine {
  rateCode: string;
  serviceType: string;
  destination: string;
  baseRate: number;
  perKgRate: number;
  fuelSurcharge: number;
  minWeight: number;
  maxWeight: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
}

/**
 * Freight from the carrier's active rate card for the weight (and destination
 * city when a line names one): base + per-kg x weight, plus fuel surcharge.
 * null when no line applies.
 */
export function estimateFreight(
  rates: CarrierRateLine[],
  shipment: { weightKg: number; destinationCity: string; serviceType?: string; on: Date },
): { amount: number; rateCode: string } | null {
  const city = shipment.destinationCity.trim().toLowerCase();
  const applicable = rates.filter((r) => {
    if (!r.isActive) return false;
    if (new Date(r.effectiveFrom) > shipment.on) return false;
    if (r.effectiveTo && new Date(r.effectiveTo) < shipment.on) return false;
    if (r.maxWeight > 0 && (shipment.weightKg < r.minWeight || shipment.weightKg > r.maxWeight)) return false;
    if (r.destination && city && r.destination.trim().toLowerCase() !== city) return false;
    if (shipment.serviceType && r.serviceType && r.serviceType.toLowerCase() !== shipment.serviceType.toLowerCase()) return false;
    return true;
  });
  // Prefer a line for this destination over a general one.
  applicable.sort((a, b) => Number(!!b.destination) - Number(!!a.destination));
  const r = applicable[0];
  if (!r) return null;
  const base = r.baseRate + r.perKgRate * shipment.weightKg;
  return { amount: Math.round(base * (1 + r.fuelSurcharge / 100)), rateCode: r.rateCode };
}
