import { Logger } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';

/**
 * Security signals: small facts raised where they happen (sign-in, session
 * rotation, the access guard, MFA, role changes). IT Admin's
 * SecurityAlertingService records them per company and turns patterns into
 * security alerts (see it-admin/services/security-detectors.ts).
 */
export const SECURITY_SIGNAL = 'security.signal';

export type SecuritySignalKind =
  | 'login_failed'
  | 'account_locked'
  | 'network_blocked'
  | 'login_succeeded'
  | 'refresh_reused'
  | 'access_denied'
  | 'mfa_disabled'
  | 'role_granted';

export interface SecuritySignal {
  kind: SecuritySignalKind;
  /** The company of the user concerned. Signals without one are not recorded. */
  companyId: string | null | undefined;
  userId?: string | null;
  username?: string | null;
  ip?: string | null;
  /** Short facts for the alert text (route, role names, lock time...). */
  detail?: Record<string, unknown>;
}

const logger = new Logger('SecuritySignal');

/** Emits a signal; never throws into the caller's flow. */
export function emitSecuritySignal(
  emitter: EventEmitter2 | undefined | null,
  signal: SecuritySignal,
): void {
  if (!emitter || !signal.companyId) return;
  try {
    emitter.emit(SECURITY_SIGNAL, { ...signal, at: new Date().toISOString() });
  } catch (err) {
    logger.warn(`Could not raise ${signal.kind}: ${(err as Error).message}`);
  }
}
