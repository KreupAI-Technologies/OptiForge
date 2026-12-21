import { DataSource } from 'typeorm';
import { RoleStatus } from '../../it-admin/entities/role.entity';
import { UserRole, UserRoleStatus } from '../../it-admin/entities/user-role.entity';
import { UserStatus } from '../../it-admin/entities/user.entity';

/**
 * Active users of the company who hold one of these RBAC roles (it_roles code
 * or name with spaces as underscores, case-insensitive; active, unrevoked,
 * in-date membership).
 */
export async function findUsersInRoles(
  dataSource: DataSource | undefined,
  roles: string[],
  companyId: string | null,
  now = new Date(),
): Promise<string[]> {
  const wanted = [...new Set(roles.map((r) => r.trim().toUpperCase()).filter(Boolean))];
  if (!wanted.length || !dataSource || !companyId) return [];
  const rows = await dataSource
    .getRepository(UserRole)
    .createQueryBuilder('ur')
    .innerJoin('ur.role', 'r')
    .innerJoin('ur.user', 'u')
    .select('DISTINCT ur.userId', 'userId')
    .where(`(UPPER(r.code) IN (:...wanted) OR UPPER(REPLACE(r.name, ' ', '_')) IN (:...wanted))`, {
      wanted,
    })
    .andWhere('r.status = :active', { active: RoleStatus.ACTIVE })
    .andWhere('ur.status = :urActive', { urActive: UserRoleStatus.ACTIVE })
    .andWhere('ur.revokedAt IS NULL')
    .andWhere('(ur.effectiveFrom IS NULL OR ur.effectiveFrom <= :now)', { now })
    .andWhere('(ur.effectiveUntil IS NULL OR ur.effectiveUntil > :now)', { now })
    .andWhere('u.status = :uActive', { uActive: UserStatus.ACTIVE })
    .andWhere('u.companyId = :companyId', { companyId })
    .getRawMany<{ userId: string }>();
  return rows.map((r) => r.userId);
}

/**
 * Who a workflow "team" is: the RBAC roles whose holders get its
 * notifications. Override per deployment with WORKFLOW_TEAM_ROLES, a JSON
 * object such as {"sales":["SALES_HEAD"],"warehouse":["STORES"]}.
 */
export const DEFAULT_TEAM_ROLES: Record<string, string[]> = {
  sales: ['SALES_MANAGER', 'SALES_HEAD', 'SALES'],
  production: ['PRODUCTION_MANAGER', 'PRODUCTION_HEAD', 'PRODUCTION'],
  production_planning: ['PLANNING_MANAGER', 'PRODUCTION_PLANNER', 'PLANNER'],
  shop_floor: ['SHOP_FLOOR_SUPERVISOR', 'PRODUCTION_SUPERVISOR'],
  warehouse: ['WAREHOUSE_MANAGER', 'STORE_MANAGER', 'STORE_KEEPER', 'WAREHOUSE'],
  procurement: ['PROCUREMENT_HEAD', 'PROCUREMENT_MANAGER', 'BUYER', 'PROCUREMENT'],
  quality: ['QUALITY_MANAGER', 'QC_INSPECTOR', 'QUALITY'],
  finance: ['FINANCE_MANAGER', 'ACCOUNTANT', 'FINANCE'],
  logistics: ['LOGISTICS_MANAGER', 'DISPATCHER', 'LOGISTICS'],
  management: ['EXECUTIVE', 'CEO', 'COO', 'CFO', 'MANAGEMENT'],
  hr: ['HR_MANAGER', 'HR'],
};

/** When nobody holds a team's roles, its notifications go to the company's administrators. */
export const TEAM_FALLBACK_ROLES = ['ADMIN'];

export function teamRoles(team: string, env: NodeJS.ProcessEnv = process.env): string[] {
  let overrides: Record<string, unknown> = {};
  try {
    overrides = env.WORKFLOW_TEAM_ROLES ? JSON.parse(env.WORKFLOW_TEAM_ROLES) : {};
  } catch {
    overrides = {};
  }
  const own = overrides[team];
  if (Array.isArray(own) && own.every((r) => typeof r === 'string')) return own as string[];
  return DEFAULT_TEAM_ROLES[team] ?? [team.toUpperCase()];
}
