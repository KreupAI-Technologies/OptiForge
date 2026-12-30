/**
 * How logistics records read on the shipping, trip, driver and vehicle screens.
 *
 * The API stores a shipment with ids for its vehicle and driver and keeps no
 * running totals on drivers or vehicles, so those are looked up and worked out
 * from the trips and shipments here.
 */
import { dateText, percentOf } from './date-text';

type Row = Record<string, any>;

const num = (v: unknown): number => Number(v) || 0;
const time = (v: unknown): number => (v ? new Date(v as string).getTime() : NaN);
const round1 = (n: number): number => Math.round(n * 10) / 10;
const DAY = 86_400_000;
/** '' for a date that is not known yet, so a screen can leave its line out. */
const day = (v: unknown): string => (v ? dateText(String(v)) : '');

export interface Fleet {
  vehicle: (id: unknown) => string;
  driver: (id: unknown) => string;
}

export const fleetNames = (vehicles: readonly Row[], drivers: readonly Row[]): Fleet => {
  const v = new Map(vehicles.map((x) => [x.id, x.registrationNumber ?? x.vehicleCode ?? '']));
  const d = new Map(drivers.map((x) => [x.id, x.fullName ?? '']));
  return { vehicle: (id) => v.get(id) ?? '', driver: (id) => d.get(id) ?? '' };
};

const place = (city: unknown, state: unknown, name: unknown): string =>
  [city, state].filter(Boolean).join(', ') || String(name ?? '');

export function shipmentView(s: Row, fleet: Fleet) {
  const items: Row[] = Array.isArray(s.items) ? s.items : [];
  return {
    orderNumber: String(s.referenceNumber ?? ''),
    sender: String(s.originName ?? ''),
    receiver: String(s.destinationName ?? ''),
    carrier: String(s.transportCompanyName ?? ''),
    origin: place(s.originCity, s.originState, s.originName),
    destination: place(s.destinationCity, s.destinationState, s.destinationName),
    shippedOn: day(s.dispatchedDate ?? s.actualPickupDate),
    expectedOn: day(s.estimatedDeliveryDate ?? s.plannedDeliveryDate),
    deliveredOn: day(s.actualDeliveryDate),
    /** Lines of goods, or packages when the lines were not entered. */
    itemCount: items.length || num(s.totalPackages),
    quantity: items.reduce((sum, i) => sum + num(i.shippedQuantity ?? i.orderedQuantity), 0),
    value: num(s.declaredValue),
    vehicle: fleet.vehicle(s.vehicleId),
    driver: fleet.driver(s.driverId),
  };
}

export interface TripFigures {
  trips: number;
  completed: number;
  cancelled: number;
  active: number;
  completionRate: number;
  distance: number;
  averageDistance: number;
  onTime: number;
  late: number;
  onTimeRate: number;
  /** Average hours late, over the late trips. */
  averageDelay: number;
  /** Freight charged for the shipments carried. */
  revenue: number;
  fuelCost: number;
  maintenanceCost: number;
  cost: number;
  averageSpeed: number;
  incidents: number;
  activeDays: number;
  /** Load carried on the trips, in the unit the trips use. */
  averageLoad: number;
}

const perUnit = (a: number, b: number): number => (b > 0 ? round1(a / b) : 0);

export function tripFigures(trips: readonly Row[], shipments: readonly Row[]): TripFigures {
  const ids = new Set(trips.map((t) => t.id));
  const done = trips.filter((t) => t.status === 'Completed');
  const timed = done.filter((t) => t.actualEndTime && t.plannedEndTime);
  const lateBy = timed
    .map((t) => (time(t.actualEndTime) - time(t.plannedEndTime)) / 3_600_000)
    .filter((h) => h > 0);
  const distance = trips.reduce((sum, t) => sum + num(t.actualDistance), 0);
  const hours = done.reduce((sum, t) => sum + num(t.actualDurationMinutes) / 60, 0);
  const days = new Set<number>();
  for (const t of trips) {
    const from = time(t.actualStartTime);
    if (Number.isNaN(from)) continue;
    const to = t.actualEndTime ? time(t.actualEndTime) : from;
    for (let d = Math.floor(from / DAY); d <= Math.floor(to / DAY); d++) days.add(d);
  }
  const sum = (key: string) => trips.reduce((total, t) => total + num(t[key]), 0);
  return {
    trips: trips.length,
    completed: done.length,
    cancelled: trips.filter((t) => t.status === 'Cancelled').length,
    active: trips.filter((t) => t.status === 'In Progress' || t.status === 'Started').length,
    completionRate: percentOf(done.length, trips.length),
    distance,
    averageDistance: perUnit(distance, trips.filter((t) => num(t.actualDistance) > 0).length),
    onTime: timed.length - lateBy.length,
    late: lateBy.length,
    onTimeRate: percentOf(timed.length - lateBy.length, timed.length),
    averageDelay: perUnit(
      lateBy.reduce((a, b) => a + b, 0),
      lateBy.length,
    ),
    revenue: shipments.filter((s) => ids.has(s.tripId)).reduce((total, s) => total + num(s.totalAmount), 0),
    fuelCost: sum('fuelCost'),
    maintenanceCost: sum('maintenanceCost'),
    cost: sum('totalExpenses'),
    averageSpeed: perUnit(
      done.reduce((total, t) => total + num(t.actualDistance), 0),
      hours,
    ),
    incidents: sum('incidentCount'),
    activeDays: days.size,
    averageLoad: perUnit(sum('loadWeight'), trips.filter((t) => num(t.loadWeight) > 0).length),
  };
}

/** Days between the first departure and the last arrival of all trips. */
export function fleetPeriod(trips: readonly Row[]): { days: number; from: string; to: string } {
  const starts = trips.map((t) => time(t.actualStartTime)).filter((n) => !Number.isNaN(n));
  const ends = trips.map((t) => time(t.actualEndTime ?? t.actualStartTime)).filter((n) => !Number.isNaN(n));
  if (!starts.length) return { days: 0, from: '', to: '' };
  const from = Math.min(...starts);
  const to = Math.max(...ends);
  return {
    days: Math.floor(to / DAY) - Math.floor(from / DAY) + 1,
    from: new Date(from).toISOString().slice(0, 10),
    to: new Date(to).toISOString().slice(0, 10),
  };
}

export type Rating = 'excellent' | 'good' | 'average' | 'poor';

export const ratingOf = (score: number): Rating =>
  score >= 90 ? 'excellent' : score >= 75 ? 'good' : score >= 50 ? 'average' : 'poor';
