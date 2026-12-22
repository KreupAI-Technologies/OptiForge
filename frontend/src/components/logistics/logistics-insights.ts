import type { FleetVehicle, LogisticsShipment } from '@/services/gps-tracking.service';
import type { DockDoorRow, FreightChargeRow, YardVehicleRow } from '@/services/logistics-insights.service';

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : 0;
};

/** Freight spend by charge type, largest first, with each type's share of the total. */
export function freightBreakdown(charges: FreightChargeRow[]) {
  const byType = new Map<string, number>();
  for (const c of charges) byType.set(c.chargeType || 'Other', (byType.get(c.chargeType || 'Other') ?? 0) + num(c.totalAmount));
  const total = [...byType.values()].reduce((a, b) => a + b, 0);
  const rows = [...byType.entries()]
    .map(([type, amount]) => ({ type, amount, share: total ? Math.round((amount / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.amount - a.amount);
  const shipments = new Set(charges.map((c) => c.shipmentId).filter(Boolean)).size;
  const unpaid = charges.filter((c) => !c.isPaid).reduce((a, c) => a + num(c.totalAmount), 0);
  return { rows, total, shipments, perShipment: shipments ? total / shipments : 0, unpaid };
}

/** Freight spend per calendar month (YYYY-MM), oldest first, last `months` months that have charges. */
export function freightByMonth(charges: FreightChargeRow[], months = 6) {
  const by = new Map<string, number>();
  for (const c of charges) {
    const m = (c.createdAt ?? '').slice(0, 7);
    if (m) by.set(m, (by.get(m) ?? 0) + num(c.totalAmount));
  }
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-months).map(([month, amount]) => ({ month, amount }));
}

const FREE_DOOR = new Set(['available']);
const BUSY_DOOR = new Set(['occupied', 'loading', 'unloading']);
const IN_YARD = new Set(['checked-in', 'waiting', 'at-dock', 'loading']);

/** Dock door occupancy and yard queue. */
export function dockSummary(doors: DockDoorRow[], vehicles: YardVehicleRow[]) {
  const status = (s: string | null | undefined) => (s ?? '').toLowerCase();
  const available = doors.filter((d) => FREE_DOOR.has(status(d.status))).length;
  const occupied = doors.filter((d) => BUSY_DOOR.has(status(d.status))).length;
  const inYard = vehicles.filter((v) => IN_YARD.has(status(v.status)));
  const waiting = inYard.filter((v) => status(v.status) === 'waiting' || status(v.status) === 'checked-in');
  const waits = waiting.map((v) => num(v.waitTime)).filter((w) => w > 0);
  return {
    doors: doors.length,
    available,
    occupied,
    utilisation: doors.length ? Math.round((occupied / doors.length) * 100) : 0,
    inYard: inYard.length,
    waiting,
    avgWait: waits.length ? Math.round(waits.reduce((a, b) => a + b, 0) / waits.length) : 0,
  };
}

/** Fleet counts by what the last GPS fix says. */
export function fleetSummary(fleet: FleetVehicle[]) {
  return {
    vehicles: fleet.length,
    moving: fleet.filter((v) => v.moving).length,
    onTrip: fleet.filter((v) => !!v.trip).length,
    silent: fleet.filter((v) => v.silent).length,
    noFix: fleet.filter((v) => v.latitude == null || v.longitude == null).length,
  };
}

/** Shipment milestones of this carrier, newest first, as an activity feed. */
export function carrierActivity(carrier: Record<string, unknown> | null, shipments: LogisticsShipment[]) {
  const events: Array<{ at: string; text: string }> = [];
  if (carrier?.createdAt) events.push({ at: String(carrier.createdAt), text: 'Carrier added' });
  if (carrier?.updatedAt && carrier.updatedAt !== carrier.createdAt) events.push({ at: String(carrier.updatedAt), text: 'Carrier details last updated' });
  for (const s of shipments) {
    if (s.dispatchedDate) events.push({ at: s.dispatchedDate, text: `${s.shipmentNumber} dispatched to ${s.destinationName ?? s.destinationCity ?? 'destination'}` });
    if (s.actualDeliveryDate) events.push({ at: s.actualDeliveryDate, text: `${s.shipmentNumber} delivered` });
  }
  return events.filter((e) => !Number.isNaN(new Date(e.at).getTime())).sort((a, b) => (b.at ?? '').localeCompare(a.at ?? '')).slice(0, 50);
}

