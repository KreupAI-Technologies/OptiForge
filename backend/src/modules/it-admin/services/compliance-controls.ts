/**
 * Security controls this system can check about itself, mapped to the
 * clauses auditors ask about. Each result carries the evidence it was
 * judged on, so nothing here is a self-declared percentage.
 * Pure rules over facts the service collects; exported for tests.
 */

export type ControlState = 'pass' | 'attention' | 'fail' | 'not_applicable';

export interface ControlResult {
  key: string;
  title: string;
  area: 'Access' | 'Authentication' | 'Logging' | 'Encryption' | 'Monitoring' | 'Governance';
  /** Clauses the control supports; a guide for auditors, not a certification. */
  references: string[];
  state: ControlState;
  evidence: string;
  fix: string | null;
  fixHref: string | null;
}

export interface ControlFacts {
  production: boolean;
  mfaRequiredForAdmins: boolean;
  admins: { total: number; withMfa: number };
  companyMfaRequired: boolean;
  passwordPolicy: {
    minLength: number;
    classes: number;
    lockoutThreshold: number;
    historyCount: number;
  } | null;
  session: { idleTimeoutMinutes: number; sessionTimeoutMinutes: number };
  auditTrailProtected: boolean;
  dormantActiveUsers: number;
  openSeriousAlerts: number;
  dbTls: boolean;
  secureCookies: boolean;
  overdueViolations: number;
}

const DORMANT_DAYS = 90;
const MAX_IDLE_MINUTES = 60;

