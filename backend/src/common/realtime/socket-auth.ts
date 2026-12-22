import { JwtService } from '@nestjs/jwt';
import { ACCESS_COOKIE } from '../../modules/auth/auth-cookies';
import { DEMO_ADMIN_ID, isDemoModeEnabled } from '../config/demo-mode';

/** Who is on the other end of a socket, taken from the same token as the API. */
export interface SocketIdentity {
  userId: string;
  /** The sign-in session the token belongs to (absent only for the demo identity). */
  sid?: string;
  companyId: string | null;
  isSystemAdmin: boolean;
}

/** The parts of a socket.io handshake this module reads. */
export interface HandshakeLike {
  headers?: Record<string, string | string[] | undefined>;
  auth?: Record<string, unknown>;
}

/** The demo deployment's stand-in user, matching JwtAuthGuard's. */
const DEMO_IDENTITY: SocketIdentity = {
  userId: DEMO_ADMIN_ID,
  companyId: 'b3000000-0000-4000-8000-000000000001',
  isSystemAdmin: true,
};

function cookieValue(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

function tokenFrom(handshake: HandshakeLike): string | null {
  const headers = handshake.headers ?? {};
  const cookieHeader = Array.isArray(headers.cookie) ? headers.cookie.join('; ') : headers.cookie;
  const fromCookie = cookieValue(cookieHeader, ACCESS_COOKIE);
  if (fromCookie) return fromCookie;

  const authToken = handshake.auth?.token;
  if (typeof authToken === 'string' && authToken) return authToken.replace(/^Bearer\s+/i, '');

  const authorization = headers.authorization;
  const value = Array.isArray(authorization) ? authorization[0] : authorization;
  if (value && /^Bearer\s+/i.test(value)) return value.replace(/^Bearer\s+/i, '');
  return null;
}

/**
 * Checks a socket handshake the way JwtStrategy checks an API call: a valid,
 * unexpired access token (cookie, `auth.token` or Bearer header) signed with
 * JWT_SECRET. Refresh and MFA-step tokens carry a `type` and are refused.
 * Returns null when the socket must be dropped.
 */
export function authenticateSocket(
  handshake: HandshakeLike,
  secret: string | undefined = process.env.JWT_SECRET,
): SocketIdentity | null {
  const token = tokenFrom(handshake);
  if (!token) return isDemoModeEnabled() ? DEMO_IDENTITY : null;
  if (!secret) return null;

  let payload: any;
  try {
    payload = new JwtService({ secret }).verify(token);
  } catch {
    return null;
  }
  if (!payload || typeof payload !== 'object' || payload.type || !payload.sub) return null;
  // Like JwtStrategy: a token must name its sign-in session.
  if (typeof payload.sid !== 'string' || !payload.sid) return null;

  return {
    userId: String(payload.sub),
    sid: payload.sid,
    companyId: payload.companyId ?? null,
    isSystemAdmin: payload.isSystemAdmin === true,
  };
}

/** Room every socket of one company joins. */
export const companyRoom = (companyId: string) => `company:${companyId}`;

/** Room for one user's own sockets. */
export const userRoom = (userId: string) => `user:${userId}`;

/** Room for one project's live feed, inside its company. */
export const projectRoom = (companyId: string, projectId: string) =>
  `company:${companyId}:project:${projectId}`;
