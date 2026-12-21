/** Week-by-week resource load from dated allocations (capacity planning timeline). */

export interface DatedAllocation {
  allocationPercentage: number;
  startDate?: string | null;
  endDate?: string | null;
}

const DAY = 86_400_000;
const dayOf = (v: string) => new Date(`${v.slice(0, 10)}T00:00:00Z`).getTime();
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Monday of the week containing `date` (UTC), as YYYY-MM-DD. */
export function mondayOf(date: string): string {
  const t = dayOf(date);
  const dow = (new Date(t).getUTCDay() + 6) % 7; // Monday = 0
  return iso(t - dow * DAY);
}

/** `count` consecutive week starts beginning with the week of `from`. */
export function weekStarts(from: string, count: number): string[] {
  const first = dayOf(mondayOf(from));
  return Array.from({ length: count }, (_, i) => iso(first + i * 7 * DAY));
}

/** Does the allocation cover any day of [start, end]? Missing dates are open-ended. */
export function overlaps(a: DatedAllocation, start: string, end: string): boolean {
  const s = a.startDate ? dayOf(a.startDate) : -Infinity;
  const e = a.endDate ? dayOf(a.endDate) : Infinity;
  return s <= dayOf(end) && e >= dayOf(start);
}

/** Total allocation % in each week (an allocation counts in every week it touches). */
export function weeklyLoad(allocs: DatedAllocation[], weeks: string[]): number[] {
  return weeks.map((w) => {
    const end = iso(dayOf(w) + 6 * DAY);
    return allocs.filter((a) => overlaps(a, w, end)).reduce((sum, a) => sum + (Number(a.allocationPercentage) || 0), 0);
  });
}

/** Allocation % in force on `today` (what utilisation means now). */
export function currentLoad(allocs: DatedAllocation[], today: string): number {
  return allocs.filter((a) => overlaps(a, today, today)).reduce((sum, a) => sum + (Number(a.allocationPercentage) || 0), 0);
}

export function loadClass(pct: number): string {
  if (pct > 100) return 'bg-red-500 text-white';
  if (pct >= 80) return 'bg-yellow-400 text-gray-900';
  if (pct > 0) return 'bg-green-400 text-gray-900';
  return 'bg-gray-100 text-gray-400';
}
