/**
 * Who must use two-factor sign-in, and who has it set up. Pure so the
 * IT-admin screens and the sign-in flow apply the same rule.
 */

export const DEFAULT_ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN', 'SYSTEM_ADMIN', 'IT_ADMIN'];

export interface MfaProfile {
  isSystemAdmin?: boolean;
  roles?: string[];
  permissions?: string[];
}

type Read = (key: string) => string | undefined;

/** Roles listed in MFA_REQUIRED_ROLES (default: the admin roles); empty when MFA_REQUIRED_FOR_ADMINS=false. */
export function mfaRequiredRoles(read: Read): string[] {
  if ((read('MFA_REQUIRED_FOR_ADMINS') ?? 'true') === 'false') return [];
  return (read('MFA_REQUIRED_ROLES') || DEFAULT_ADMIN_ROLES.join(','))
    .split(',')
    .map((r) => r.trim().toUpperCase())
    .filter(Boolean);
}

/** Required by role: system admins, '*' holders and the listed roles (unless switched off). */
export function roleRequiresMfa(read: Read, profile: MfaProfile): boolean {
  if ((read('MFA_REQUIRED_FOR_ADMINS') ?? 'true') === 'false') return false;
  const roles = mfaRequiredRoles(read);
  return (
    !!profile.isSystemAdmin ||
    (profile.permissions ?? []).includes('*') ||
    (profile.roles ?? []).some((r) => roles.includes(String(r).toUpperCase()))
  );
}

/** twoFactorEnabled defaults to true on old rows; only a stored secret means the user enrolled. */
export function isMfaEnrolled(user: {
  twoFactorEnabled?: boolean | null;
  twoFactorSecret?: string | null;
}): boolean {
  return !!user.twoFactorSecret && user.twoFactorEnabled !== false;
}
