import { listStart } from '@/lib/option-lists';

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
      unit: listStart('units'),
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
    if (shipment.serviceType && r.serviceType && (r.serviceType ?? '').toLowerCase() !== (shipment.serviceType ?? '').toLowerCase()) return false;
    return true;
  });
  // Prefer a line for this destination over a general one.
  applicable.sort((a, b) => Number(!!b.destination) - Number(!!a.destination));
  const r = applicable[0];
  if (!r) return null;
  const base = r.baseRate + r.perKgRate * shipment.weightKg;
  return { amount: Math.round(base * (1 + r.fuelSurcharge / 100)), rateCode: r.rateCode };
}

/** A shipment as GET /logistics/shipments/:id returns it (fields the form edits). */
export interface ShipmentRecord {
  shipmentType?: string | null;
  priority?: string | null;
  referenceNumber?: string | null;
  trackingNumber?: string | null;
  salesOrderId?: string | null;
  transportCompanyId?: string | null;
  transportCompanyName?: string | null;
  originId?: string | null;
  originAddress?: string | null;
  originCity?: string | null;
  originState?: string | null;
  originPostalCode?: string | null;
  originContactPerson?: string | null;
  originContactPhone?: string | null;
  destinationName?: string | null;
  destinationAddress?: string | null;
  destinationCity?: string | null;
  destinationState?: string | null;
  destinationPostalCode?: string | null;
  destinationContactPerson?: string | null;
  destinationContactPhone?: string | null;
  plannedPickupDate?: string | null;
  plannedDeliveryDate?: string | null;
  declaredValue?: number | string | null;
  requiresInsurance?: boolean | null;
  freightCharges?: number | string | null;
  insuranceCharges?: number | string | null;
  packagingCharges?: number | string | null;
  handlingCharges?: number | string | null;
  otherCharges?: number | string | null;
  specialInstructions?: string | null;
  notes?: string | null;
  items?: Array<{
    itemId?: string | null;
    itemCode: string;
    itemName: string;
    itemDescription?: string | null;
    shippedQuantity?: number | string | null;
    orderedQuantity?: number | string | null;
    weight?: number | string | null;
    volume?: number | string | null;
  }>;
}

const REFERENCE_FOR: Record<string, string> = { Inbound: 'Purchase Order', 'Inter-warehouse': 'Transfer Order' };
const PRIORITY_FORM: Record<string, ShipmentFormInput['priority']> = { Low: 'standard', Normal: 'standard', High: 'express', Urgent: 'urgent' };
const num = (v: unknown) => Number(v ?? 0) || 0;
const s = (v: string | null | undefined) => v ?? '';

/** Local date and time parts of an ISO timestamp, as the form's date/time inputs hold them. */
function parts(iso: string | null | undefined): [string, string] {
  if (!iso) return ['', ''];
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return ['', ''];
  const p = (x: number) => String(x).padStart(2, '0');
  return [`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, `${p(d.getHours())}:${p(d.getMinutes())}`];
}

/**
 * The edit form for a stored shipment: the inverse of shipmentBody. The
 * transport lines shipmentBody writes into notes (vehicle, driver, carrier
 * service, terms) are read back into their fields; the rest of the notes are
 * the remarks.
 */
export function shipmentToForm(r: ShipmentRecord): {
  form: ShipmentFormInput & { carrier: string };
  items: ShipmentFormItem[];
  refs: ShipmentFormRefs;
} {
  const form = {
    referenceType: REFERENCE_FOR[s(r.shipmentType)] ?? 'Sales Order',
    referenceNumber: s(r.referenceNumber),
    trackingNumber: s(r.trackingNumber),
    carrier: s(r.transportCompanyName),
    carrierService: '',
    vehicleNumber: '',
    vehicleType: '',
    driverName: '',
    driverPhone: '',
    driverLicense: '',
    fromWarehouse: s(r.originId),
    fromAddress: s(r.originAddress),
    fromCity: s(r.originCity),
    fromState: s(r.originState),
    fromPincode: s(r.originPostalCode),
    fromContactPerson: s(r.originContactPerson),
    fromContactPhone: s(r.originContactPhone),
    toCustomer: s(r.destinationName),
    toAddress: s(r.destinationAddress),
    toCity: s(r.destinationCity),
    toState: s(r.destinationState),
    toPincode: s(r.destinationPostalCode),
    toContactPerson: s(r.destinationContactPerson),
    toContactPhone: s(r.destinationContactPhone),
    priority: PRIORITY_FORM[s(r.priority)] ?? 'standard',
    scheduledPickupDate: parts(r.plannedPickupDate)[0],
    scheduledPickupTime: parts(r.plannedPickupDate)[1],
    expectedDeliveryDate: parts(r.plannedDeliveryDate)[0],
    expectedDeliveryTime: parts(r.plannedDeliveryDate)[1],
    shipmentType: 'Domestic',
    serviceType: 'Door to Door',
    paymentTerms: 'Prepaid',
    insuranceRequired: !!r.requiresInsurance || num(r.declaredValue) > 0,
    insuranceValue: num(r.declaredValue),
    freightCharges: num(r.freightCharges),
    insuranceCharges: num(r.insuranceCharges),
    loadingCharges: num(r.handlingCharges),
    unloadingCharges: 0,
    packagingCharges: num(r.packagingCharges),
    otherCharges: num(r.otherCharges),
    specialInstructions: s(r.specialInstructions),
    remarks: '',
  };

  const remarks: string[] = [];
  for (const line of s(r.notes).split('\n')) {
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^Vehicle (.+?)(?: \((.+)\))?$/))) {
      form.vehicleNumber = m[1];
      form.vehicleType = m[2] ?? '';
    } else if ((m = line.match(/^Driver ([^,]+)(?:, (?!licence )([^,]+))?(?:, licence (.+))?$/))) {
      form.driverName = m[1];
      form.driverPhone = m[2] ?? '';
      form.driverLicense = m[3] ?? '';
    } else if ((m = line.match(/^Carrier service (.+)$/))) {
      form.carrierService = m[1];
    } else if ((m = line.match(/^(Domestic|International), (.+), (.+)$/))) {
      form.shipmentType = m[1];
      form.serviceType = m[2];
      form.paymentTerms = m[3];
    } else if (line.trim()) {
      remarks.push(line);
    }
  }
  form.remarks = remarks.join('\n');

  const items: ShipmentFormItem[] = (r.items ?? []).map((i) => {
    const [packageType = '', ...rest] = s(i.itemDescription).split(' · ');
    return {
      itemId: i.itemId ?? undefined,
      itemCode: i.itemCode,
      itemName: i.itemName,
      quantity: num(i.shippedQuantity ?? i.orderedQuantity),
      weight: num(i.weight),
      volume: num(i.volume),
      packageType: packageType || 'Boxes',
      remarks: rest.join(' · '),
    };
  });

  return {
    form,
    items,
    refs: { transportCompanyId: r.transportCompanyId ?? undefined, salesOrderId: r.salesOrderId ?? undefined },
  };
}
