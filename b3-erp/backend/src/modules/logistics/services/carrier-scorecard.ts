/**
 * Carrier scorecard computed from the company's own shipments and freight
 * charges. The transport_companies counters (totalShipmentsHandled,
 * onTimeDeliveries, ...) are never maintained, so performance is derived
 * here instead of read from them.
 */

export interface ScorecardShipment {
  id: string;
  transportCompanyId: string | null;
  status: string;
  plannedDeliveryDate?: Date | string | null;
  actualDeliveryDate?: Date | string | null;
  dispatchedDate?: Date | string | null;
  freightCharges?: number | string | null;
}

export interface ScorecardCharge {
  shipmentId: string | null;
  transportCompanyId: string | null;
  totalAmount: number | string | null;
}

export interface CarrierScore {
  shipments: number;
  active: number;
  delivered: number;
  /** Delivered shipments that had both a planned and an actual delivery date. */
  measured: number;
  onTime: number;
  late: number;
  /** Percentage of measured deliveries on or before the planned day; null when none measured. */
  onTimeRate: number | null;
  failed: number;
  freightCost: number;
  avgCostPerShipment: number;
  /** Mean days from dispatch to delivery; null when no delivered shipment has both dates. */
  avgTransitDays: number | null;
}

const DELIVERED = new Set(['Delivered', 'Partially Delivered']);
const FAILED = new Set(['Failed', 'Returned']);
const ACTIVE = new Set(['Confirmed', 'Dispatched', 'In Transit', 'Out for Delivery']);

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : 0;
};

const day = (v: Date | string | null | undefined): string | null => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

const round = (n: number, places = 2) => Math.round(n * 10 ** places) / 10 ** places;

export function emptyScore(): CarrierScore {
  return {
    shipments: 0,
    active: 0,
    delivered: 0,
    measured: 0,
    onTime: 0,
    late: 0,
    onTimeRate: null,
    failed: 0,
    freightCost: 0,
    avgCostPerShipment: 0,
    avgTransitDays: null,
  };
}

/**
 * Scores every carrier that appears on a shipment or a charge. Cancelled and
 * draft shipments are not counted. A shipment's cost is the sum of its freight
 * charge rows, or its own freightCharges field when it has none; charges with no
 * shipment count against the carrier named on the charge.
 */
export function scoreCarriers(
  shipments: ScorecardShipment[],
  charges: ScorecardCharge[],
): Map<string, CarrierScore> {
  const out = new Map<string, CarrierScore>();
  const scoreOf = (id: string) => {
    let s = out.get(id);
    if (!s) out.set(id, (s = emptyScore()));
    return s;
  };

  const chargesByShipment = new Map<string, number>();
  for (const c of charges) {
    if (c.shipmentId) {
      chargesByShipment.set(
        c.shipmentId,
        (chargesByShipment.get(c.shipmentId) ?? 0) + num(c.totalAmount),
      );
    } else if (c.transportCompanyId) {
      scoreOf(c.transportCompanyId).freightCost += num(c.totalAmount);
    }
  }

  const transit = new Map<string, number[]>();
  for (const sh of shipments) {
    if (!sh.transportCompanyId || sh.status === 'Draft' || sh.status === 'Cancelled') continue;
    const s = scoreOf(sh.transportCompanyId);
    s.shipments++;
    if (ACTIVE.has(sh.status)) s.active++;
    if (FAILED.has(sh.status)) s.failed++;
    s.freightCost += chargesByShipment.has(sh.id)
      ? chargesByShipment.get(sh.id)!
      : num(sh.freightCharges);
    if (!DELIVERED.has(sh.status)) continue;
    s.delivered++;
    const planned = day(sh.plannedDeliveryDate);
    const actual = day(sh.actualDeliveryDate);
    if (planned && actual) {
      s.measured++;
      if (actual <= planned) s.onTime++;
      else s.late++;
    }
    const from = sh.dispatchedDate ? new Date(sh.dispatchedDate).getTime() : NaN;
    const to = sh.actualDeliveryDate ? new Date(sh.actualDeliveryDate).getTime() : NaN;
    if (Number.isFinite(from) && Number.isFinite(to) && to >= from) {
      const list = transit.get(sh.transportCompanyId) ?? [];
      list.push((to - from) / 86_400_000);
      transit.set(sh.transportCompanyId, list);
    }
  }

  for (const [id, s] of out) {
    s.freightCost = round(s.freightCost);
    s.onTimeRate = s.measured ? round((s.onTime / s.measured) * 100, 1) : null;
    s.avgCostPerShipment = s.shipments ? round(s.freightCost / s.shipments) : 0;
    const days = transit.get(id);
    s.avgTransitDays = days?.length
      ? round(days.reduce((a, b) => a + b, 0) / days.length, 1)
      : null;
  }
  return out;
}
