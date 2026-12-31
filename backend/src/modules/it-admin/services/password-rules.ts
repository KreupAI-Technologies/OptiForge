import { PasswordPolicy } from '../entities/password-policy.entity';

/**
 * The company's password policy (IT admin > Security > Password policy) as
 * the rules sign-in and password changes enforce. A company that never
 * saved a policy has none: the built-in floor (8+ characters with upper,
 * lower, digit and special, checked by the DTOs) and the LOGIN_* env
 * lockout apply. The policy can only tighten that floor.
 */
export type PasswordRules = Pick<
  PasswordPolicy,
  | 'minLength'
  | 'maxLength'
  | 'requireUppercase'
  | 'requireLowercase'
  | 'requireNumbers'
  | 'requireSpecialChars'
  | 'expiryDays'
  | 'historyCount'
  | 'lockoutThreshold'
  | 'lockoutDurationMinutes'
> & { extra?: Record<string, any> | null };

/** Passwords people try first; compared without case and without trailing digits or signs. */
const COMMON = new Set(
  'password passw0rd p@ssw0rd p@ssword welcome admin administrator letmein qwerty qwertyuiop abc abcd changeme default iloveyou monkey dragon football login master secret test user company india'.split(
    ' ',
  ),
);

export function isCommonPassword(password: string): boolean {
  const p = password.toLowerCase();
  return (
    COMMON.has(p) || COMMON.has(p.replace(/[^a-z]+$/, '')) || /^(\d)\1*$|^0?123456789?0?/.test(p)
  );
}

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** What is wrong with a new password under the rules (empty = fine). */
export function passwordProblems(
  rules: PasswordRules,
  password: string,
  username?: string | null,
  /** The person's names and e-mail, for a policy that keeps them out of the password. */
  about: (string | null | undefined)[] = [],
): string[] {
  const p = String(password ?? '');
  const out: string[] = [];
  if (num(rules.minLength) > 0 && p.length < num(rules.minLength)) {
    out.push(`at least ${num(rules.minLength)} characters`);
  }
  if (num(rules.maxLength) > 0 && p.length > num(rules.maxLength)) {
    out.push(`at most ${num(rules.maxLength)} characters`);
  }
  if (rules.requireUppercase && !/[A-Z]/.test(p)) out.push('an uppercase letter');
  if (rules.requireLowercase && !/[a-z]/.test(p)) out.push('a lowercase letter');
  if (rules.requireNumbers && !/\d/.test(p)) out.push('a number');
  if (rules.requireSpecialChars && !/[^A-Za-z0-9]/.test(p)) out.push('a special character');
  const name = String(username ?? '')
    .trim()
    .toLowerCase();
  if (name.length >= 3 && p.toLowerCase().includes(name)) out.push('not the username');
  if (rules.extra?.preventCommonPasswords && isCommonPassword(p)) {
    out.push('something less common');
  }
  if (rules.extra?.preventUserInfo) {
    const parts = about
      .flatMap((v) =>
        String(v ?? '')
          .toLowerCase()
          .split('@')[0]
          .split(/[^a-z0-9]+/),
      )
      .filter((v) => v.length >= 4);
    if (parts.some((v) => p.toLowerCase().includes(v))) out.push('no part of the name or e-mail');
  }
  return out;
}

export function passwordProblemMessage(problems: string[]): string {
  return `The password must have ${problems.join(', ')} (company password policy)`;
}

/** True when the password is older than the policy allows. */
export function passwordExpired(
  rules: PasswordRules,
  changedAt: Date | string | null | undefined,
  now = new Date(),
): boolean {
  const days = num(rules.expiryDays);
  if (days <= 0 || !changedAt) return false;
  return now.getTime() - new Date(changedAt).getTime() > days * 86_400_000;
}
