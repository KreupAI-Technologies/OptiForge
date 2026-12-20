import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PATH_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AUTHENTICATED, hasPermission, requiredPermission } from './access-policy';
import { emitSecuritySignal } from '../security/security-signal';

function joinPaths(...parts: unknown[]): string {
  return parts
    .map((p) => (Array.isArray(p) ? p[0] : p))
    .filter((p): p is string => typeof p === 'string' && p.length > 0)
    .join('/');
}

/**
 * Global, default-deny permission check (GAP-02). Runs after JwtAuthGuard.
 *
 * - @Public() routes: skipped.
 * - System admins, '*' and SUPER_ADMIN: allowed.
 * - @Permissions('A', 'B') on the handler or controller: all listed codes are
 *   required.
 * - Otherwise the route policy (access-policy.ts) decides from the route path
 *   and HTTP method; routes it doesn't cover are denied.
 *
 * PERMISSIONS_MODE=audit logs what would be denied without blocking, for a
 * first rollout while roles are being set up. Default: enforce.
 */
@Injectable()
export class AccessGuard implements CanActivate {
  private readonly logger = new Logger(AccessGuard.name);

  constructor(
    private readonly reflector: Reflector,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') {
      return true;
    }
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) {
      return true;
    }

    const req = context.switchToHttp().getRequest();
    const user = req.user;
    if (!user) {
      // JwtAuthGuard runs first; no user here means an unauthenticated path
      // slipped through, so deny.
      throw new ForbiddenException('Not authorised');
    }
    if (user.isSystemAdmin) {
      return true;
    }

    const explicit = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, targets);
    const path = joinPaths(
      Reflect.getMetadata(PATH_METADATA, context.getClass()),
      Reflect.getMetadata(PATH_METADATA, context.getHandler()),
    );
    const required = explicit?.length ? explicit : [requiredPermission(req.method, path)];

    const missing = required.filter(
      (code) => code !== AUTHENTICATED && (!code || !hasPermission(user.permissions, code)),
    );
    if (!missing.length) {
      return true;
    }

    const detail = missing.map((c) => c ?? `no access rule for "${path}"`).join(', ');
    if (process.env.PERMISSIONS_MODE === 'audit') {
      this.logger.warn(
        `[audit] would deny ${req.method} /${path} for user ${user.id}: missing ${detail}`,
      );
      return true;
    }
    emitSecuritySignal(this.events, {
      kind: 'access_denied',
      companyId: user.companyId,
      userId: user.id,
      username: user.username,
      ip: req.ip ?? null,
      detail: { method: req.method, path: `/${path}`, missing: detail },
    });
    throw new ForbiddenException(`Missing permission: ${detail}`);
  }
}
