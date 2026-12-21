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
>;

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** What is wrong with a new password under the rules (empty = fine). */
export function passwordProblems(
  rules: PasswordRules,
  password: string,
  username?: string | null,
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
