import { ForbiddenException } from '@nestjs/common';
import { hasPermission } from './access-policy';

/**
 * For self-service routes (a user's own notifications, preferences, ...):
 * returns the user id the request may act on. A user may act on their own id;
 * acting on someone else's needs system admin or the given admin permission.
 * A missing id means "me".
 */
export function resolveSelfServiceUserId(
  caller: { id?: string; isSystemAdmin?: boolean; permissions?: string[] } | undefined,
  requestedUserId: string | undefined,
  adminPermission = 'ADMIN_EDIT',
): string {
  if (!caller?.id) {
    throw new ForbiddenException('Not authenticated');
  }
  if (!requestedUserId || requestedUserId === caller.id) {
    return caller.id;
  }
  if (caller.isSystemAdmin || hasPermission(caller.permissions ?? [], adminPermission)) {
    return requestedUserId;
  }
  throw new ForbiddenException('You can only act on your own records');
}
