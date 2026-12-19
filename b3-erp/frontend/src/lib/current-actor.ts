/**
 * Display name of the signed-in user, for fields a screen records as "by"
 * (author, raised by, received by). Read from the profile the AuthProvider
 * caches; the server stamps the authoritative actor where it matters.
 */
export function currentActorName(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem('user');
    if (!raw) return '';
    const user = JSON.parse(raw) as { fullName?: string; firstName?: string; lastName?: string; username?: string };
    const full = user.fullName?.trim() || [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
    return full || user.username || '';
  } catch {
    return '';
  }
}
