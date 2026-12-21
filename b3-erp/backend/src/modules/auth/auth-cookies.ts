import { CookieOptions } from 'express';

/**
 * Auth cookie settings for every hosting layout.
 *
 * The session lives in two HttpOnly cookies (access + refresh). Which
 * attributes they need depends on where the browser sees the API:
 *
 *   1. Same origin (recommended, any host): the frontend proxies /api/v1 to
 *      the backend (API_PROXY_TARGET in the frontend build), so cookies are
 *      first-party on the frontend's host. Defaults work: SameSite=Lax,
 *      Secure on HTTPS, no Domain.
 *   2. Sibling subdomains of one registrable domain (app.acme.com +
 *      api.acme.com): still same-site, so Lax works. Set AUTH_COOKIE_DOMAIN
 *      only if the frontend itself must see the cookie (its middleware
 *      checks for one), e.g. AUTH_COOKIE_DOMAIN=acme.com.
 *   3. Different sites (app.onrender.com + api.onrender.com are different
 *      sites, because onrender.com is a public suffix): needs
 *      AUTH_COOKIE_SAMESITE=none, which browsers treat as third-party
 *      cookies and Safari blocks. Use layout 1 instead.
 *
 * Env:
 *   AUTH_COOKIE_SECURE    true|false (default: true in production or when
 *                         FRONTEND_URL is https)
 *   AUTH_COOKIE_SAMESITE  lax|strict|none (default lax)
 *   AUTH_COOKIE_DOMAIN    optional parent domain shared by frontend and API
 */
type Env = Record<string, string | undefined>;

export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';
/** A system admin's chosen company (see ActiveCompanyController). */
export const COMPANY_COOKIE = 'active_company';

export type SameSite = 'lax' | 'strict' | 'none';

export interface AuthCookieSettings {
  secure: boolean;
  sameSite: SameSite;
  domain?: string;
}

const SAME_SITE: SameSite[] = ['lax', 'strict', 'none'];
const DOMAIN = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

function frontendHost(env: Env): string | null {
  try {
    return env.FRONTEND_URL ? new URL(env.FRONTEND_URL).hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

export function authCookieSettings(env: Env = process.env): AuthCookieSettings {
  const rawSecure = (env.AUTH_COOKIE_SECURE ?? '').trim().toLowerCase();
  const secure =
    rawSecure === 'true' ||
    (rawSecure !== 'false' &&
      (env.NODE_ENV === 'production' || /^https:/i.test(env.FRONTEND_URL ?? '')));
  const rawSameSite = (env.AUTH_COOKIE_SAMESITE ?? '').trim().toLowerCase();
  const sameSite = (SAME_SITE as string[]).includes(rawSameSite)
    ? (rawSameSite as SameSite)
    : 'lax';
  const domain = (env.AUTH_COOKIE_DOMAIN ?? '').trim().toLowerCase().replace(/^\./, '');
  return { secure, sameSite, ...(domain ? { domain } : {}) };
}

/** Errors (refuse to start) and warnings for the cookie settings. */
export function authCookieProblems(
  env: Env,
  production: boolean,
): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const s = authCookieSettings(env);

  const rawSameSite = (env.AUTH_COOKIE_SAMESITE ?? '').trim().toLowerCase();
  if (rawSameSite && !(SAME_SITE as string[]).includes(rawSameSite)) {
    errors.push(
      `AUTH_COOKIE_SAMESITE must be lax, strict or none (got "${env.AUTH_COOKIE_SAMESITE}")`,
    );
  }
  const rawSecure = (env.AUTH_COOKIE_SECURE ?? '').trim().toLowerCase();
  if (rawSecure && rawSecure !== 'true' && rawSecure !== 'false') {
    errors.push('AUTH_COOKIE_SECURE must be true or false');
  }
  if (s.sameSite === 'none' && !s.secure) {
    errors.push(
      'AUTH_COOKIE_SAMESITE=none needs AUTH_COOKIE_SECURE=true; browsers drop the cookie otherwise',
    );
  }
  if (env.NODE_ENV === 'production' && !s.secure) {
    (production ? errors : warnings).push(
      'AUTH_COOKIE_SECURE=false in production sends the session cookie over plain HTTP',
    );
  }
  if (s.sameSite === 'none') {
    warnings.push(
      'AUTH_COOKIE_SAMESITE=none relies on third-party cookies, which Safari and many browsers block; ' +
        'serve the API from the frontend origin (API_PROXY_TARGET) instead',
    );
  }
  if (s.domain) {
    const host = frontendHost(env);
    if (!DOMAIN.test(s.domain)) {
      errors.push(`AUTH_COOKIE_DOMAIN "${s.domain}" is not a domain name`);
    } else if (!s.domain.includes('.')) {
      errors.push('AUTH_COOKIE_DOMAIN must be a registrable domain, not a top-level domain');
    } else if (host && host !== s.domain && !host.endsWith(`.${s.domain}`)) {
      errors.push(
        `AUTH_COOKIE_DOMAIN "${s.domain}" does not contain the FRONTEND_URL host "${host}", ` +
          'so the browser would never send the cookie to the app',
      );
    }
  }
  return { errors, warnings };
}

const ACCESS_MAX_AGE = 60 * 60 * 1000; // 1 hour
const REFRESH_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days

function base(s: AuthCookieSettings): CookieOptions {
  return {
    httpOnly: true,
    secure: s.secure,
    sameSite: s.sameSite,
    path: '/',
    ...(s.domain ? { domain: s.domain } : {}),
  };
}

export function accessCookieOptions(s: AuthCookieSettings = authCookieSettings()): CookieOptions {
  return { ...base(s), maxAge: ACCESS_MAX_AGE };
}

export function refreshCookieOptions(s: AuthCookieSettings = authCookieSettings()): CookieOptions {
  return { ...base(s), maxAge: REFRESH_MAX_AGE };
}

/** clearCookie only removes a cookie whose Domain, Path, Secure and SameSite
 * match the ones it was set with. */
export function clearCookieOptions(s: AuthCookieSettings = authCookieSettings()): CookieOptions {
  return base(s);
}

/** Lives as long as the refresh token: a new login keeps the admin's company. */
export function companyCookieOptions(s: AuthCookieSettings = authCookieSettings()): CookieOptions {
  return { ...base(s), maxAge: REFRESH_MAX_AGE };
}
