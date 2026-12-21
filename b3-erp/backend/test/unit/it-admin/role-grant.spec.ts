import { ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  UserRoleService,
  roleGrantRefusal,
} from '../../../src/modules/it-admin/services/user-role.service';

const role = (code: string, perms: string[]) => ({
  id: code,
  code,
  name: code,
  rolePermissions: perms.map((p) => ({ isGranted: true, permission: { code: p } })),
});
const companyAdmin = {
  id: 'a1',
  permissions: ['ADMIN_VIEW', 'ADMIN_CREATE', 'ADMIN_EDIT', 'HR_VIEW', 'HR_EDIT', 'SALES_VIEW'],
};

describe('who may grant roles', () => {
  it('never lets a non-system admin grant a platform role', () => {
    expect(roleGrantRefusal(companyAdmin, [role('SUPER_ADMIN', [])])).toMatch(
      /system administrator/,
    );
    expect(roleGrantRefusal({ isSystemAdmin: true }, [role('SUPER_ADMIN', [])])).toBeNull();
  });

  it('allows only roles whose permissions the caller already holds', () => {
    expect(roleGrantRefusal(companyAdmin, [role('VIEWER', ['HR_VIEW', 'SALES_VIEW'])])).toBeNull();
    expect(
      roleGrantRefusal(companyAdmin, [role('ADMIN_PLUS', ['ADMIN_DELETE', 'FINANCE_APPROVE'])]),
    ).toMatch(/ADMIN_DELETE, FINANCE_APPROVE/);
    expect(
      roleGrantRefusal({ permissions: ['HR_*'] }, [role('HR', ['HR_CONFIDENTIAL_VIEW'])]),
    ).toBeNull();
  });

  function service(user: any, roles: any[]) {
    const manager = {
      getRepository: (e: any) =>
        e.name === 'User'
          ? { findOne: async () => user }
          : { find: async ({ where }: any) => roles.filter((r) => where.id._value.includes(r.id)) },
    };
    return new UserRoleService({ manager } as any);
  }

  it('refuses users outside reach, system admins and unknown roles', async () => {
    await expect(service(null, []).assertMayChangeRoles(companyAdmin, 'u9', [])).rejects.toThrow(
      NotFoundException,
    );
    await expect(
      service({ id: 'u2', isSystemAdmin: true }, []).assertMayChangeRoles(companyAdmin, 'u2', []),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service({ id: 'u2' }, []).assertMayChangeRoles(companyAdmin, 'u2', ['nope']),
    ).rejects.toThrow(NotFoundException);
    await expect(
      service({ id: 'u2' }, [role('SUPER_ADMIN', [])]).assertMayChangeRoles(companyAdmin, 'u2', [
        'SUPER_ADMIN',
      ]),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service({ id: 'u2' }, [role('VIEWER', ['HR_VIEW'])]).assertMayChangeRoles(
        companyAdmin,
        'u2',
        ['VIEWER'],
      ),
    ).resolves.toBeUndefined();
  });

  it('refuses account actions on users with more access than the caller', async () => {
    const svc = (user: any, held: any[]) =>
      new UserRoleService({
        manager: { getRepository: () => ({ findOne: async () => user }) },
        find: async () => held.map((r) => ({ role: r })),
      } as any);
    await expect(
      svc({ id: 'u2', isSystemAdmin: true }, []).assertMayManageUser(companyAdmin, 'u2'),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      svc({ id: 'u2' }, [role('SUPER_ADMIN', [])]).assertMayManageUser(companyAdmin, 'u2'),
    ).rejects.toThrow(/more access/);
    await expect(
      svc({ id: 'u2' }, [role('FIN', ['FINANCE_APPROVE'])]).assertMayManageUser(companyAdmin, 'u2'),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      svc({ id: 'u2' }, [role('VIEWER', ['HR_VIEW'])]).assertMayManageUser(companyAdmin, 'u2'),
    ).resolves.toBeUndefined();
    await expect(svc(null, []).assertMayManageUser(companyAdmin, 'u9')).rejects.toThrow(
      NotFoundException,
    );
  });
});
