/** A person's booking on a project. */
export interface Booking {
  id: string;
  personId: string;
  personName: string;
  role: string;
  projectId: string;
  projectName: string;
  phase: string;
  hours: number;
  percent: number;
  startDate: string;
  endDate: string;
  /** Cost of one hour; 0 when no rate is on record. */
  hourlyRate: number;
}

export interface Person {
  id: string;
  name: string;
  role: string;
}

export interface PersonLoad extends Person {
  bookings: Booking[];
  /** Share of the person's time booked on the given day. */
  allocated: number;
  /** What is left of it, never below zero. */
  available: number;
}

/** Whether a booking runs on a day; an open start or end has no limit. */
export const runsOn = (b: Pick<Booking, 'startDate' | 'endDate'>, day: string) =>
  (!b.startDate || b.startDate.slice(0, 10) <= day) && (!b.endDate || b.endDate.slice(0, 10) >= day);

/**
 * Everybody who can be booked, with their load on one day. People who have a
 * booking but are not in the list (they left, or have no sign-in) are added.
 */
export function loads(people: Person[], bookings: Booking[], day: string): PersonLoad[] {
  const all = new Map(people.map((p) => [p.id, p]));
  for (const b of bookings) if (b.personId && !all.has(b.personId)) all.set(b.personId, { id: b.personId, name: b.personName, role: b.role });
  return [...all.values()].map((p) => {
    const own = bookings.filter((b) => b.personId === p.id);
    const allocated = own.filter((b) => runsOn(b, day)).reduce((sum, b) => sum + (b.percent || 0), 0);
    return { ...p, bookings: own, allocated, available: Math.max(0, 100 - allocated) };
  });
}
