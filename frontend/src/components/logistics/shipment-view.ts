/**
 * A shipment as GET /logistics/shipments/:id returns it, shaped for the
 * shipment detail screen. Every value comes from the record; what the record
 * doesn't hold is left empty, never filled with a sample.
 */
export interface ApiShipmentDetail {
  id: string;
  shipmentNumber: string;
  referenceNumber?: string | null;
  trackingNumber?: string | null;
  shipmentType?: string | null;
  shipmentMode?: string | null;
  status: string;
  priority?: string | null;
  salesOrderId?: string | null;
  purchaseOrderId?: string | null;
  originName?: string | null;
  originAddress?: string | null;
  originCity?: string | null;
  originState?: string | null;
  originPostalCode?: string | null;
  originCountry?: string | null;
  originContactPerson?: string | null;
  originContactPhone?: string | null;
  destinationName?: string | null;
  destinationAddress?: string | null;
  destinationCity?: string | null;
  destinationState?: string | null;
  destinationPostalCode?: string | null;
  destinationCountry?: string | null;
  destinationContactPerson?: string | null;
  destinationContactPhone?: string | null;
  transportCompanyName?: string | null;
  vehicleNumber?: string | null;
  driverName?: string | null;
  driverPhone?: string | null;
  totalPackages?: number | string | null;
  totalWeight?: number | string | null;
  weightUnit?: string | null;
  totalVolume?: number | string | null;
  volumeUnit?: string | null;
  freightCharges?: number | string | null;
  insuranceCharges?: number | string | null;
  packagingCharges?: number | string | null;
  handlingCharges?: number | string | null;
  otherCharges?: number | string | null;
  taxAmount?: number | string | null;
  totalAmount?: number | string | null;
  specialInstructions?: string | null;
  deliveredToName?: string | null;
  deliverySignatureUrl?: string | null;
  plannedPickupDate?: string | null;
  plannedDeliveryDate?: string | null;
  actualDeliveryDate?: string | null;
  dispatchedDate?: string | null;
  createdBy?: string | null;
  createdAt: string;
  items?: Array<{
    itemCode: string;
    itemName: string;
    shippedQuantity?: number | string | null;
    orderedQuantity?: number | string | null;
    unit?: string | null;
    weight?: number | string | null;
    volume?: number | string | null;
    batchNumber?: string | null;
  }>;
}

export interface ViewLocation {
  name: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  contactPerson: string;
  contactPhone: string;
}

export interface ShipmentView {
  id: string;
  shipmentNumber: string;
  shipmentDate: string;
  deliveryDate?: string;
  orderNumber: string;
  orderType: 'sales_order' | 'purchase_order' | 'transfer_order' | 'return_order' | 'other';
  carrier: string;
  carrierService: string;
  trackingNumber: string;
  vehicleNumber: string;
  driverName: string;
  driverPhone: string;
  fromLocation: ViewLocation;
  toLocation: ViewLocation;
  items: Array<{ itemCode: string; itemName: string; quantity: number; uom: string; weight: number; volume: number; packageNumber: string }>;
  totalWeight: number;
  weightUnit: string;
  totalVolume: number;
  volumeUnit: string;
  numberOfPackages: number;
  freightCharges: number;
  insuranceCharges: number;
  otherCharges: number;
  totalCharges: number;
  status: 'draft' | 'scheduled' | 'in_transit' | 'delivered' | 'cancelled' | 'failed' | 'returned';
  priority: 'standard' | 'express' | 'urgent';
  specialInstructions: string;
  shipmentType: 'domestic' | 'international';
  podReceived: boolean;
  createdBy: string;
  createdDate: string;
  dispatchedDate?: string;
  deliveredDate?: string;
}

const n = (v: unknown) => Number(v ?? 0) || 0;
const t = (v: string | null | undefined) => v ?? '';
const day = (v: string | null | undefined) => (v ? String(v).slice(0, 10) : '');
const stamp = (v: string | null | undefined) => (v ? new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : undefined);

