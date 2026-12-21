import {
  controlScore,
  ControlFacts,
  evaluateControls,
} from '../../../src/modules/it-admin/services/compliance-controls';

const good: ControlFacts = {
  production: true,
  mfaRequiredForAdmins: true,
  admins: { total: 2, withMfa: 2 },
  companyMfaRequired: true,
  passwordPolicy: { minLength: 12, classes: 3, lockoutThreshold: 5, historyCount: 5 },
  session: { idleTimeoutMinutes: 30, sessionTimeoutMinutes: 480 },
  auditTrailProtected: true,
  dormantActiveUsers: 0,
  openSeriousAlerts: 0,
  dbTls: true,
  secureCookies: true,
  overdueViolations: 0,
};
const state = (f: ControlFacts, key: string) => evaluateControls(f).find((c) => c.key === key)!;

describe('compliance controls', () => {
  it('a well-configured production company passes everything', () => {
    const r = evaluateControls(good);
    expect(r.every((c) => c.state === 'pass')).toBe(true);
    expect(controlScore(r)).toBe(100);
  });

  it('reports admins without two-factor with counts as evidence', () => {
    const c = state({ ...good, admins: { total: 3, withMfa: 1 } }, 'admin_mfa_enrolled');
    expect(c.state).toBe('fail');
    expect(c.evidence).toBe('1 of 3 administrators have two-factor set up.');
    expect(c.fixHref).toBe('/it-admin/security/2fa');
  });

  it('accepts 8 characters only with three classes, and flags missing lockout and history', () => {
    expect(
      state(
        {
          ...good,
          passwordPolicy: { minLength: 8, classes: 3, lockoutThreshold: 5, historyCount: 3 },
        },
        'password_policy',
      ).state,
    ).toBe('pass');
    const weak = state(
      {
        ...good,
        passwordPolicy: { minLength: 8, classes: 1, lockoutThreshold: 0, historyCount: 0 },
      },
      'password_policy',
    );
    expect(weak.state).toBe('attention');
    expect(weak.evidence).toContain('minimum length is 8');
    expect(weak.evidence).toContain('never locked');
    expect(state({ ...good, passwordPolicy: null }, 'password_policy').evidence).toContain(
      'no password policy',
    );
  });

  it('transport checks do not apply outside production but fail in it', () => {
    const dev = { ...good, production: false, dbTls: false, secureCookies: false };
    expect(state(dev, 'db_tls').state).toBe('not_applicable');
    expect(state(dev, 'secure_cookies').state).toBe('not_applicable');
    expect(state({ ...good, dbTls: false }, 'db_tls').state).toBe('fail');
  });

  it('scores only applicable controls', () => {
    const r = evaluateControls({
      ...good,
      production: false,
      dbTls: false,
      secureCookies: false,
      openSeriousAlerts: 2,
      session: { idleTimeoutMinutes: 0, sessionTimeoutMinutes: 0 },
    });
    // 11 controls, 2 not applicable, 2 not passing -> 7 of 9
    expect(controlScore(r)).toBe(Math.round((7 / 9) * 100));
    expect(controlScore([])).toBeNull();
  });
});
