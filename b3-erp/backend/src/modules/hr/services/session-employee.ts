import { EntityManager } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Employee } from '../entities/employee.entity';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The signed-in user's employee record. A login's employeeId
 * (it_users.employeeId, carried in the JWT) may hold the employee's id or
 * its employee code, so both are tried; querying a uuid column with a code
 * would fail. Null when the login has no employee link or it matches nothing.
 */
export async function sessionEmployee(
  manager: Pick<EntityManager, 'getRepository'>,
): Promise<Pick<Employee, 'id' | 'employeeCode'> | null> {
  const ref = TenantContext.current()?.employeeId;
  if (!ref) return null;
  const repo = manager.getRepository(Employee);
  const e = await repo.findOne({
    where: UUID_RE.test(ref) ? [{ id: ref }, { employeeCode: ref }] : { employeeCode: ref },
    select: ['id', 'employeeCode'],
  });
  return e ?? null;
}
