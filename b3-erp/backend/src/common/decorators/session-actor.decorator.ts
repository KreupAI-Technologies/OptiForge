import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { actorOr } from '../tenancy/tenant-context';

/**
 * The person doing the action (approvedBy, closedBy, ...): the signed-in
 * user, never a request field. The body field named here is only used when
 * there is no session (internal calls in tests), as actorOr() does.
 */
export const SessionActor = createParamDecorator((field: string, ctx: ExecutionContext): string => {
  const req = ctx.switchToHttp().getRequest();
  const fromBody = field ? req?.body?.[field] : undefined;
  return actorOr(
    typeof fromBody === 'string' ? fromBody : undefined,
    req?.user?.username || 'system',
  );
});
