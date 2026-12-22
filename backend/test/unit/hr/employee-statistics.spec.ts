import { EmployeeStatus } from '../../../src/modules/hr/entities/employee.entity';
import { employeeStatistics } from '../../../src/modules/hr/services/employee.service';

const employee = (over: Record<string, unknown>) =>
  ({ status: EmployeeStatus.ACTIVE, joiningDate: '2020-01-01', department: null, ...over }) as any;

describe('employeeStatistics', () => {
  it('counts headcount, new hires and attrition over the last year', () => {
    const stats = employeeStatistics(
      [
        employee({ department: { name: 'Assembly' } }),
        employee({ joiningDate: '2026-12-05' }),
        employee({ status: EmployeeStatus.ON_LEAVE }),
        employee({ status: EmployeeStatus.RESIGNED, lastWorkingDay: '2026-06-30' }),
        employee({ status: EmployeeStatus.RETIRED, lastWorkingDay: '2019-06-30' }),
      ],
      new Date('2026-12-22T12:00:00'),
    );
    expect(stats).toMatchObject({
      totalEmployees: 3,
      activeEmployees: 2,
      onLeaveEmployees: 1,
      newHiresThisMonth: 1,
      attritionRate: 33.3,
      employeesByDepartment: { Assembly: 1, Unassigned: 2 },
    });
  });

  it('takes someone hired and gone within the year out of the opening headcount', () => {
    const stats = employeeStatistics(
      [
        ...Array.from({ length: 100 }, () => employee({})),
        ...Array.from({ length: 10 }, () =>
          employee({
            status: EmployeeStatus.RESIGNED,
            joiningDate: '2026-02-01',
            lastWorkingDay: '2026-09-30',
          }),
        ),
      ],
      new Date('2026-12-22T12:00:00'),
    );
    expect(stats.attritionRate).toBe(10);
  });

  it('has no attrition without employees', () => {
    expect(employeeStatistics([], new Date()).attritionRate).toBe(0);
  });
});
