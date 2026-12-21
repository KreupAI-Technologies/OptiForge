/**
 * A company's sign-in session rules, saved on IT Admin > Security > Sessions
 * (company setting `it.session.settings`). 0 means "no limit".
 */
export interface SessionPolicy {
  /** Most open sessions one user may have; signing in again ends the oldest. */
  maxSessions: number;
  /** Minutes a session may last from sign-in, however active. */
  sessionTimeoutMinutes: number;
  /** Minutes without any request after which the session ends. */
  idleTimeoutMinutes: number;
}

export const SESSION_SETTINGS_KEY = 'it.session.settings';
export const NO_SESSION_LIMITS: SessionPolicy = {
  maxSessions: 0,
  sessionTimeoutMinutes: 0,
  idleTimeoutMinutes: 0,
};

const LIMITS = {
  maxSessions: [0, 50],
  sessionTimeoutMinutes: [15, 60 * 24 * 30],
  idleTimeoutMinutes: [5, 60 * 24],
} as const;

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/**
 * Reads a stored value, including the older page's field names
 * (sessionTimeout / idleTimeout in minutes, forceSingleSession,
 * concurrentSessions=false meaning one session).
 */
export function parseSessionPolicy(value: unknown): SessionPolicy {
  if (!value || typeof value !== 'object') return { ...NO_SESSION_LIMITS };
  const v = value as Record<string, unknown>;
  let maxSessions = num(v.maxSessions);
  if (v.forceSingleSession === true || v.concurrentSessions === false) maxSessions = 1;
  return {
    maxSessions,
    sessionTimeoutMinutes: num(v.sessionTimeoutMinutes ?? v.sessionTimeout),
    idleTimeoutMinutes: num(v.idleTimeoutMinutes ?? v.idleTimeout),
  };
}

/** Problems with a policy a company admin is saving. */
export function sessionPolicyProblems(p: SessionPolicy): string[] {
  const problems: string[] = [];
  for (const [key, [min, max]] of Object.entries(LIMITS) as [
    keyof SessionPolicy,
    readonly [number, number],
  ][]) {
    const value = p[key];
    if (value === 0 && key !== 'maxSessions') continue;
    if (value < min || value > max)
      problems.push(`${key} must be 0 (no limit) or between ${min} and ${max}`);
  }
  if (
    p.idleTimeoutMinutes &&
    p.sessionTimeoutMinutes &&
    p.idleTimeoutMinutes > p.sessionTimeoutMinutes
  ) {
    problems.push('The idle timeout cannot be longer than the session timeout');
  }
  return problems;
}
