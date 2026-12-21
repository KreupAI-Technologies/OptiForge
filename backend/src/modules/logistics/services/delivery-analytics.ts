/**
 * Delivery analytics over outbound shipments (logistics_shipments).
 *
 * A shipment belongs to the period in which it was dispatched (or, when it
 * was never dispatched, its planned delivery date). Within that set:
 * - delivered = Delivered / Partially Delivered; failed = Failed / Returned;
 * - on time = delivered on or before the planned delivery day (only shipments
 *   with both dates are measured);
 * - transit = dispatch to actual delivery, in hours;
 * - distance = actual distance, else the estimate; cost = shipment total
 *   amount, else freight charges.
 * Drafts and cancelled shipments are left out.
 */

export interface DeliveryShipment {
  id: string;
  status: string;
  shipmentType?: string | null;
  shipmentMode?: string | null;
  originCity?: string | null;
  destinationCity?: string | null;
  destinationState?: string | null;
  plannedDeliveryDate?: Date | string | null;
  actualDeliveryDate?: Date | string | null;
  dispatchedDate?: Date | string | null;
  estimatedDistance?: number | string | null;
  actualDistance?: number | string | null;
  freightCharges?: number | string | null;
  totalAmount?: number | string | null;
}

export interface DeliveryMetrics {
  shipments: number;
  delivered: number;
  inTransit: number;
  failed: number;
  measured: number;
  onTime: number;
  late: number;
  /** Percent of measured deliveries on time; null when none measured. */
  onTimeRate: number | null;
  /** Mean dispatch-to-delivery hours; null when no delivered shipment has both dates. */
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

export interface DeliveryTrendPoint {
  month: string;
  shipments: number;
  onTime: number;
  late: number;
  failed: number;
  onTimeRate: number | null;
}

const EXCLUDED = new Set(['Draft', 'Cancelled']);
const DELIVERED = new Set(['Delivered', 'Partially Delivered']);
const FAILED = new Set(['Failed', 'Returned']);
const IN_TRANSIT = new Set(['Confirmed', 'Dispatched', 'In Transit', 'Out for Delivery']);

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : 0;
};

const toDate = (v: Date | string | null | undefined): Date | null => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

const dayKey = (d: Date) => d.toISOString().slice(0, 10);
const round = (n: number, places = 1) => Math.round(n * 10 ** places) / 10 ** places;

/** Date that places a shipment in a period. */
export function periodDate(s: DeliveryShipment): Date | null {
  return toDate(s.dispatchedDate) ?? toDate(s.plannedDeliveryDate);
}

export function deliveryMetrics(list: DeliveryShipment[]): DeliveryMetrics {
  let delivered = 0;
  let inTransit = 0;
  let failed = 0;
  let measured = 0;
  let onTime = 0;
  let transitHours = 0;
  let transitCount = 0;
  let totalDistance = 0;
  let distanceCount = 0;
  let totalCost = 0;

  for (const s of list) {
    if (DELIVERED.has(s.status)) delivered += 1;
    else if (FAILED.has(s.status)) failed += 1;
    else if (IN_TRANSIT.has(s.status)) inTransit += 1;

    const planned = toDate(s.plannedDeliveryDate);
    const actual = toDate(s.actualDeliveryDate);
    const dispatched = toDate(s.dispatchedDate);
    if (DELIVERED.has(s.status) && planned && actual) {
      measured += 1;
      if (dayKey(actual) <= dayKey(planned)) onTime += 1;
    }
    if (DELIVERED.has(s.status) && dispatched && actual && actual >= dispatched) {
      transitHours += (actual.getTime() - dispatched.getTime()) / 3_600_000;
      transitCount += 1;
    }
    const distance = num(s.actualDistance) || num(s.estimatedDistance);
    if (distance > 0) {
      totalDistance += distance;
      distanceCount += 1;
    }
    totalCost += num(s.totalAmount) || num(s.freightCharges);
  }

  return {
    shipments: list.length,
    delivered,
    inTransit,
    failed,
    measured,
    onTime,
    late: measured - onTime,
    onTimeRate: measured ? round((onTime / measured) * 100) : null,
    avgTransitHours: transitCount ? round(transitHours / transitCount) : null,
    totalDistance: round(totalDistance),
    avgDistance: distanceCount ? round(totalDistance / distanceCount) : null,
    totalCost: round(totalCost, 2),
    costPerShipment: list.length ? round(totalCost / list.length, 2) : null,
  };
}

