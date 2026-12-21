import { DataSource } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { RoleStatus } from '../../it-admin/entities/role.entity';
import { UserRole, UserRoleStatus } from '../../it-admin/entities/user-role.entity';

/**
 * Whether the signed-in user holds this RBAC role (it_roles code or name,
 * case-insensitive; active, unrevoked, in-date membership).
 */
export async function signedInUserHoldsRole(
  dataSource: DataSource,
  role: string,
): Promise<boolean> {
  const ctx = TenantContext.current();
  if (!ctx?.userId || !ctx.companyId || !/^[0-9a-f-]{36}$/i.test(ctx.userId)) return false;
  const wanted = role.trim().toUpperCase();
  const now = new Date();
  const n = await dataSource
    .getRepository(UserRole)
    .createQueryBuilder('ur')
    .innerJoin('ur.role', 'r')
    .where('ur.userId = :userId', { userId: ctx.userId })
    .andWhere(
      `(UPPER(r.code) = :wanted OR UPPER(REPLACE(r.name, ' ', '_')) = :wanted OR UPPER(r.name) = :wanted)`,
      { wanted },
    )
    .andWhere('r.status = :active', { active: RoleStatus.ACTIVE })
    .andWhere('ur.status = :urActive', { urActive: UserRoleStatus.ACTIVE })
    .andWhere('ur.revokedAt IS NULL')
    .andWhere('(ur.effectiveFrom IS NULL OR ur.effectiveFrom <= :now)', { now })
    .andWhere('(ur.effectiveUntil IS NULL OR ur.effectiveUntil > :now)', { now })
    .getCount();
  return n > 0;
}
