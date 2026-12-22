/**
 * Supply chain views from recorded documents: purchase orders and goods
 * receipts (inbound, lead times) and logistics shipments (outbound). Pure,
 * so the screens and the tests agree. Nothing is generated.
 */
import type { Milestone, Order, OrderStatus } from './LeadTimeTimeline';

const DAY = 86_400_000;

const time = (v: unknown): number => {
  const t = new Date(String(v ?? '')).getTime();
  return Number.isFinite(t) ? t : 0;
};
const iso = (t: number) => (t ? new Date(t).toISOString().slice(0, 10) : '');
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Purchase orders that commit the company to a supplier. */
export const COMMITTED_PO = new Set(['Approved', 'In Progress', 'Partially Received', 'Fully Received', 'Closed']);
const RECEIVED_PO = new Set(['Fully Received', 'Closed']);
const VOID_GRN = new Set(['Draft', 'Cancelled', 'Rejected']);

function grnDates(grns: any[], po: any): number[] {
  return grns
    .filter((g) => (g.purchaseOrderId === po.id || (g.purchaseOrderNumber ?? g.poNumber) === po.poNumber) && !VOID_GRN.has(g.status))
    .map((g) => time(g.receiptDateTime) || time(g.grnDate))
    .filter(Boolean)
    .sort((a, b) => a - b);
}

/**
 * One timeline per committed purchase order: ordered, approved, first
 * receipt, fully received, against the PO's delivery date. Variance is
 * days late (positive) or early (negative); open orders past their date
 * count their lateness so far. Urgency is derived from lateness.
 */
export function leadTimeOrders(pos: any[], grns: any[], now = new Date()): Order[] {
  const today = now.getTime();
  return pos
    .filter((po) => COMMITTED_PO.has(po.status) && time(po.poDate))
    .map((po) => {
      const ordered = time(po.poDate);
      const due = time(po.deliveryDate);
      const approved = time(po.approvedAt);
      const receipts = grnDates(grns, po);
      const received = RECEIVED_PO.has(po.status);
      const lastReceipt = receipts.length ? receipts[receipts.length - 1] : 0;
      const delivered = received ? lastReceipt || time(po.updatedAt) : 0;
      const lateDays = due ? Math.round(((delivered || today) - due) / DAY) : 0;
      const status: OrderStatus = received
        ? 'delivered'
        : due && today > due
          ? 'delayed'
          : receipts.length
            ? 'in-transit'
            : 'processing';
      const milestone = (id: string, name: string, expected: number, actual: number, done: boolean, current: boolean): Milestone => ({
        id,
        name,
        expectedDate: iso(expected),
        actualDate: actual ? iso(actual) : undefined,
        status: done ? 'completed' : current ? (expected && today > expected ? 'delayed' : 'current') : expected && today > expected ? 'delayed' : 'upcoming',
      });
      const milestones: Milestone[] = [
        milestone('ordered', 'Ordered', ordered, ordered, true, false),
        milestone('approved', 'Approved', ordered, approved, Boolean(approved), !approved),
        milestone('first-receipt', 'First receipt', due, receipts[0] ?? 0, receipts.length > 0, Boolean(approved) && !receipts.length),
        milestone('received', 'Fully received', due, delivered, received, receipts.length > 0 && !received),
      ];
      const items: any[] = Array.isArray(po.items) ? po.items : [];
      const planned = due ? Math.round((due - ordered) / DAY) : 0;
      return {
        id: String(po.id),
        poNumber: String(po.poNumber ?? po.id),
        vendor: String(po.vendorName ?? po.vendorCode ?? '—'),
        item: items.length ? `${items[0].itemName ?? items[0].itemCode}${items.length > 1 ? ` +${items.length - 1} more` : ''}` : '—',
        quantity: items.reduce((s, i) => s + num(i.orderedQuantity), 0),
        orderDate: iso(ordered),
        expectedDelivery: iso(due),
        actualDelivery: delivered ? iso(delivered) : undefined,
        status,
        leadTimeDays: planned,
        actualLeadTimeDays: delivered ? Math.round((delivered - ordered) / DAY) : undefined,
        variance: due && (received || today > due) ? lateDays : 0,
        milestones,
        priority: lateDays > 14 && !received ? 'critical' : lateDays > 0 && !received ? 'high' : due && due - today < 7 * DAY && !received ? 'medium' : 'low',
      } as Order;
    })
    .sort((a, b) => b.variance - a.variance);
}

