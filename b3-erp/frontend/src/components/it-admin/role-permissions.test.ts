import { permissionRows } from './RolePermissionMatrix';
import { roleCodeFrom, toRole } from '@/services/role.service';
import { toBackendCreate, usernameFrom } from '@/services/user-management.service';

describe('role permissions', () => {
  it('lays permissions out as module x action', () => {
    const { rows, actions } = permissionRows([
      { id: '1', code: 'SALES_VIEW', name: '', description: '', module: 'sales', action: 'view', actions: ['view'] },
      { id: '2', code: 'SALES_APPROVE', name: '', description: '', module: 'sales', action: 'approve', actions: ['approve'] },
      { id: '3', code: 'HR_VIEW', name: '', description: '', module: 'hr', action: 'view', actions: ['view'] },
    ]);
    expect(actions).toEqual(['view', 'approve']);
    expect(rows.map((r) => [r.module, Object.keys(r.cells)])).toEqual([
      ['hr', ['view']],
      ['sales', ['view', 'approve']],
    ]);
  });

  it('reads granted permissions and the level from an API role', () => {
    const role = toRole({
      id: 'r1',
      code: 'STORE',
      name: 'Store',
      hierarchyLevel: 3,
      status: 'Active',
      rolePermissions: [
        { permissionId: 'p1', isGranted: true, permission: { id: 'p1', code: 'INVENTORY_VIEW', module: 'inventory', action: 'view' } },
        { permissionId: 'p2', isGranted: false, permission: { id: 'p2', code: 'INVENTORY_DELETE', module: 'inventory', action: 'delete' } },
      ],
    });
    expect(role.level).toBe(3);
    expect(role.permissions.map((p) => p.id)).toEqual(['p1']);
    expect(roleCodeFrom(' Store supervisor (night) ')).toBe('STORE_SUPERVISOR_NIGHT');
  });
});

describe('user create body', () => {
  it('sends CreateUserDto keys only', () => {
    expect(usernameFrom('j.doe+ops@example.com')).toBe('j.doe.ops');
    expect(
      toBackendCreate({ email: 'j.doe@example.com', firstName: 'J', lastName: 'Doe', phone: '99', jobTitle: 'Lead', roleId: 'r1', password: 'Aa#12345' }),
    ).toEqual({
      username: 'j.doe',
      email: 'j.doe@example.com',
      password: 'Aa#12345',
      firstName: 'J',
      lastName: 'Doe',
      phoneNumber: '99',
      designation: 'Lead',
      roleIds: ['r1'],
      mustChangePassword: true,
    });
  });
});
