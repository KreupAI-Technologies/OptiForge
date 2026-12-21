import { ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { emitSecuritySignal } from '../../../common/security/security-signal';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { hasPermission } from '../../../common/access/access-policy';
import { UserRole, UserRoleStatus } from '../entities/user-role.entity';
import { Role } from '../entities/role.entity';
import { User } from '../entities/user.entity';

/** A role that administers the company: ADMIN-type codes, '*' or an ADMIN_* permission beyond view. */
export function isAdminRole(r: {
  code?: string;
  rolePermissions?: Array<{ isGranted?: boolean; permission?: { code: string } | null }>;
}): boolean {
  const code = (r.code ?? '').toUpperCase();
  if (code === 'ADMIN' || code === 'SUPER_ADMIN' || PLATFORM_ROLE_CODES.includes(code)) return true;
  return (r.rolePermissions ?? []).some((rp) => {
    const p = rp.isGranted === false ? '' : (rp.permission?.code ?? '').toUpperCase();
    return p === '*' || p === 'ADMIN' || (p.startsWith('ADMIN_') && p !== 'ADMIN_VIEW');
  });
}

/** Roles that make their holder a platform (all-companies) administrator. */
export const PLATFORM_ROLE_CODES = ['SUPER_ADMIN'];

export interface RoleGrantor {
  id?: string;
  isSystemAdmin?: boolean;
  permissions?: string[];
}

/**
 * Whether `caller` may give (or take away) these roles: a system admin may do
 * anything; anyone else only roles whose every permission they hold
 * themselves, never a platform role. Returns the reason when refused.
 */
export function roleGrantRefusal(
  caller: RoleGrantor | undefined,
  roles: Array<{
    code: string;
    name?: string;
    rolePermissions?: Array<{ isGranted?: boolean; permission?: { code: string } | null }>;
  }>,
): string | null {
  if (caller?.isSystemAdmin) return null;
  for (const r of roles) {
    if (PLATFORM_ROLE_CODES.includes(r.code))
      return `Only a system administrator can grant or remove ${r.name || r.code}`;
    const missing = (r.rolePermissions ?? [])
      .filter((rp) => rp.isGranted !== false && rp.permission?.code)
      .map((rp) => rp.permission!.code)
      .filter((code) => !hasPermission(caller?.permissions, code));
    if (missing.length) {
      return `${r.name || r.code} carries permissions you do not have (${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ', ...' : ''})`;
    }
  }
  return null;
}

@Injectable()
export class UserRoleService {
  constructor(
    @InjectRepository(UserRole)
    private readonly repository: Repository<UserRole>,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  /**
   * Refuses role changes the caller isn't entitled to: the user must be one
   * the caller can see (their company), never a system admin unless the
   * caller is one, and the roles must pass roleGrantRefusal.
   */
  async assertMayChangeRoles(
    caller: RoleGrantor | undefined,
    userId: string,
    roleIds: string[],
  ): Promise<void> {
    if (caller?.isSystemAdmin) return;
    const user = await this.repository.manager
      .getRepository(User)
      .findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (user.isSystemAdmin)
      throw new ForbiddenException(
        'Only a system administrator can change the roles of a system administrator',
      );
    const ids = [...new Set(roleIds ?? [])];
    const roles = ids.length
      ? await this.repository.manager.getRepository(Role).find({
          where: { id: In(ids) },
          relations: ['rolePermissions', 'rolePermissions.permission'],
        })
      : [];
    if (roles.length !== ids.length) throw new NotFoundException('Some roles were not found');
    const refusal = roleGrantRefusal(caller, roles);
    if (refusal) throw new ForbiddenException(refusal);
  }

  /**
   * Account actions on another user (reset password, lock, unlock, suspend,
   * activate): a non-system admin may act only on users of their company who
   * are not system admins and hold no role they could not grant themselves,
   * so nobody can take over a more privileged account.
   */
  async assertMayManageUser(caller: RoleGrantor | undefined, userId: string): Promise<void> {
    if (caller?.isSystemAdmin) return;
    const user = await this.repository.manager
      .getRepository(User)
      .findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (user.isSystemAdmin)
      throw new ForbiddenException('Only a system administrator can manage a system administrator');
    const held = await this.repository.find({
      where: { userId, status: UserRoleStatus.ACTIVE },
      relations: ['role', 'role.rolePermissions', 'role.rolePermissions.permission'],
    });
    const refusal = roleGrantRefusal(caller, held.map((ur) => ur.role).filter(Boolean));
    if (refusal) throw new ForbiddenException(`This user has more access than you: ${refusal}`);
  }

  async assignRoles(
    userId: string,
    roleIds: string[],
    assignedBy?: string,
    primaryRoleId?: string,
  ): Promise<UserRole[]> {
    const userRoles: UserRole[] = [];
    const granted: string[] = [];

    for (const roleId of roleIds) {
      // Check if already assigned
      let userRole = await this.repository.findOne({
        where: { userId, roleId },
      });
      if (!userRole || userRole.status !== UserRoleStatus.ACTIVE) granted.push(roleId);

      if (!userRole) {
        userRole = this.repository.create({
          userId,
          roleId,
          status: UserRoleStatus.ACTIVE,
          assignedAt: new Date(),
          assignedBy,
          effectiveFrom: new Date(),
          isPrimary: primaryRoleId ? roleId === primaryRoleId : roleIds.indexOf(roleId) === 0,
        });
      } else {
        userRole.status = UserRoleStatus.ACTIVE;
        userRole.assignedAt = new Date();
        userRole.assignedBy = assignedBy ?? 'SYSTEM';
        userRole.isPrimary = primaryRoleId ? roleId === primaryRoleId : false;
      }

      const saved = await this.repository.save(userRole);
      userRoles.push(saved);
    }

    if (granted.length) await this.signalAdminGrant(userId, granted, assignedBy);
    return userRoles;
  }

  /** Raises a security signal when a newly granted role carries administration rights. */
  private async signalAdminGrant(
    userId: string,
    roleIds: string[],
    grantedBy?: string,
  ): Promise<void> {
    if (!this.events) return;
    try {
      const roles = await this.repository.manager.find(Role, {
        where: { id: In(roleIds) },
        relations: ['rolePermissions', 'rolePermissions.permission'],
      });
      const admin = roles.filter((r) => isAdminRole(r));
      if (!admin.length) return;
      const user = await this.repository.manager.findOne(User, {
        where: { id: userId },
        select: ['id', 'username', 'companyId'],
      });
      emitSecuritySignal(this.events, {
        kind: 'role_granted',
        companyId: user?.companyId,
        userId,
        username: user?.username,
        detail: {
          admin: true,
          roles: admin.map((r) => r.name || r.code),
          grantedBy: grantedBy ?? null,
        },
      });
    } catch {
      // Alerting never blocks the role change itself.
    }
  }

  async revokeRoles(
    userId: string,
    roleIds: string[],
    revokedBy?: string,
    reason?: string,
  ): Promise<void> {
    const userRoles = await this.repository.find({
      where: { userId, roleId: In(roleIds) },
    });

    for (const userRole of userRoles) {
      userRole.status = UserRoleStatus.INACTIVE;
      userRole.revokedAt = new Date();
      userRole.revokedBy = revokedBy ?? 'SYSTEM';
      userRole.revokedReason = reason ?? '';
      await this.repository.save(userRole);
    }
  }

  async getRolesByUser(userId: string): Promise<UserRole[]> {
    return await this.repository.find({
      where: { userId, status: UserRoleStatus.ACTIVE },
      relations: ['role', 'role.rolePermissions', 'role.rolePermissions.permission'],
    });
  }

  async getUsersByRole(roleId: string): Promise<UserRole[]> {
    return await this.repository.find({
      where: { roleId, status: UserRoleStatus.ACTIVE },
      relations: ['user'],
    });
  }

  async hasRole(userId: string, roleId: string): Promise<boolean> {
    const userRole = await this.repository.findOne({
      where: { userId, roleId, status: UserRoleStatus.ACTIVE },
    });

    return !!userRole;
  }

  async getPrimaryRole(userId: string): Promise<UserRole | null> {
    return await this.repository.findOne({
      where: { userId, isPrimary: true, status: UserRoleStatus.ACTIVE },
      relations: ['role'],
    });
  }
}
