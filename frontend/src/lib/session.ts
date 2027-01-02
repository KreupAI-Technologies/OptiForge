/**
 * The sign-in lives in two HttpOnly cookies: an access token of one hour and a
 * refresh token that keeps the session for days. Calls to the API go through
 * sessionFetch() (or the axios client), which renews the access token when it
 * has run out and repeats the call, so nobody loses a form after an hour.
 */
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

type Renewal = 'renewed' | 'ended' | 'unreachable';
let renewing: Promise<Renewal> | null = null;

/** Renews the access token; calls made at the same time share one renewal. */
export function renewSession(): Promise<Renewal> {
  renewing ??= fetch(`${API_URL}/auth/refresh`, { method: 'POST', credentials: 'include' })
    .then((r): Renewal => (r.ok ? 'renewed' : r.status === 401 ? 'ended' : 'unreachable'))
    .catch((): Renewal => 'unreachable')
    .finally(() => {
      renewing = null;
    });
  return renewing;
}

/** Pages a client opens from a link, without an account. */
export const isClientPage = (pathname: string) => /^\/(public|external)\//.test(pathname);

/** The session is over: forget the cached profile and ask to sign in. */
export function toSignIn(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('user');
  const { pathname } = window.location;
  // A client who opened a link has no account to sign in with.
  if (isClientPage(pathname)) return;
  if (pathname !== '/login') window.location.href = '/login';
}

/** fetch() for the API: sends the sign-in cookie and renews it when it has expired. */
export async function sessionFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const send = () => fetch(input, { credentials: 'include', ...init });
  const response = await send();
  if (response.status !== 401 || typeof window === 'undefined') return response;
  const outcome = await renewSession();
  if (outcome === 'renewed') return send();
  if (outcome === 'ended') toSignIn();
  return response;
}

/**
 * The error for a refused call, with the server's own words ("Joining date is
 * required") instead of the bare status text ("Bad Request").
 */
export async function responseError(response: Response): Promise<Error> {
  const said = await response
    .clone()
    .json()
    .then((body) => body?.message)
    .catch(() => undefined);
  const text = Array.isArray(said) ? said.join('. ') : said;
  return new Error(text ? String(text) : `The server refused this (${response.status} ${response.statusText})`);
}