const STATUS: Record<string, ShipmentView['status']> = {
  Draft: 'draft',
  Confirmed: 'scheduled',
  Dispatched: 'in_transit',
  'In Transit': 'in_transit',
  'Out for Delivery': 'in_transit',
  Delivered: 'delivered',
  'Partially Delivered': 'delivered',
  Cancelled: 'cancelled',
  Failed: 'failed',
  Returned: 'returned',
};

const PRIORITY: Record<string, ShipmentView['priority']> = {
  Low: 'standard',
  Normal: 'standard',
  High: 'express',
  Urgent: 'urgent',
};

function orderTypeOf(s: ApiShipmentDetail): ShipmentView['orderType'] {
  if (s.shipmentType === 'Return') return 'return_order';
  if (s.shipmentType === 'Inter-warehouse') return 'transfer_order';
  if (s.salesOrderId) return 'sales_order';
  if (s.purchaseOrderId) return 'purchase_order';
  return 'other';
}

export function toShipmentView(s: ApiShipmentDetail): ShipmentView {
  const items = (s.items ?? []).map((i) => ({
    itemCode: i.itemCode,
    itemName: i.itemName,
    quantity: n(i.shippedQuantity ?? i.orderedQuantity),
    uom: t(i.unit),
    weight: n(i.weight),
    volume: n(i.volume),
    packageNumber: t(i.batchNumber),
  }));
  const freight = n(s.freightCharges);
  const insurance = n(s.insuranceCharges);
  const other = n(s.packagingCharges) + n(s.handlingCharges) + n(s.otherCharges) + n(s.taxAmount);
  const originCountry = t(s.originCountry);
  const destCountry = t(s.destinationCountry);
  return {
    id: s.id,
    shipmentNumber: s.shipmentNumber,
    shipmentDate: day(s.plannedPickupDate ?? s.dispatchedDate ?? s.createdAt),
    deliveryDate: day(s.actualDeliveryDate ?? s.plannedDeliveryDate) || undefined,
    orderNumber: t(s.referenceNumber),
    orderType: orderTypeOf(s),
    carrier: s.transportCompanyName || 'Not assigned',
    carrierService: t(s.shipmentMode),
    trackingNumber: t(s.trackingNumber),
    vehicleNumber: t(s.vehicleNumber),
    driverName: t(s.driverName),
    driverPhone: t(s.driverPhone),
    fromLocation: {
      name: t(s.originName),
      address: t(s.originAddress),
      city: t(s.originCity),
      state: t(s.originState),
      pincode: t(s.originPostalCode),
      country: originCountry,
      contactPerson: t(s.originContactPerson),
      contactPhone: t(s.originContactPhone),
    },
    toLocation: {
      name: t(s.destinationName),
      address: t(s.destinationAddress),
      city: t(s.destinationCity),
      state: t(s.destinationState),
      pincode: t(s.destinationPostalCode),
      country: destCountry,
      contactPerson: t(s.destinationContactPerson),
      contactPhone: t(s.destinationContactPhone),
    },
    items,
    totalWeight: n(s.totalWeight) || items.reduce((sum, i) => sum + i.weight, 0),
    weightUnit: s.weightUnit || 'kg',
    totalVolume: n(s.totalVolume) || items.reduce((sum, i) => sum + i.volume, 0),
    volumeUnit: s.volumeUnit || 'm³',
    numberOfPackages: n(s.totalPackages),
    freightCharges: freight,
    insuranceCharges: insurance,
    otherCharges: other,
    totalCharges: s.totalAmount == null ? freight + insurance + other : n(s.totalAmount),
    status: STATUS[s.status] ?? 'draft',
    priority: PRIORITY[String(s.priority)] ?? 'standard',
    specialInstructions: t(s.specialInstructions),
    shipmentType: originCountry && destCountry && originCountry !== destCountry ? 'international' : 'domestic',
    podReceived: !!(s.deliverySignatureUrl || s.deliveredToName),
    createdBy: s.createdBy || '—',
    createdDate: stamp(s.createdAt) ?? '',
    dispatchedDate: stamp(s.dispatchedDate),
    deliveredDate: stamp(s.actualDeliveryDate),
  };
}
