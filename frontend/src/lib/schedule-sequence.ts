/** The orders the scheduling edit page can put work in. */
export const ALGORITHMS = [
  { value: 'forward', label: 'Forward Scheduling' },
  { value: 'backward', label: 'Backward Scheduling' },
  { value: 'priority', label: 'Priority Based' },
  { value: 'fifo', label: 'FIFO' },
  { value: 'edd', label: 'Earliest Due Date' },
  { value: 'spt', label: 'Shortest Processing Time' },
] as const;

export interface SequencedOrder {
  id: string;
  startDate: string;
  endDate: string;
  workCenter: string;
  priority: number;
  estimatedHours: number;
}

const HOUR = 3_600_000;
const time = (v: string) => {
  const t = new Date(v).getTime();
  return Number.isFinite(t) ? t : 0;
};
const pad = (n: number) => String(n).padStart(2, '0');
const local = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** How long an order takes: its own hours, else the time it was given before. */
const duration = (w: SequencedOrder) => {
  if (Number(w.estimatedHours) > 0) return Number(w.estimatedHours) * HOUR;
  const span = time(w.endDate) - time(w.startDate);
  return span > 0 ? span : 8 * HOUR;
};

/**
 * New dates for the orders of a schedule. Every work centre does its own
 * orders in the chosen order; with finite capacity one follows the other,
 * with infinite capacity they all start together. Backward scheduling plans
 * from the end of the schedule instead of its start.
 */
export function sequenceWorkOrders<T extends SequencedOrder>(
  schedule: { startDate: string; endDate: string; workOrders: T[] },
  algorithm: string,
  finite: boolean,
): T[] {
  const compare: Record<string, (a: T, b: T) => number> = {
    priority: (a, b) => Number(a.priority) - Number(b.priority),
    fifo: () => 0,
    edd: (a, b) => time(a.endDate) - time(b.endDate),
    spt: (a, b) => duration(a) - duration(b),
  };
  const byStart = (a: T, b: T) => time(a.startDate) - time(b.startDate);
  const planned = new Map<string, { startDate: string; endDate: string }>();
  for (const centre of new Set(schedule.workOrders.map((w) => w.workCenter))) {
    const orders = schedule.workOrders
      .filter((w) => w.workCenter === centre)
      .sort(compare[algorithm] ?? byStart);
    const backward = algorithm === 'backward';
    let cursor = time(`${(backward ? schedule.endDate : schedule.startDate).slice(0, 10)}T${backward ? '18:00' : '08:00'}`);
    for (const w of backward ? [...orders].reverse() : orders) {
      const length = duration(w);
      const start = backward ? cursor - length : cursor;
      planned.set(w.id, { startDate: local(start), endDate: local(start + length) });
      if (finite) cursor = backward ? start : start + length;
    }
  }
  return schedule.workOrders.map((w) => ({ ...w, ...planned.get(w.id) }));
}

export interface ScheduleFigures {
  /** Per order: hours it can slip before the schedule ends later. */
  slack: Map<string, number>;
  /** Hours from the first start to the last finish. */
  spanHours: number;
  /** Booked share of the time the work centres have in that span, or null without dates. */
  utilization: number | null;
}

/**
 * What the dates of a schedule say about it. A work centre does one order at
 * a time, so an order can slip until the next one on its centre has to start;
 * the last order of a centre can slip until the schedule ends. Orders without
 * slack are the ones that decide the end date.
 */
export function scheduleFigures(
  orders: { id: string; workCenter: string; plannedStartDate: string; plannedEndDate: string }[],
): ScheduleFigures {
  const dated = orders
    .map((o) => ({ id: o.id, centre: o.workCenter, start: time(o.plannedStartDate), end: time(o.plannedEndDate) }))
    .filter((o) => o.start > 0 && o.end >= o.start);
  const slack = new Map<string, number>();
  if (!dated.length) return { slack, spanHours: 0, utilization: null };
  const first = Math.min(...dated.map((o) => o.start));
  const last = Math.max(...dated.map((o) => o.end));
  const centres = new Set(dated.map((o) => o.centre));
  let booked = 0;
  for (const centre of centres) {
    let latestEnd = last;
    let busyFrom = Infinity;
    const own = dated.filter((o) => o.centre === centre).sort((a, b) => b.start - a.start || b.end - a.end);
    for (const o of own) {
      const spare = Math.max(0, latestEnd - o.end);
      slack.set(o.id, Math.round((spare / HOUR) * 10) / 10);
      latestEnd = Math.min(latestEnd, o.end + spare - (o.end - o.start));
      // Two orders at the same time keep the centre busy once.
      booked += Math.max(0, Math.min(o.end, busyFrom) - o.start);
      busyFrom = Math.min(busyFrom, o.start);
    }
  }
  const span = last - first;
  return {
    slack,
    spanHours: Math.round((span / HOUR) * 10) / 10,
    utilization: span > 0 ? Math.round((booked / (span * centres.size)) * 1000) / 10 : null,
  };
}
