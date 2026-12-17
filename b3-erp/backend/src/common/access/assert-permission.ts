import { ForbiddenException, Logger } from '@nestjs/common';
import { hasPermission } from './access-policy';

const logger = new Logger('AssertPermission');

/**
 * For endpoints whose required permission depends on the request body (a bulk
 * endpoint that can approve or delete, say): the route-level AccessGuard only
 * sees the path and method, so the handler checks the action-specific code
 * here. Same rules as the guard: system admins pass, PERMISSIONS_MODE=audit
 * logs instead of blocking.
 */
export function assertPermission(
  user: { id?: string; isSystemAdmin?: boolean; permissions?: string[] } | undefined,
  code: string,
): void {
  if (!user) throw new ForbiddenException('Not authorised');
  if (user.isSystemAdmin || hasPermission(user.permissions, code)) return;
  if (process.env.PERMISSIONS_MODE === 'audit') {
    logger.warn(`[audit] would deny user ${user.id}: missing ${code}`);
    return;
  }
  throw new ForbiddenException(`Missing permission: ${code}`);
}
