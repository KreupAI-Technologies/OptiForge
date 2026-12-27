import { DataSource, In } from 'typeorm';
import { Employee } from '../../hr/entities/employee.entity';
import { User } from '../../it-admin/entities/user.entity';
import { holdersName, permissionOf } from './approval-access';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Names of the people an approval refers to. The reference is a user id, or
 * an employee code on records that came from HR; one that matches nobody in
 * the company is left out.
 */
export async function peopleNames(
  dataSource: DataSource | undefined,
  references: string[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const wanted = [...new Set(references.filter(Boolean))];
  if (!dataSource || !wanted.length) return names;
  const ids = wanted.filter((r) => UUID.test(r));
  const codes = wanted.filter((r) => !UUID.test(r) && !permissionOf(r));
  for (const r of wanted) {
    const holders = holdersName(r);
    if (holders) names.set(r, holders);
  }
  const fullName = (p: { firstName?: string; lastName?: string }) =>
    [p.firstName, p.lastName].filter(Boolean).join(' ');
  if (codes.length) {
    const employees = await dataSource.getRepository(Employee).find({
      select: ['id', 'employeeCode', 'firstName', 'lastName'],
      where: { employeeCode: In(codes) },
    });
    for (const e of employees) names.set(e.employeeCode, fullName(e));
  }
  if (ids.length) {
    const users = await dataSource.getRepository(User).find({
      select: ['id', 'username', 'firstName', 'lastName'],
      where: { id: In(ids) },
    });
    for (const u of users) names.set(u.id, fullName(u) || u.username);
  }
  return names;
}
