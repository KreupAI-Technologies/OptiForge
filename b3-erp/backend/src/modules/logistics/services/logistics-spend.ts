/**
 * Logistics spend from what the logistics screens record: carrier freight
 * invoices, fuel fills, vehicle maintenance jobs and own-fleet trip expenses.
 *
 * Fuel and maintenance can be entered both as their own records and as trip
 * expenses: a trip's fuel cost counts only when no fuel record points at that
 * trip, so a fill is never counted twice. Maintenance jobs and trip
 * maintenance expenses are separate events (workshop jobs vs. on-the-road
 * repairs) and both count.
 */

export const SPEND_CATEGORIES = [
  'Freight (carriers)',
  'Fuel',
  'Maintenance',
  'Tolls & parking',
  'Driver allowances',
  'Other trip expenses',
] as const;
export type SpendCategory = (typeof SPEND_CATEGORIES)[number];

export interface SpendEntry {
  date: string; // YYYY-MM-DD
  category: SpendCategory;
  amount: number;
  vendor?: string | null;
}

export interface TripCost {
  id: string;
  date: string | null;
  fuel: number;
  tollsAndParking: number;
  maintenance: number;
  driverAllowance: number;
  other: number;
  distance: number;
}

export interface FreightInvoiceCost {
  date: string;
  vendor: string;
  amount: number; // before tax
  dueDate: string | null;
  paidDate: string | null;
  paid: number;
  total: number;
}

const round2 = (v: number) => Math.round(v * 100) / 100;
const inRange = (d: string, from: string, to: string) => d >= from && d <= to;

/** Spend entries from each source (fuel on a trip only when no fuel record covers that trip). */
export function spendEntries(input: {
  trips: TripCost[];
  fuel: Array<{ date: string | null; amount: number; tripId: string | null }>;
  maintenance: Array<{ date: string | null; amount: number; vendor?: string | null }>;
  invoices: FreightInvoiceCost[];
}): SpendEntry[] {
  const fuelledTrips = new Set(input.fuel.map((f) => f.tripId).filter(Boolean));
  const out: SpendEntry[] = [];
  for (const i of input.invoices)
    out.push({ date: i.date, category: 'Freight (carriers)', amount: i.amount, vendor: i.vendor });
  for (const f of input.fuel)
    if (f.date) out.push({ date: f.date, category: 'Fuel', amount: f.amount });
  for (const m of input.maintenance) {
    if (m.date)
      out.push({
        date: m.date,
        category: 'Maintenance',
        amount: m.amount,
        vendor: m.vendor ?? null,
      });
  }
  for (const t of input.trips) {
    if (!t.date) continue;
    if (!fuelledTrips.has(t.id)) out.push({ date: t.date, category: 'Fuel', amount: t.fuel });
    out.push({ date: t.date, category: 'Maintenance', amount: t.maintenance });
    out.push({ date: t.date, category: 'Tolls & parking', amount: t.tollsAndParking });
    out.push({ date: t.date, category: 'Driver allowances', amount: t.driverAllowance });
    out.push({ date: t.date, category: 'Other trip expenses', amount: t.other });
  }
  return out.filter((e) => e.amount !== 0);
}

/** YYYY-MM keys from the month of `from` to the month of `to`. */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const end = to.slice(0, 7);
  for (let i = 0; i < 120; i++) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    out.push(key);
    if (key >= end) break;
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

export function buildSpendAnalytics(input: {
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  entries: SpendEntry[];
  invoices: FreightInvoiceCost[];
  trips: TripCost[];
  deliveries: number;
}) {
  const cur = input.entries.filter((e) => inRange(e.date, input.from, input.to));
  const prev = input.entries.filter((e) => inRange(e.date, input.prevFrom, input.prevTo));
  const sum = (xs: SpendEntry[]) => round2(xs.reduce((s, e) => s + e.amount, 0));
  const total = sum(cur);
  const previousTotal = sum(prev);
  const change = (a: number, b: number) => (b > 0 ? Math.round(((a - b) / b) * 1000) / 10 : null);

  const categories = SPEND_CATEGORIES.map((category) => {
    const current = sum(cur.filter((e) => e.category === category));
    const previous = sum(prev.filter((e) => e.category === category));
    return {
      category,
      current,
      previous,
      share: total > 0 ? Math.round((current / total) * 1000) / 10 : 0,
      change: change(current, previous),
    };
  });

  const months = monthsBetween(input.from, input.to);
  const monthly = months.map((month) => {
    const inMonth = cur.filter((e) => e.date.startsWith(month));
    const byCat = Object.fromEntries(
      SPEND_CATEGORIES.map((c) => [c, sum(inMonth.filter((e) => e.category === c))]),
    ) as Record<SpendCategory, number>;
    return { month, total: sum(inMonth), byCategory: byCat };
  });

  const invoices = input.invoices.filter((i) => inRange(i.date, input.from, input.to));
  const vendorMap = new Map<string, FreightInvoiceCost[]>();
  for (const i of invoices) vendorMap.set(i.vendor, [...(vendorMap.get(i.vendor) ?? []), i]);
  const vendors = [...vendorMap.entries()]
    .map(([vendor, list]) => {
      const spend = round2(list.reduce((s, i) => s + i.amount, 0));
      const settled = list.filter((i) => i.paidDate);
      const onTime = settled.filter(
        (i) => !i.dueDate || (i.paidDate as string) <= i.dueDate,
      ).length;
      return {
        vendor,
        invoices: list.length,
        spend,
        avgInvoice: round2(spend / list.length),
        outstanding: round2(list.reduce((s, i) => s + Math.max(0, i.total - i.paid), 0)),
        paidOnTime: settled.length ? Math.round((onTime / settled.length) * 100) : null,
      };
    })
    .sort((a, b) => b.spend - a.spend);

  const trips = input.trips.filter((t) => t.date && inRange(t.date, input.from, input.to));
  const distance = trips.reduce((s, t) => s + t.distance, 0);
  return {
    period: {
      from: input.from,
      to: input.to,
      previousFrom: input.prevFrom,
      previousTo: input.prevTo,
    },
    total,
    previousTotal,
    change: change(total, previousTotal),
    deliveries: input.deliveries,
    costPerDelivery: input.deliveries > 0 ? round2(total / input.deliveries) : null,
    trips: trips.length,
    distanceKm: round2(distance),
    // Per km only from what the fleet itself spends on the road (carrier freight has no km).
    costPerKm:
      distance > 0
        ? round2(sum(cur.filter((e) => e.category !== 'Freight (carriers)')) / distance)
        : null,
    categories,
    monthly,
    vendors,
  };
}
