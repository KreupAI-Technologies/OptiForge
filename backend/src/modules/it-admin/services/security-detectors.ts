import type { SecuritySignal, SecuritySignalKind } from '../../../common/security/security-signal';

/**
 * The security alert rules a company can tune. Each rule is a built-in
 * detector over security signals; a company row (it_alert_rules) only stores
 * its overrides: on/off, severity, threshold/window and who is told.
 */
export type AlertSeverity = 'low' | 'medium' | 'high' | 'critical';
export const ALERT_SEVERITIES: AlertSeverity[] = ['low', 'medium', 'high', 'critical'];

export interface CountedDetector {
  /** Signals are grouped by this field. */
  by: 'userId' | 'ip';
  /** Count distinct values of this field instead of signals. */
  distinct?: 'userId';
  threshold: number;
  windowMinutes: number;
  /** Allowed threshold range. */
  min: number;
  max: number;
}

export interface DetectorDef {
  key: string;
  name: string;
  description: string;
  category: 'Authentication' | 'Access Control' | 'Session' | 'Account';
  severity: AlertSeverity;
  signal: SecuritySignalKind;
  enabledByDefault: boolean;
  counted?: CountedDetector;
  /** Extra condition on the signal itself. */
  accepts?: (s: SecuritySignal) => boolean;
}

export const DETECTORS: DetectorDef[] = [
  {
    key: 'failed_logins',
    name: 'Repeated failed sign-ins',
    description: 'Wrong passwords for one account, several times within the window.',
    category: 'Authentication',
    severity: 'high',
    signal: 'login_failed',
    enabledByDefault: true,
    counted: { by: 'userId', threshold: 5, windowMinutes: 15, min: 2, max: 100 },
  },
  {
    key: 'password_spray',
    name: 'Many accounts tried from one address',
    description:
      'Failed sign-ins on several different accounts from the same IP address within the window.',
    category: 'Authentication',
    severity: 'critical',
    signal: 'login_failed',
    enabledByDefault: true,
    counted: { by: 'ip', distinct: 'userId', threshold: 4, windowMinutes: 30, min: 2, max: 100 },
  },
  {
    key: 'account_locked',
    name: 'Account locked',
    description: 'An account was locked after too many failed sign-ins (password policy lockout).',
    category: 'Authentication',
    severity: 'high',
    signal: 'account_locked',
    enabledByDefault: true,
  },
  {
    key: 'network_blocked',
    name: 'Sign-in from a blocked network',
    description:
      "A correct sign-in was refused because the address is not on the company's IP allow-list.",
    category: 'Access Control',
    severity: 'high',
    signal: 'network_blocked',
    enabledByDefault: true,
  },
  {
    key: 'refresh_reused',
    name: 'Session token used twice',
    description:
      'An old refresh token was presented again, which usually means it was copied. The session was ended.',
    category: 'Session',
    severity: 'critical',
    signal: 'refresh_reused',
    enabledByDefault: true,
  },
  {
    key: 'access_denied',
    name: 'Repeated permission refusals',
    description:
      'One user was refused by permission checks many times within the window (probing for access).',
    category: 'Access Control',
    severity: 'medium',
    signal: 'access_denied',
    enabledByDefault: true,
    counted: { by: 'userId', threshold: 20, windowMinutes: 10, min: 3, max: 1000 },
  },
  {
    key: 'new_network_signin',
    name: 'Sign-in from a new address',
    description:
      'A user signed in from an IP address none of their sessions used in the last 90 days.',
    category: 'Account',
    severity: 'low',
    signal: 'login_succeeded',
    enabledByDefault: false,
  },
  {
    key: 'mfa_disabled',
    name: 'Two-factor sign-in turned off',
    description: 'A user turned off two-factor authentication on their account.',
    category: 'Account',
    severity: 'medium',
    signal: 'mfa_disabled',
    enabledByDefault: true,
  },
  {
    key: 'admin_role_granted',
    name: 'Administrator access granted',
    description: 'A role with administration permissions was given to a user.',
    category: 'Access Control',
    severity: 'high',
    signal: 'role_granted',
    enabledByDefault: true,
    accepts: (s) => s.detail?.admin === true,
  },
];

export function detectorByKey(key: string): DetectorDef | undefined {
  return DETECTORS.find((d) => d.key === key);
}

export function detectorsFor(signal: SecuritySignal): DetectorDef[] {
  return DETECTORS.filter((d) => d.signal === signal.kind && (!d.accepts || d.accepts(signal)));
}

/** A company's stored overrides (all optional). */
export interface RuleOverrides {
  enabled?: boolean | null;
  severity?: string | null;
  threshold?: number | null;
  windowMinutes?: number | null;
  notifyAdmins?: boolean | null;
  notifyInApp?: boolean | null;
  notifyEmails?: string[] | null;
}

export interface EffectiveRule {
  enabled: boolean;
  severity: AlertSeverity;
  threshold: number | null;
  windowMinutes: number | null;
  notifyAdmins: boolean;
  notifyInApp: boolean;
  notifyEmails: string[];
}

