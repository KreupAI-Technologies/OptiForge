import {
  DETECTORS,
  alertText,
  cooldownMinutes,
  detectorByKey,
  detectorsFor,
  effectiveRule,
  ruleProblems,
  subjectOf,
} from '../../../src/modules/it-admin/services/security-detectors';
import { statusChangeProblem } from '../../../src/modules/it-admin/services/security-alert.service';
import { isAdminRole } from '../../../src/modules/it-admin/services/user-role.service';
import { emitSecuritySignal, SECURITY_SIGNAL } from '../../../src/common/security/security-signal';

describe('security alert rules', () => {
  it('has unique keys and every counted rule has sane defaults', () => {
    expect(new Set(DETECTORS.map((d) => d.key)).size).toBe(DETECTORS.length);
    for (const d of DETECTORS.filter((x) => x.counted)) {
      expect(d.counted!.threshold).toBeGreaterThanOrEqual(d.counted!.min);
      expect(d.counted!.threshold).toBeLessThanOrEqual(d.counted!.max);
    }
  });

  it('a failed sign-in feeds both the per-account and the per-address rule', () => {
    expect(
      detectorsFor({ kind: 'login_failed', companyId: 'c' })
        .map((d) => d.key)
        .sort(),
    ).toEqual(['failed_logins', 'password_spray']);
  });

  it('only administration roles raise the role rule', () => {
    expect(
      detectorsFor({ kind: 'role_granted', companyId: 'c', detail: { admin: false } }),
    ).toEqual([]);
    expect(
      detectorsFor({ kind: 'role_granted', companyId: 'c', detail: { admin: true } }).map(
        (d) => d.key,
      ),
    ).toEqual(['admin_role_granted']);
  });

  it('company overrides win, missing ones fall back to the defaults', () => {
    const def = detectorByKey('failed_logins')!;
    expect(effectiveRule(def)).toMatchObject({
      enabled: true,
      severity: 'high',
      threshold: 5,
      windowMinutes: 15,
      notifyAdmins: true,
    });
    expect(
      effectiveRule(def, { enabled: false, threshold: 3, severity: 'nonsense' }),
    ).toMatchObject({ enabled: false, threshold: 3, severity: 'high' });
    expect(effectiveRule(detectorByKey('mfa_disabled')!, { threshold: 9 }).threshold).toBeNull();
    expect(effectiveRule(detectorByKey('new_network_signin')!).enabled).toBe(false);
  });

  it('refuses bad settings', () => {
    const counted = detectorByKey('failed_logins')!;
    expect(ruleProblems(counted, { threshold: 1 })).toHaveLength(1);
    expect(ruleProblems(counted, { threshold: 5.5 })).toHaveLength(1);
    expect(ruleProblems(counted, { windowMinutes: 0 })).toHaveLength(1);
    expect(ruleProblems(counted, { severity: 'urgent' })).toHaveLength(1);
    expect(ruleProblems(counted, { notifyEmails: ['ops@example.com', 'nope'] })).toEqual([
      '"nope" is not an email address',
    ]);
    expect(ruleProblems(detectorByKey('account_locked')!, { threshold: 3 })[0]).toMatch(
      /no threshold/,
    );
    expect(
      ruleProblems(counted, { threshold: 10, windowMinutes: 30, severity: 'critical' }),
    ).toEqual([]);
  });

  it('groups by user, or by address for the spray rule', () => {
    const s = { kind: 'login_failed' as const, companyId: 'c', userId: 'u1', ip: '10.0.0.9' };
    expect(subjectOf(detectorByKey('failed_logins')!, s)).toBe('user:u1');
    expect(subjectOf(detectorByKey('password_spray')!, s)).toBe('ip:10.0.0.9');
    expect(cooldownMinutes(effectiveRule(detectorByKey('mfa_disabled')!))).toBe(60);
  });

  it('writes a readable alert', () => {
    const def = detectorByKey('failed_logins')!;
    const t = alertText(
      def,
      { kind: 'login_failed', companyId: 'c', username: 'ana', ip: '1.2.3.4' },
      6,
      effectiveRule(def),
    );
    expect(t.title).toBe('6 failed sign-ins for ana');
    expect(t.description).toContain('within 15 minutes from 1.2.3.4');
  });

  it('alert status moves: closing needs a note, closed alerts can be reopened', () => {
    expect(statusChangeProblem('new', 'investigating')).toBeNull();
    expect(statusChangeProblem('new', 'resolved')).toMatch(/Say what was done/);
    expect(statusChangeProblem('investigating', 'resolved', 'Reset password')).toBeNull();
    expect(statusChangeProblem('resolved', 'dismissed', 'x')).toMatch(/can't be marked/);
    expect(statusChangeProblem('resolved', 'investigating')).toBeNull();
    expect(statusChangeProblem('new', 'closed')).toMatch(/Status must be/);
  });

  it('recognises administration roles', () => {
    expect(isAdminRole({ code: 'ADMIN' })).toBe(true);
    expect(
      isAdminRole({ code: 'HR_MANAGER', rolePermissions: [{ permission: { code: 'HR_EDIT' } }] }),
    ).toBe(false);
    expect(
      isAdminRole({ code: 'AUDITOR', rolePermissions: [{ permission: { code: 'ADMIN_VIEW' } }] }),
    ).toBe(false);
    expect(
      isAdminRole({ code: 'IT', rolePermissions: [{ permission: { code: 'ADMIN_EDIT' } }] }),
    ).toBe(true);
    expect(
      isAdminRole({
        code: 'X',
        rolePermissions: [{ isGranted: false, permission: { code: '*' } }],
      }),
    ).toBe(false);
  });

  it('emits only signals that belong to a company and never throws', () => {
    const emit = jest.fn();
    emitSecuritySignal({ emit } as any, { kind: 'mfa_disabled', companyId: null, userId: 'u' });
    expect(emit).not.toHaveBeenCalled();
    emitSecuritySignal({ emit } as any, { kind: 'mfa_disabled', companyId: 'c', userId: 'u' });
    expect(emit).toHaveBeenCalledWith(
      SECURITY_SIGNAL,
      expect.objectContaining({ kind: 'mfa_disabled', companyId: 'c' }),
    );
    expect(() =>
      emitSecuritySignal(
        {
          emit: () => {
            throw new Error('boom');
          },
        } as any,
        { kind: 'mfa_disabled', companyId: 'c' },
      ),
    ).not.toThrow();
    expect(() =>
      emitSecuritySignal(undefined, { kind: 'mfa_disabled', companyId: 'c' }),
    ).not.toThrow();
  });
});