export function laneRating(m: DeliveryMetrics): DeliveryLane['rating'] {
  if (m.onTimeRate === null) return 'unmeasured';
  if (m.onTimeRate >= 95) return 'excellent';
  if (m.onTimeRate >= 85) return 'good';
  if (m.onTimeRate >= 70) return 'average';
  return 'poor';
}

export interface DeliveryFilter {
  /** Matches destination state, case-insensitive. */
  state?: string;
  /** Matches shipment mode (Road, Rail, Air, ...), case-insensitive. */
  mode?: string;
}

function matches(s: DeliveryShipment, f: DeliveryFilter): boolean {
  const eq = (a?: string | null, b?: string) => !b || (a ?? '').toLowerCase() === b.toLowerCase();
  return (
    !EXCLUDED.has(s.status) &&
    (s.shipmentType ?? 'Outbound') !== 'Inbound' &&
    eq(s.destinationState, f.state) &&
    eq(s.shipmentMode, f.mode)
  );
}

export function deliveryAnalytics(
  all: DeliveryShipment[],
  days: number,
  filter: DeliveryFilter = {},
  now: Date = new Date(),
) {
  const span = Math.max(1, days) * 86_400_000;
  const from = new Date(now.getTime() - span);
  const prevFrom = new Date(from.getTime() - span);
  const scoped = all.filter((s) => matches(s, filter));
  const within = (s: DeliveryShipment, a: Date, b: Date) => {
    const d = periodDate(s);
    return !!d && d >= a && d < b;
  };
  const current = scoped.filter((s) => within(s, from, now));
  const previous = scoped.filter((s) => within(s, prevFrom, from));

  const lanes = new Map<string, DeliveryShipment[]>();
  for (const s of current) {
    const origin = s.originCity?.trim() || 'Unknown';
    const destination = s.destinationCity?.trim() || 'Unknown';
    const key = `${origin} → ${destination}`;
    lanes.set(key, [...(lanes.get(key) ?? []), s]);
  }

  // Six calendar months ending with the current one.
  const trend: DeliveryTrendPoint[] = [];
  for (let i = 5; i >= 0; i -= 1) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const m = deliveryMetrics(scoped.filter((s) => within(s, start, end)));
    trend.push({
      month: start.toLocaleString('en-US', { month: 'short', year: 'numeric' }),
      shipments: m.shipments,
      onTime: m.onTime,
      late: m.late,
      failed: m.failed,
      onTimeRate: m.onTimeRate,
    });
  }

  const states = [
    ...new Set(all.map((s) => s.destinationState?.trim()).filter((v): v is string => !!v)),
  ].sort();
  const modes = [
    ...new Set(all.map((s) => s.shipmentMode?.trim()).filter((v): v is string => !!v)),
  ].sort();

  return {
    periodDays: days,
    from: from.toISOString(),
    to: now.toISOString(),
    current: deliveryMetrics(current),
    previous: deliveryMetrics(previous),
    lanes: Array.from(lanes.entries())
      .map(([lane, list]): DeliveryLane => {
        const m = deliveryMetrics(list);
        const [origin, destination] = lane.split(' → ');
        return { lane, origin, destination, ...m, rating: laneRating(m) };
      })
      .sort((a, b) => b.shipments - a.shipments),
    trend,
    filters: { states, modes },
  };
}
