/**
 * How busy each machine, person or tool is.
 *
 * The server stores one row per booking of a resource on a work order, so the
 * bookings are added up here against the working hours of the period they span.
 */
type Row = Record<string, any>;

export interface ResourceLoad {
  id: string;
  resourceType: string;
  resourceName: string;
  totalCapacity: number;
  allocatedCapacity: number;
  availableCapacity: number;
  utilizationPercent: number;
  workOrders: string[];
  status: 'overloaded' | 'optimal' | 'underutilized';
}

const day = (v: unknown): string => (v ? String(v).slice(0, 10) : '');
/** Every date from the start to the end of a booking. */
const bookedDays = (b: Row): string[] => {
  const from = Date.parse(day(b.startTime));
  if (Number.isNaN(from)) return [];
  const end = Date.parse(day(b.endTime));
  const to = end > from ? end : from;
  const out: string[] = [];
  for (let t = from; t <= to && out.length < 366; t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
};
const round1 = (n: number): number => Math.round(n * 10) / 10;

export function resourceLoads(bookings: readonly Row[], workCenters: readonly Row[]): ResourceLoad[] {
  const open = bookings.filter((b) => b.status !== 'cancelled');
  const days = new Set(open.flatMap(bookedDays)).size;
  const hours = workCenters.map((c) => Number(c.workingHoursPerDay) || 0).filter((h) => h > 0);
  // Without work centers there is no working day to compare with, so no capacity is shown.
  const perDay = hours.length ? hours.reduce((a, b) => a + b, 0) / hours.length : 0;
  const capacity = round1(days * perDay);

  const groups = new Map<string, Row[]>();
  for (const b of open) {
    const key = `${b.resourceType}:${b.resourceId ?? b.resourceName}`;
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }
  return [...groups].map(([id, rows]) => {
    const allocated = round1(rows.reduce((sum, r) => sum + (Number(r.allocatedHours) || 0), 0));
    const used = capacity > 0 ? round1((allocated / capacity) * 100) : 0;
    return {
      id,
      resourceType: String(rows[0].resourceType ?? ''),
      resourceName: String(rows[0].resourceName ?? ''),
      totalCapacity: capacity,
      allocatedCapacity: allocated,
      availableCapacity: Math.max(0, round1(capacity - allocated)),
      utilizationPercent: used,
      workOrders: [...new Set(rows.map((r) => String(r.workOrderId ?? '')).filter(Boolean))],
      status: used > 95 ? 'overloaded' : used >= 60 ? 'optimal' : 'underutilized',
    };
  });
}
