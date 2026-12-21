/** Alumni network rules: posts, likes, event registration (stored in hr_alumni.details). */

export const POST_TYPES = ['update', 'achievement', 'opportunity', 'question'] as const;
export const JOB_TYPES = ['full_time', 'part_time', 'contract', 'internship', 'freelance'] as const;

/** Adds `userId` to the list, or removes it when present; returns the new list. */
export function toggleMember(list: unknown, userId: string): string[] {
  const ids = Array.isArray(list) ? list.map(String) : [];
  return ids.includes(userId) ? ids.filter((x) => x !== userId) : [...ids, userId];
}

export type RegistrationResult =
  | { ok: true; registeredBy: string[] }
  | { ok: false; reason: string };

/** Registers `userId` for an event if it is upcoming and has room. Registering twice is a no-op. */
export function registerForEvent(
  details: Record<string, unknown>,
  status: string,
  userId: string,
): RegistrationResult {
  const eventStatus = String(details.status ?? status ?? 'upcoming');
  if (eventStatus === 'completed' || eventStatus === 'cancelled') {
    return { ok: false, reason: `This event is ${eventStatus}` };
  }
  const ids = Array.isArray(details.registeredBy) ? details.registeredBy.map(String) : [];
  if (ids.includes(userId)) return { ok: true, registeredBy: ids };
  const capacity = Number(details.capacity ?? 0);
  if (capacity > 0 && ids.length >= capacity) {
    return { ok: false, reason: 'This event is full' };
  }
  return { ok: true, registeredBy: [...ids, userId] };
}
