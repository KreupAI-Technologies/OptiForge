import {
  accessCookieOptions,
  authCookieProblems,
  authCookieSettings,
  clearCookieOptions,
  refreshCookieOptions,
} from '../../../src/modules/auth/auth-cookies';
import { checkSecrets } from '../../../src/common/config/secrets-check';

describe('auth cookie settings', () => {
  it('defaults: Lax, host-only, Secure only on HTTPS or in production', () => {
    expect(authCookieSettings({})).toEqual({ secure: false, sameSite: 'lax' });
    expect(authCookieSettings({ FRONTEND_URL: 'https://app.acme.com' }).secure).toBe(true);
    expect(authCookieSettings({ NODE_ENV: 'production' }).secure).toBe(true);
  });

  it('reads AUTH_COOKIE_* and normalises the domain', () => {
    expect(
      authCookieSettings({
        AUTH_COOKIE_SECURE: 'TRUE',
        AUTH_COOKIE_SAMESITE: 'Strict',
        AUTH_COOKIE_DOMAIN: '.Acme.com',
      }),
    ).toEqual({ secure: true, sameSite: 'strict', domain: 'acme.com' });
    expect(authCookieSettings({ NODE_ENV: 'production', AUTH_COOKIE_SECURE: 'false' }).secure).toBe(
      false,
    );
  });

  it('set and clear options carry the same attributes, so logout really clears', () => {
    const s = authCookieSettings({ AUTH_COOKIE_DOMAIN: 'acme.com', AUTH_COOKIE_SECURE: 'true' });
    const { maxAge: a, ...access } = accessCookieOptions(s);
    const { maxAge: r, ...refresh } = refreshCookieOptions(s);
    expect(access).toEqual(clearCookieOptions(s));
    expect(refresh).toEqual(clearCookieOptions(s));
    expect(access).toMatchObject({ httpOnly: true, path: '/', domain: 'acme.com', secure: true });
    expect(a).toBe(60 * 60 * 1000);
    expect(r).toBe(7 * 24 * 60 * 60 * 1000);
  });

  describe('problems', () => {
    const prod = { NODE_ENV: 'production', FRONTEND_URL: 'https://app.acme.com' };

    it('accepts the defaults and a parent domain of the frontend', () => {
      expect(authCookieProblems(prod, true)).toEqual({ errors: [], warnings: [] });
      expect(authCookieProblems({ ...prod, AUTH_COOKIE_DOMAIN: 'acme.com' }, true).errors).toEqual(
        [],
      );
      expect(
        authCookieProblems({ ...prod, AUTH_COOKIE_DOMAIN: 'app.acme.com' }, true).errors,
      ).toEqual([]);
    });

    it('refuses a domain the frontend is not under, or a bare TLD', () => {
      expect(
        authCookieProblems({ ...prod, AUTH_COOKIE_DOMAIN: 'other.com' }, true).errors[0],
      ).toMatch(/does not contain/);
      expect(authCookieProblems({ ...prod, AUTH_COOKIE_DOMAIN: 'com' }, true).errors).toHaveLength(
        1,
      );
      expect(
        authCookieProblems({ ...prod, AUTH_COOKIE_DOMAIN: 'a b.com' }, true).errors,
      ).toHaveLength(1);
    });

    it('refuses SameSite=None without Secure and warns about third-party cookies', () => {
      const none = authCookieProblems(
        { FRONTEND_URL: 'http://localhost:3000', AUTH_COOKIE_SAMESITE: 'none' },
        false,
      );
      expect(none.errors.join()).toMatch(/needs AUTH_COOKIE_SECURE=true/);
      expect(none.warnings.join()).toMatch(/third-party/);
    });

    it('refuses typos and plain-HTTP cookies in production', () => {
      expect(
        authCookieProblems({ ...prod, AUTH_COOKIE_SAMESITE: 'lose' }, true).errors,
      ).toHaveLength(1);
      expect(authCookieProblems({ ...prod, AUTH_COOKIE_SECURE: 'yes' }, true).errors).toHaveLength(
        1,
      );
      expect(authCookieProblems({ ...prod, AUTH_COOKIE_SECURE: 'false' }, true).errors[0]).toMatch(
        /plain HTTP/,
      );
      // The demo only warns.
      expect(authCookieProblems({ ...prod, AUTH_COOKIE_SECURE: 'false' }, false).errors).toEqual(
        [],
      );
    });

    it('is part of the startup check', () => {
      const report = checkSecrets({ NODE_ENV: 'development', AUTH_COOKIE_SAMESITE: 'none' });
      expect(report.errors.join()).toMatch(/AUTH_COOKIE_SAMESITE=none/);
    });
  });
});