export function effectiveRule(def: DetectorDef, row?: RuleOverrides | null): EffectiveRule {
  const severity = ALERT_SEVERITIES.includes(row?.severity as AlertSeverity)
    ? (row!.severity as AlertSeverity)
    : def.severity;
  return {
    enabled: row?.enabled ?? def.enabledByDefault,
    severity,
    threshold: def.counted ? (row?.threshold ?? def.counted.threshold) : null,
    windowMinutes: def.counted ? (row?.windowMinutes ?? def.counted.windowMinutes) : null,
    notifyAdmins: row?.notifyAdmins ?? true,
    notifyInApp: row?.notifyInApp ?? true,
    notifyEmails: (row?.notifyEmails ?? []).filter(Boolean),
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What is wrong with an update (empty = fine). */
export function ruleProblems(def: DetectorDef, input: RuleOverrides): string[] {
  const problems: string[] = [];
  if (input.severity != null && !ALERT_SEVERITIES.includes(input.severity as AlertSeverity)) {
    problems.push(`Severity must be one of ${ALERT_SEVERITIES.join(', ')}`);
  }
  if (input.threshold != null || input.windowMinutes != null) {
    if (!def.counted) {
      problems.push(`"${def.name}" fires on every occurrence; it has no threshold or window`);
    } else {
      const t = input.threshold;
      if (t != null && (!Number.isInteger(t) || t < def.counted.min || t > def.counted.max)) {
        problems.push(
          `Threshold must be a whole number from ${def.counted.min} to ${def.counted.max}`,
        );
      }
      const w = input.windowMinutes;
      if (w != null && (!Number.isInteger(w) || w < 1 || w > 1440)) {
        problems.push('Window must be from 1 to 1440 minutes');
      }
    }
  }
  for (const e of input.notifyEmails ?? []) {
    if (!EMAIL.test(e)) problems.push(`"${e}" is not an email address`);
  }
  if ((input.notifyEmails ?? []).length > 20) problems.push('At most 20 extra email addresses');
  return problems;
}

/** The value the alert is about: one user, or one address. */
export function subjectOf(def: DetectorDef, s: SecuritySignal): string {
  if (def.counted?.by === 'ip') return `ip:${s.ip ?? 'unknown'}`;
  return s.userId ? `user:${s.userId}` : `ip:${s.ip ?? 'unknown'}`;
}

/** How long a fresh signal is folded into an open alert instead of raising a new one. */
export function cooldownMinutes(rule: EffectiveRule): number {
  return Math.max(60, rule.windowMinutes ?? 0);
}

export function alertText(
  def: DetectorDef,
  s: SecuritySignal,
  count: number | null,
  rule: EffectiveRule,
): { title: string; description: string } {
  const who = s.username || s.userId || 'unknown user';
  const from = s.ip ? ` from ${s.ip}` : '';
  switch (def.key) {
    case 'failed_logins':
      return {
        title: `${count} failed sign-ins for ${who}`,
        description: `${count} wrong passwords for ${who} within ${rule.windowMinutes} minutes${from}.`,
      };
    case 'password_spray':
      return {
        title: `${count} accounts tried from ${s.ip ?? 'one address'}`,
        description: `Failed sign-ins on ${count} different accounts from ${s.ip ?? 'one address'} within ${rule.windowMinutes} minutes.`,
      };
    case 'account_locked': {
      const until =
        typeof s.detail?.lockedUntil === 'string' ? ` until ${s.detail.lockedUntil}` : '';
      return {
        title: `Account ${who} locked`,
        description: `${who} was locked${until} after repeated failed sign-ins${from}.`,
      };
    }
    case 'network_blocked':
      return {
        title: `Blocked sign-in for ${who}`,
        description: `${who} gave the right password${from}, but that address is not on the IP allow-list.`,
      };
    case 'refresh_reused':
      return {
        title: `Session token reused for ${who}`,
        description: `A refresh token of ${who} was used a second time${from}. The session was ended; ${who} has to sign in again.`,
      };
    case 'access_denied': {
      const path =
        typeof s.detail?.path === 'string'
          ? ` (last: ${s.detail.method ?? ''} ${s.detail.path})`
          : '';
      return {
        title: `${count} refused requests by ${who}`,
        description: `${who} was refused by permission checks ${count} times within ${rule.windowMinutes} minutes${path}.`,
      };
    }
    case 'new_network_signin':
      return {
        title: `${who} signed in from a new address`,
        description: `${who} signed in${from}; none of their sessions in the last 90 days used it.`,
      };
    case 'mfa_disabled':
      return {
        title: `Two-factor sign-in turned off by ${who}`,
        description: `${who} turned off two-factor authentication${from}.`,
      };
    case 'admin_role_granted': {
      const roles = Array.isArray(s.detail?.roles)
        ? (s.detail!.roles as string[]).join(', ')
        : 'an administration role';
      const by = typeof s.detail?.grantedBy === 'string' ? ` by ${s.detail.grantedBy}` : '';
      return {
        title: `Administrator access given to ${who}`,
        description: `${who} was given ${roles}${by}.`,
      };
    }
    default:
      return { title: def.name, description: def.description };
  }
}