export function evaluateControls(f: ControlFacts): ControlResult[] {
  const out: ControlResult[] = [];

  out.push({
    key: 'admin_mfa_enforced',
    title: 'Administrators must use two-factor sign-in',
    area: 'Authentication',
    references: ['ISO 27001 A.8.5', 'SOC 2 CC6.1'],
    state: f.mfaRequiredForAdmins ? 'pass' : 'fail',
    evidence: f.mfaRequiredForAdmins
      ? 'The server requires a second factor for administrator roles.'
      : 'MFA_REQUIRED_FOR_ADMINS is false on this server, so administrators can sign in with a password only.',
    fix: f.mfaRequiredForAdmins
      ? null
      : 'Remove MFA_REQUIRED_FOR_ADMINS=false from the server settings.',
    fixHref: null,
  });

  const missing = f.admins.total - f.admins.withMfa;
  out.push({
    key: 'admin_mfa_enrolled',
    title: 'Every administrator has two-factor set up',
    area: 'Authentication',
    references: ['ISO 27001 A.8.5', 'SOC 2 CC6.1'],
    state: f.admins.total === 0 ? 'not_applicable' : missing === 0 ? 'pass' : 'fail',
    evidence:
      f.admins.total === 0
        ? 'No user of this company holds an administrator role.'
        : `${f.admins.withMfa} of ${f.admins.total} administrators have two-factor set up.`,
    fix:
      missing > 0
        ? 'Ask the administrators without it to set up two-factor from their profile.'
        : null,
    fixHref: missing > 0 ? '/it-admin/security/2fa' : null,
  });

  out.push({
    key: 'all_users_mfa',
    title: 'Two-factor sign-in for every user',
    area: 'Authentication',
    references: ['ISO 27001 A.8.5'],
    state: f.companyMfaRequired ? 'pass' : 'attention',
    evidence: f.companyMfaRequired
      ? 'The company password policy requires two-factor for all users.'
      : 'Only administrators must use two-factor; other users may sign in with a password alone.',
    fix: f.companyMfaRequired ? null : 'Turn on "MFA required" in the password policy.',
    fixHref: f.companyMfaRequired ? null : '/it-admin/security/password',
  });

  const p = f.passwordPolicy;
  const weak: string[] = [];
  if (!p) weak.push('no password policy is saved');
  else {
    if (p.minLength < 12 && !(p.minLength >= 8 && p.classes >= 3))
      weak.push(`minimum length is ${p.minLength}`);
    if (p.lockoutThreshold <= 0) weak.push('accounts are never locked after failed attempts');
    if (p.historyCount <= 0) weak.push('old passwords can be reused');
  }
  out.push({
    key: 'password_policy',
    title: 'Password policy resists guessing',
    area: 'Authentication',
    references: ['ISO 27001 A.5.17', 'SOC 2 CC6.1'],
    state: weak.length ? 'attention' : 'pass',
    evidence: weak.length
      ? `Weak points: ${weak.join('; ')}.`
      : `Minimum ${p!.minLength} characters, ${p!.classes} character classes, lockout after ${p!.lockoutThreshold} failures, last ${p!.historyCount} passwords blocked.`,
    fix: weak.length
      ? 'Use at least 12 characters (or 8 with three character classes), a lockout threshold and password history.'
      : null,
    fixHref: weak.length ? '/it-admin/security/password' : null,
  });

  const idle = f.session.idleTimeoutMinutes;
  out.push({
    key: 'session_idle_timeout',
    title: 'Idle sessions end automatically',
    area: 'Access',
    references: ['ISO 27001 A.8.5', 'SOC 2 CC6.1'],
    state: idle > 0 && idle <= MAX_IDLE_MINUTES ? 'pass' : 'attention',
    evidence:
      idle > 0
        ? `Sessions end after ${idle} minutes without activity.`
        : 'No idle timeout is set: a session stays open until the sign-in expires.',
    fix:
      idle > 0 && idle <= MAX_IDLE_MINUTES
        ? null
        : `Set an idle timeout of ${MAX_IDLE_MINUTES} minutes or less.`,
    fixHref: idle > 0 && idle <= MAX_IDLE_MINUTES ? null : '/it-admin/security/sessions',
  });

  out.push({
    key: 'dormant_accounts',
    title: `No active account unused for ${DORMANT_DAYS} days`,
    area: 'Access',
    references: ['ISO 27001 A.5.18', 'SOC 2 CC6.2'],
    state: f.dormantActiveUsers === 0 ? 'pass' : 'attention',
    evidence:
      f.dormantActiveUsers === 0
        ? `Every active account was used in the last ${DORMANT_DAYS} days.`
        : `${f.dormantActiveUsers} active account${f.dormantActiveUsers === 1 ? '' : 's'} not used for ${DORMANT_DAYS} days or more.`,
    fix: f.dormantActiveUsers ? 'Review them and deactivate the ones no longer needed.' : null,
    fixHref: f.dormantActiveUsers ? '/it-admin/license/users' : null,
  });

  out.push({
    key: 'audit_trail',
    title: 'Audit trail cannot be edited or deleted',
    area: 'Logging',
    references: ['ISO 27001 A.8.15', 'SOC 2 CC7.2'],
    state: f.auditTrailProtected ? 'pass' : 'fail',
    evidence: f.auditTrailProtected
      ? 'The database refuses updates, deletes and truncation of audit events.'
      : 'The append-only triggers on audit_events are missing.',
    fix: f.auditTrailProtected
      ? null
      : 'Run the database migrations again; they install the audit triggers.',
    fixHref: null,
  });

  out.push({
    key: 'security_alerts',
    title: 'No open high or critical security alert',
    area: 'Monitoring',
    references: ['ISO 27001 A.5.25', 'SOC 2 CC7.3'],
    state: f.openSeriousAlerts === 0 ? 'pass' : 'fail',
    evidence:
      f.openSeriousAlerts === 0
        ? 'Every high or critical alert has been handled.'
        : `${f.openSeriousAlerts} high or critical alert${f.openSeriousAlerts === 1 ? ' is' : 's are'} still open.`,
    fix: f.openSeriousAlerts ? 'Investigate and close them.' : null,
    fixHref: f.openSeriousAlerts ? '/it-admin/security/alerts' : null,
  });

  out.push({
    key: 'db_tls',
    title: 'Database connection is encrypted',
    area: 'Encryption',
    references: ['ISO 27001 A.8.24', 'GDPR Art. 32'],
    state: f.dbTls ? 'pass' : f.production ? 'fail' : 'not_applicable',
    evidence: f.dbTls
      ? 'The server connects to the database over TLS.'
      : f.production
        ? 'The server connects to the database without TLS.'
        : 'Not a production deployment; TLS to the database is off.',
    fix:
      !f.dbTls && f.production
        ? 'Set DB_SSL=true and give the provider CA (DB_SSL_CA_FILE).'
        : null,
    fixHref: null,
  });

  out.push({
    key: 'secure_cookies',
    title: 'Sign-in cookies only travel over HTTPS',
    area: 'Encryption',
    references: ['ISO 27001 A.8.24', 'GDPR Art. 32'],
    state: f.secureCookies ? 'pass' : f.production ? 'fail' : 'not_applicable',
    evidence: f.secureCookies
      ? 'Sign-in cookies are marked Secure and HttpOnly.'
      : f.production
        ? 'Sign-in cookies are not marked Secure.'
        : 'Not a production deployment; cookies are sent over plain HTTP.',
    fix:
      !f.secureCookies && f.production
        ? 'Serve the app over HTTPS and remove AUTH_COOKIE_SECURE=false.'
        : null,
    fixHref: null,
  });

  out.push({
    key: 'violations_overdue',
    title: 'No compliance finding past its due date',
    area: 'Governance',
    references: ['ISO 27001 clause 10.2', 'SOC 2 CC4.2'],
    state: f.overdueViolations === 0 ? 'pass' : 'fail',
    evidence:
      f.overdueViolations === 0
        ? 'Every open finding is within its due date.'
        : `${f.overdueViolations} open finding${f.overdueViolations === 1 ? ' is' : 's are'} past the due date.`,
    fix: f.overdueViolations ? 'Resolve them or agree a new due date.' : null,
    fixHref: null,
  });

  return out;
}

/** Share of applicable controls that pass, 0-100; null when none apply. */
export function controlScore(results: ControlResult[]): number | null {
  const applicable = results.filter((r) => r.state !== 'not_applicable');
  if (!applicable.length) return null;
  return Math.round(
    (applicable.filter((r) => r.state === 'pass').length / applicable.length) * 100,
  );
}
