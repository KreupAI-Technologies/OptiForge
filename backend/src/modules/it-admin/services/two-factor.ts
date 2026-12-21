/**
 * Two-factor overview rows for the admin screen. Pure; exported for tests.
 */

export interface TwoFactorUserFacts {
  id: string;
  name: string;
  username: string;
  email: string | null;
  status: string;
  enrolled: boolean;
  requiredByRole: boolean;
  recoveryCodesLeft: number;
  lastLoginAt: Date | null;
}

export type TwoFactorState = 'set_up' | 'required_missing' | 'optional_missing';

export interface TwoFactorRow extends Omit<TwoFactorUserFacts, 'lastLoginAt'> {
  required: boolean;
  state: TwoFactorState;
  lowRecoveryCodes: boolean;
  lastLoginAt: string | null;
}

export function twoFactorRows(
  users: TwoFactorUserFacts[],
  everyoneRequired: boolean,
): TwoFactorRow[] {
  return users
    .map((u) => {
      const required = everyoneRequired || u.requiredByRole;
      const state: TwoFactorState = u.enrolled
        ? 'set_up'
        : required
          ? 'required_missing'
          : 'optional_missing';
      return {
        ...u,
        required,
        state,
        lowRecoveryCodes: u.enrolled && u.recoveryCodesLeft < 3,
        lastLoginAt: u.lastLoginAt ? new Date(u.lastLoginAt).toISOString() : null,
      };
    })
    .sort((a, b) => order(a.state) - order(b.state) || a.name.localeCompare(b.name));
}

function order(s: TwoFactorState): number {
  return s === 'required_missing' ? 0 : s === 'optional_missing' ? 1 : 2;
}

export function twoFactorSummary(rows: TwoFactorRow[]) {
  return {
    users: rows.length,
    setUp: rows.filter((r) => r.state === 'set_up').length,
    requiredMissing: rows.filter((r) => r.state === 'required_missing').length,
    lowRecoveryCodes: rows.filter((r) => r.lowRecoveryCodes).length,
  };
}
