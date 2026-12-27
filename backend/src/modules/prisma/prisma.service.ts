import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import {
  assertNotOwnRecord,
  isApprovalTransition,
  selfApprovalAllowed,
} from '../../common/approvals/segregation-of-duties';
import { noteRecordChange } from '../../common/approvals/approval-watch';
import { scopeArgs } from '../../common/tenancy/prisma-tenant-scope';
import { prismaDatabaseUrl } from '../../database/prisma-url';
import { TenantContext } from '../../common/tenancy/tenant-context';

const PRISMA_WRITES = new Set([
  'create',
  'createMany',
  'createManyAndReturn',
  'update',
  'updateMany',
  'upsert',
  'delete',
  'deleteMany',
]);

const TABLES = new Map(Prisma.dmmf.datamodel.models.map((m) => [m.name, m.dbName ?? m.name]));
const tableOf = (model: string): string => TABLES.get(model) ?? model;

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
 * - company isolation: every query on a model with a companyId is scoped to
 *   the caller's company (common/tenancy/prisma-tenant-scope.ts);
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
    // Same connection settings as TypeORM (DATABASE_URL or DB_*).
    super({ datasources: { db: { url: prismaDatabaseUrl() } } });
    if (selfApprovalAllowed()) {
      PrismaService.logger.warn('ALLOW_SELF_APPROVAL=true: users can approve their own records');
    }
    const sod = separationOfDutiesUpdateHook(this);
    return this.$extends({
      query: {
        $allModels: {
          async $allOperations({ model, operation, args, query }) {
            const scoped = scopeArgs(model, operation, args);
            const result =
              operation === 'update'
                ? await sod({ model, args: scoped, query })
                : await query(scoped);
            if (PRISMA_WRITES.has(operation)) {
              const id = (result as any)?.id ?? (scoped as any)?.where?.id;
              noteRecordChange(tableOf(model), typeof id === 'string' ? id : undefined);
            }
            return result;
          },
        },
      },
    }) as unknown as PrismaService;
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
