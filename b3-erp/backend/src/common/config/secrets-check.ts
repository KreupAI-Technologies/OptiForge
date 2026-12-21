import { DEMO_DEPLOYMENT_ENV } from './demo-mode';
import { authCookieProblems } from '../../modules/auth/auth-cookies';

/**
 * Startup check for secrets. A production deployment (NODE_ENV=production,
 * not the public demo) refuses to start with a missing, short or
 * placeholder secret. The public demo (NODE_ENV=production with
 * DEPLOYMENT_ENV=demo) must still have a strong JWT_SECRET; everything else
 * only warns there and in development.
 */
type Env = Record<string, string | undefined>;

export interface SecretsReport {
  errors: string[];
  warnings: string[];
}

const PLACEHOLDER =
  /change[-_ ]?me|change[-_ ]?in[-_ ]?prod|your[-_ ]|example|placeholder|default|dev[-_]?secret|^secret$|^password$|^postgres$|^admin|^test/i;

const MIN_SECRET_LENGTH = 32;

function weakness(value: string | undefined): string | null {
  const v = (value ?? '').trim();
  if (!v) {
    return 'is not set';
  }
  if (v.length < MIN_SECRET_LENGTH) {
    return `is shorter than ${MIN_SECRET_LENGTH} characters`;
  }
  if (PLACEHOLDER.test(v)) {
    return 'looks like a placeholder value';
  }
  if (new Set(v).size < 10) {
    return 'has too little variety to be random';
  }
  return null;
}

function mfaKeyProblem(value: string | undefined): string | null {
  const v = (value ?? '').trim();
  if (!v) {
    return 'is not set (a key derived from JWT_SECRET is used, so rotating JWT_SECRET would lock out every MFA user)';
  }
  const bytes = /^[0-9a-f]{64}$/i.test(v) ? 32 : Buffer.from(v, 'base64').length;
  return bytes === 32 ? null : 'must be 32 bytes (64 hex or 44 base64 characters)';
}

export function isProductionDeployment(env: Env = process.env): boolean {
  return env.NODE_ENV === 'production' && env.DEPLOYMENT_ENV !== DEMO_DEPLOYMENT_ENV;
}

export function checkSecrets(env: Env = process.env): SecretsReport {
  const production = isProductionDeployment(env);
  const errors: string[] = [];
  const warnings: string[] = [];
  const strict = (msg: string) => (production ? errors : warnings).push(msg);

  // JWT_SECRET signs every login token, so the internet-facing demo needs a
  // strong one too.
  const jwt = weakness(env.JWT_SECRET);
  if (jwt) {
    (env.NODE_ENV === 'production' ? errors : warnings).push(`JWT_SECRET ${jwt}`);
  }

  const refresh = weakness(env.JWT_REFRESH_SECRET);
  if (refresh) {
    strict(`JWT_REFRESH_SECRET ${refresh}`);
  } else if (env.JWT_REFRESH_SECRET === env.JWT_SECRET) {
    strict('JWT_REFRESH_SECRET must differ from JWT_SECRET');
  }

  const mfa = mfaKeyProblem(env.MFA_ENCRYPTION_KEY);
  if (mfa) {
    strict(`MFA_ENCRYPTION_KEY ${mfa}`);
  }

  if (!env.DATABASE_URL) {
    const pw = (env.DB_PASSWORD ?? '').trim();
    if (!pw || PLACEHOLDER.test(pw) || pw.length < 12) {
      strict('DB_PASSWORD is missing, short or a placeholder');
    }
  } else {
    try {
      const pw = decodeURIComponent(new URL(env.DATABASE_URL).password);
      if (!pw || PLACEHOLDER.test(pw) || pw.length < 12) {
        strict('the DATABASE_URL password is missing, short or a placeholder');
      }
    } catch {
      errors.push('DATABASE_URL is not a valid URL');
    }
  }

  if (
    env.INITIAL_ADMIN_PASSWORD &&
    weakness(env.INITIAL_ADMIN_PASSWORD) === 'looks like a placeholder value'
  ) {
    strict('INITIAL_ADMIN_PASSWORD looks like a placeholder value');
  }

  if (
    production &&
    (env.SMTP_PASSWORD ?? '').trim() &&
    PLACEHOLDER.test(env.SMTP_PASSWORD!.trim())
  ) {
    errors.push('SMTP_PASSWORD looks like a placeholder value');
  }

  // Background jobs (notifications, workflow steps, reminders) need Redis;
  // without it they only pile up in job_outbox. The demo may run without.
  if (production && !env.REDIS_URL?.trim() && !env.BULL_REDIS_HOST?.trim()) {
    errors.push('REDIS_URL (or BULL_REDIS_HOST) is not set; background jobs need Redis');
  } else if (production && /^redis:\/\//.test(env.REDIS_URL ?? '') && !/@/.test(env.REDIS_URL!)) {
    warnings.push(
      'REDIS_URL has no password; use rediss:// with a password outside a private network',
    );
  }

  if (production && !(env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY)) {
    warnings.push(
      'S3_* is not set: uploaded files are stored on local disk under uploads/. ' +
        'Use object storage, or mount a persistent volume there and back it up',
    );
  }

  const cookies = authCookieProblems(env, production);
  errors.push(...cookies.errors);
  warnings.push(...cookies.warnings);

  return { errors, warnings };
}

/** Throws (so the process exits) on errors; logs warnings. */
export function assertSecretsSafe(
  env: Env = process.env,
  warn: (msg: string) => void = (m) => console.warn(m),
): void {
  const { errors, warnings } = checkSecrets(env);
  for (const w of warnings) {
    warn(`[secrets] ${w}`);
  }
  if (errors.length) {
    throw new Error(
      `Refusing to start: insecure configuration.\n  - ${errors.join('\n  - ')}\n` +
        'Generate secrets with: openssl rand -hex 32',
    );
  }
}
