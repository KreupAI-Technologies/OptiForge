import {
  CallHandler,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { TenantContext, TenantContextValue } from './tenant-context';

export const COMPANY_HEADER = 'x-company-id';
export const COMPANY_COOKIE = 'active_company';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Decide which company a request may act on:
 * - an ordinary user: always their own company; anything the client sends is
 *   overwritten. A user with no company is refused.
 * - a system admin: the company in the x-company-id header if given, else
 *   the one picked in the app (active_company cookie), else their own
 *   company, else unscoped (null).
 */
function actor(user: any): Pick<TenantContextValue, 'userId' | 'username' | 'employeeId'> {
  return { userId: user.id, username: user.username, employeeId: user.employeeId ?? null };
}

export function resolveTenant(
  user: any,
  headerValue?: string | string[],
  cookieValue?: string,
): TenantContextValue {
  const header = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  const isSystemAdmin = !!user?.isSystemAdmin;

  if (isSystemAdmin) {
    // The company a system admin picked in the app (cookie); a header wins.
    if (!header && cookieValue && UUID_RE.test(cookieValue)) {
      return { companyId: cookieValue, ...actor(user), isSystemAdmin };
    }
    if (header) {
      if (!UUID_RE.test(header)) {
        throw new ForbiddenException(`Invalid ${COMPANY_HEADER} header`);
      }
      return { companyId: header, ...actor(user), isSystemAdmin };
    }
    return { companyId: user.companyId ?? null, ...actor(user), isSystemAdmin };
  }

  if (!user.companyId) {
    throw new ForbiddenException(
      'Your account is not assigned to a company. Ask an administrator to assign one.',
    );
  }
  return { companyId: user.companyId, ...actor(user), isSystemAdmin };
}

function overwriteCompany(value: unknown, companyId: string): void {
  if (Array.isArray(value)) {
    value.forEach((v) => overwriteCompany(v, companyId));
    return;
  }
  if (value && typeof value === 'object' && 'companyId' in (value as Record<string, unknown>)) {
    (value as Record<string, unknown>).companyId = companyId;
  }
}

/**
 * Global interceptor (runs after the auth guards, so req.user is known).
 *
 * 1. Resolves the request's company from the login (resolveTenant).
 * 2. Rewrites the request so every existing controller that reads companyId
 *    from the query string, the x-company-id header or the body sees the
 *    resolved company instead of what the client sent.
 * 3. Runs the handler inside TenantContext so TenantSubscriber can check
 *    every entity loaded or written by TypeORM.
 */
@Injectable()
export class TenantInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') {
      return next.handle();
    }
    const req = context.switchToHttp().getRequest();
    const user = req.user;
    if (!user) {
      // @Public() routes (login, health) run without a tenant.
      return next.handle();
    }

    const tenant = resolveTenant(
      user,
      req.headers?.[COMPANY_HEADER],
      req.cookies?.[COMPANY_COOKIE],
    );

    if (tenant.companyId) {
      // Only rewrite companyId where the client sent one: adding a field the
      // endpoint's DTO doesn't declare would trip forbidNonWhitelisted. Where
      // it's absent, TenantSubscriber still refuses other companies' rows and
      // stamps new rows with the right company.
      if (req.query && 'companyId' in req.query) {
        req.query.companyId = tenant.companyId;
      }
      req.headers[COMPANY_HEADER] = tenant.companyId;
      overwriteCompany(req.body, tenant.companyId);
    }

    return new Observable((subscriber) =>
      TenantContext.run(tenant, () => {
        const sub = next.handle().subscribe(subscriber);
        return () => sub.unsubscribe();
      }),
    );
  }
}