// ---------------------------------------------------------------------------
// Flow: inbound purchase orders by supplier, outbound shipments by status
// ---------------------------------------------------------------------------

export interface InboundSupplier {
  vendor: string;
  openOrders: number;
  openValue: number;
  late: number;
  nextDue: string | null;
  poIds: string[];
}

export interface OutboundShipment {
  id: string;
  number: string;
  customer: string;
  destination: string;
  status: string;
  expected: string;
  late: boolean;
  carrier: string;
}

export interface SupplyFlowView {
  inbound: InboundSupplier[];
  outbound: OutboundShipment[];
  outboundByStatus: { status: string; count: number }[];
  totals: { openPOs: number; openValue: number; latePOs: number; inTransit: number; lateShipments: number };
}

const OPEN_PO = new Set(['Approved', 'In Progress', 'Partially Received']);
const OPEN_SHIPMENT = new Set(['Pending', 'Dispatched', 'In Transit']);

export function supplyFlow(pos: any[], shipments: any[], now = new Date()): SupplyFlowView {
  const today = now.getTime();
  const byVendor = new Map<string, InboundSupplier>();
  for (const po of pos) {
    if (!OPEN_PO.has(po.status)) continue;
    const key = String(po.vendorName ?? po.vendorCode ?? '—');
    const row = byVendor.get(key) ?? { vendor: key, openOrders: 0, openValue: 0, late: 0, nextDue: null, poIds: [] };
    const due = time(po.deliveryDate);
    row.openOrders += 1;
    row.openValue += num(po.totalAmount);
    if (due && due < today) row.late += 1;
    if (due && due >= today && (!row.nextDue || iso(due) < row.nextDue)) row.nextDue = iso(due);
    row.poIds.push(String(po.id));
    byVendor.set(key, row);
  }
  const inbound = Array.from(byVendor.values()).sort((a, b) => b.late - a.late || b.openValue - a.openValue);

  const outbound: OutboundShipment[] = shipments
    .filter((s) => OPEN_SHIPMENT.has(s.status))
    .map((s) => {
      const due = time(s.expectedDeliveryDate);
      return {
        id: String(s.id),
        number: String(s.shipmentNumber ?? s.id),
        customer: String(s.customerName ?? '—'),
        destination: [s.city, s.state, s.country].filter(Boolean).join(', ') || String(s.deliveryAddress ?? '—'),
        status: String(s.status),
        expected: iso(due),
        late: Boolean(due && due < today),
        carrier: String(s.carrierName ?? '—'),
      };
    })
    .sort((a, b) => Number(b.late) - Number(a.late) || (a.expected ?? '').localeCompare(b.expected ?? ''));

  const counts = new Map<string, number>();
  for (const s of shipments) counts.set(String(s.status), (counts.get(String(s.status)) ?? 0) + 1);

  return {
    inbound,
    outbound,
    outboundByStatus: Array.from(counts.entries()).map(([status, count]) => ({ status, count })),
    totals: {
      openPOs: inbound.reduce((s, r) => s + r.openOrders, 0),
      openValue: inbound.reduce((s, r) => s + r.openValue, 0),
      latePOs: inbound.reduce((s, r) => s + r.late, 0),
      inTransit: outbound.filter((s) => s.status === 'In Transit' || s.status === 'Dispatched').length,
      lateShipments: outbound.filter((s) => s.late).length,
    },
  };
}
