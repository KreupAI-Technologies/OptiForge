import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import {
  assertNotOwnRecord,
  isApprovalTransition,
  selfApprovalAllowed,
} from '../../common/approvals/segregation-of-duties';
import { TenantContext } from '../../common/tenancy/tenant-context';

function accessor(model: string): string {
  return model.charAt(0).toLowerCase() + model.slice(1);
}

/**
 * Prisma `update` hook: refuses an update that sets an approval field on a row
 * the current user raised. `base` is the un-extended client, used to read the
 * row as it is before the update.
 */
export function separationOfDutiesUpdateHook(base: any) {
  return async ({
    model,
    args,
    query,
  }: {
    model: string;
    args: any;
    query: (a: any) => Promise<any>;
  }) => {
    if (
      TenantContext.current() &&
      !selfApprovalAllowed() &&
      isApprovalTransition(undefined, args?.data)
    ) {
      const before = await base[accessor(model)].findUnique({ where: args.where });
      if (isApprovalTransition(before, args.data)) {
        assertNotOwnRecord(before);
      }
    }
    return query(args);
  };
}

/**
 * The Prisma client, with query hooks for rules that must hold whichever
 * service runs the query:
 * - separation of duties: an update that sets an approval field (approvedBy,
 *   approvedAt, ...) on a row the current user raised is refused.
 *
 * The constructor returns the extended client; Nest injects that object, and
 * the class's own methods stay reachable through it.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private static readonly logger = new Logger('PrismaService');

  constructor() {
    super();
    if (selfApprovalAllowed()) {
      PrismaService.logger.warn('ALLOW_SELF_APPROVAL=true: users can approve their own records');
    }
    return this.$extends({
      query: { $allModels: { update: separationOfDutiesUpdateHook(this) } },
    }) as unknown as PrismaService;
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
