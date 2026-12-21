import { JwtService } from '@nestjs/jwt';
import { AuthService } from '../../src/modules/auth/auth.service';
import { UserSessionService } from '../../src/modules/it-admin/services/user-session.service';

/**
 * JwtStrategy reads the caller's session and current roles from the database.
 * Guard-level integration specs have no database, so these providers stand in:
 * every session is open, and a user's current identity is whatever the last
 * token signed for them with `signTestToken` said.
 */
const identities = new Map<string, Record<string, unknown>>();

export function testSessionProviders() {
  return [
    { provide: UserSessionService, useValue: { isActive: async () => true } },
    {
      provide: AuthService,
      useValue: {
        currentIdentity: async (userId: string) => {
          const c = identities.get(userId) ?? {};
          return {
            permissions: Array.isArray(c.permissions) ? c.permissions : [],
            isSystemAdmin: c.isSystemAdmin === true,
            companyId: (c.companyId as string) ?? null,
            employeeId: (c.employeeId as string) ?? null,
            mustChangePassword: c.mustChangePassword === true,
            status: (c.status as string) ?? 'Active',
          };
        },
        // No company in these specs keeps an IP allow-list.
        assertNetworkAllowed: async () => undefined,
      },
    },
  ];
}

/** Signs an access token for `claims.sub` with a session id, and records the claims as that user's current identity. */
export function signTestToken(
  jwt: JwtService,
  claims: Record<string, unknown> & { sub: string },
): string {
  identities.set(claims.sub, claims);
  return jwt.sign({ sid: 'test-session', ...claims });
}
