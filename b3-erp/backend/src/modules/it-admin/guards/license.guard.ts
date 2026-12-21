import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../../../common/decorators/public.decorator';
import { moduleOfPath } from '../../../common/access/access-policy';
import { LicenseService } from '../services/license.service';
import {
  LICENSABLE_MODULES,
  licenceModuleOf,
  moduleAllowed,
  subscriptionState,
} from '../services/license';

function joinPaths(...parts: unknown[]): string {
  return parts
    .map((p) => (Array.isArray(p) ? p[0] : p))
    .filter((p): p is string => typeof p === 'string' && p.length > 0)
    .join('/');
}

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Applies the company's subscription after authorisation: a module the
 * company has not licensed is refused, and once the subscription has ended
 * and its grace period passed, everything but administration is read-only.
 * System administrators and companies without a subscription are not limited.
 */
@Injectable()
export class LicenseGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly licences: LicenseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;
    const req = context.switchToHttp().getRequest();
    const user = req.user;
    if (!user || user.isSystemAdmin || !user.companyId) return true;

    const sub = await this.licences.subscriptionFor(user.companyId);
    if (!sub) return true;
    const path = joinPaths(
      Reflect.getMetadata(PATH_METADATA, context.getClass()),
      Reflect.getMetadata(PATH_METADATA, context.getHandler()),
    );
    const module = moduleOfPath(path);
    if (!moduleAllowed(sub, module)) {
      const name =
        LICENSABLE_MODULES.find((m) => m.code === licenceModuleOf(String(module)))?.name ?? module;
      throw new ForbiddenException(`Your company's subscription does not include ${name}.`);
    }
    if (
      !READ_METHODS.has(String(req.method).toUpperCase()) &&
      module !== 'ADMIN' &&
      module !== 'AUTHENTICATED' &&
      subscriptionState(sub) === 'expired'
    ) {
      throw new ForbiddenException(
        `Your company's subscription ended on ${sub.validUntil}; the system is read-only until it is renewed.`,
      );
    }
    return true;
  }
}
