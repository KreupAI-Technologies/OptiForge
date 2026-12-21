import type { ResourceAllocation } from '@/services/pm-planning.service';

export interface ConflictResolutionPlan {
  /** The latest-starting booking: the one moved, split or reassigned. */
  target: ResourceAllocation;
  /** Every other booking in the conflict (two or more for a cumulative one). */
  others: ResourceAllocation[];
  /** Latest end date among the others: the target can start the day after. */
  othersEnd?: string;
  /** What is left of 100% after all the others; 0 or less means split cannot resolve it. */
  splitTo: number;
}

/** How to resolve an over-allocation of two or more overlapping bookings. */
export function planConflictResolution(allocations: ResourceAllocation[]): ConflictResolutionPlan | null {
  if (allocations.length < 2) return null;
  const sorted = [...allocations].sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)));
  const target = sorted[sorted.length - 1];
  const others = sorted.slice(0, -1);
  const othersEnd = others
    .map((a) => a.endDate)
    .filter((d): d is string => Boolean(d))
    .map((d) => String(d).slice(0, 10))
    .sort()
    .pop();
  const splitTo = 100 - others.reduce((t, a) => t + Number(a.allocation || 0), 0);
  return { target, others, othersEnd, splitTo };
}
