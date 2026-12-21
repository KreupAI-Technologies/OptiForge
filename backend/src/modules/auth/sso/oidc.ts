import { createHash, createPublicKey, randomBytes } from 'crypto';
import * as jwt from 'jsonwebtoken';
import { resolveOutboundHost } from '../../../common/net/outbound-host';

/**
 * The parts of OpenID Connect (authorization code flow with PKCE) needed to
 * sign users in through Google Workspace, Microsoft Entra ID, Okta or any
 * other OIDC provider. No client library: discovery, JWKS and the token
 * exchange are plain HTTPS calls, and ID tokens are checked with jsonwebtoken.
 */

export interface OidcDiscovery {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  token_endpoint_auth_methods_supported?: string[];
}

export interface IdTokenClaims {
  iss: string;
  sub: string;
  aud: string | string[];
  exp: number;
  nonce?: string;
  email?: string;
  email_verified?: boolean | string;
  preferred_username?: string;
  upn?: string;
  name?: string;
  azp?: string;
  [claim: string]: unknown;
}

const FETCH_TIMEOUT_MS = 10_000;
const ALLOWED_ALGS: jwt.Algorithm[] = [
  'RS256',
  'RS384',
  'RS512',
  'PS256',
  'PS384',
  'PS512',
  'ES256',
  'ES384',
  'ES512',
];

export class OidcError extends Error {}

function privateHostsAllowed(): boolean {
  return (process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS ?? '').toLowerCase() === 'true';
}

export function trimSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

/** A provider URL: https, a public host (plain http only where private hosts are allowed, e.g. on-prem/testing). */
export async function checkProviderUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new OidcError(`${raw} is not a valid URL`);
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && privateHostsAllowed())) {
    throw new OidcError('Identity provider URLs must use https');
  }
  if (url.username || url.password)
    throw new OidcError('Identity provider URLs cannot carry credentials');
  try {
    await resolveOutboundHost(url.hostname);
  } catch (err) {
    throw new OidcError((err as Error).message);
  }
  return url;
}

async function providerFetch(raw: string, init?: RequestInit): Promise<any> {
  const url = await checkProviderUrl(raw);
  const res = await fetch(url, {
    ...init,
    redirect: 'error',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  const text = await res.text();
  let body: any;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    throw new OidcError(`${url.host} answered ${res.status} with something other than JSON`);
  }
  if (!res.ok) {
    const reason = body?.error_description || body?.error || `HTTP ${res.status}`;
    throw new OidcError(`${url.host}: ${reason}`);
  }
  return body;
}

/** Reads the provider's discovery document and checks it names the same issuer. */
export async function discover(issuer: string): Promise<OidcDiscovery> {
  const base = trimSlash(issuer.trim());
  const doc = await providerFetch(`${base}/.well-known/openid-configuration`);
  if (trimSlash(String(doc?.issuer ?? '')) !== base) {
    throw new OidcError(`The provider says its issuer is "${doc?.issuer}", not "${base}"`);
  }
  for (const k of ['authorization_endpoint', 'token_endpoint', 'jwks_uri'] as const) {
    if (typeof doc[k] !== 'string') throw new OidcError(`The discovery document has no ${k}`);
    await checkProviderUrl(doc[k]);
  }
  return doc as OidcDiscovery;
}

export function base64url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function newPkce(): { verifier: string; challenge: string } {
  const verifier = base64url(randomBytes(32));
  return { verifier, challenge: base64url(createHash('sha256').update(verifier).digest()) };
}

export function randomToken(): string {
  return base64url(randomBytes(24));
}

export function authorizationUrl(
  doc: OidcDiscovery,
  p: {
    clientId: string;
    redirectUri: string;
    state: string;
    nonce: string;
    challenge: string;
    loginHint?: string;
  },
): string {
  const url = new URL(doc.authorization_endpoint);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', p.clientId);
  url.searchParams.set('redirect_uri', p.redirectUri);
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', p.state);
  url.searchParams.set('nonce', p.nonce);
  url.searchParams.set('code_challenge', p.challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  if (p.loginHint) url.searchParams.set('login_hint', p.loginHint);
  return url.toString();
}

/** Trades the authorization code for tokens and returns the ID token. */
export async function exchangeCode(
  doc: OidcDiscovery,
  p: {
    code: string;
    redirectUri: string;
    clientId: string;
    clientSecret: string;
    verifier: string;
  },
): Promise<string> {
  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    code: p.code,
    redirect_uri: p.redirectUri,
    code_verifier: p.verifier,
  });
  const headers: Record<string, string> = {
    'content-type': 'application/x-www-form-urlencoded',
    accept: 'application/json',
  };
  const methods = doc.token_endpoint_auth_methods_supported;
  if (!methods || methods.includes('client_secret_basic')) {
    const enc = (s: string) => encodeURIComponent(s);
    headers.authorization = `Basic ${Buffer.from(`${enc(p.clientId)}:${enc(p.clientSecret)}`).toString('base64')}`;
  } else {
    form.set('client_id', p.clientId);
    form.set('client_secret', p.clientSecret);
  }
  const body = await providerFetch(doc.token_endpoint, {
    method: 'POST',
    headers,
    body: form.toString(),
  });
  if (typeof body?.id_token !== 'string') throw new OidcError('The provider returned no ID token');
  return body.id_token;
}

/** Verifies an ID token's signature (provider JWKS), issuer, audience, expiry and nonce. */
export async function verifyIdToken(
  idToken: string,
  p: { doc: OidcDiscovery; clientId: string; nonce: string; jwks?: { keys: any[] } },
): Promise<IdTokenClaims> {
  const decoded = jwt.decode(idToken, { complete: true });
  if (!decoded || typeof decoded.payload !== 'object')
    throw new OidcError('The ID token is malformed');
  const { kid, alg } = decoded.header;
  if (!ALLOWED_ALGS.includes(alg as jwt.Algorithm))
    throw new OidcError(`ID token algorithm ${alg} is not accepted`);
  const jwks = p.jwks ?? (await providerFetch(p.doc.jwks_uri));
  const keys: any[] = Array.isArray(jwks?.keys) ? jwks.keys : [];
  const jwk = keys.find((k) => (kid ? k.kid === kid : true) && (!k.use || k.use === 'sig'));
  if (!jwk) throw new OidcError('The ID token was signed with a key the provider does not publish');
  let claims: IdTokenClaims;
  try {
    claims = jwt.verify(idToken, createPublicKey({ key: jwk, format: 'jwk' }), {
      algorithms: [alg as jwt.Algorithm],
      issuer: p.doc.issuer,
      audience: p.clientId,
      clockTolerance: 60,
    }) as IdTokenClaims;
  } catch (err) {
    throw new OidcError(`The ID token was refused: ${(err as Error).message}`);
  }
  if (Array.isArray(claims.aud) && claims.aud.length > 1 && claims.azp !== p.clientId) {
    throw new OidcError('The ID token was issued to another application');
  }
  if (claims.nonce !== p.nonce)
    throw new OidcError('The sign-in response does not belong to this sign-in attempt');
  return claims;
}

/**
 * The verified email address in the claims. Google and Okta send `email` with
 * `email_verified`; Microsoft Entra sends `email` or `preferred_username`
 * (directory-managed, so verified by the tenant).
 */
export function emailFromClaims(claims: IdTokenClaims): string | null {
  if (claims.email_verified === false || claims.email_verified === 'false') return null;
  const candidates = [claims.email, claims.preferred_username, claims.upn];
  const email = candidates.find(
    (c) => typeof c === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c),
  );
  return email ? String(email).toLowerCase() : null;
}
