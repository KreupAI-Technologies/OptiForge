import { SetMetadata } from '@nestjs/common';

export const ALLOW_PASSWORD_CHANGE_PENDING_KEY = 'allowPasswordChangePending';

/**
 * Marks a route as usable by a user who must change their password before
 * doing anything else (for example the initial admin). Only the change-password
 * flow and session plumbing (profile, refresh, logout) should carry this.
 */
export const AllowPasswordChangePending = () =>
  SetMetadata(ALLOW_PASSWORD_CHANGE_PENDING_KEY, true);
