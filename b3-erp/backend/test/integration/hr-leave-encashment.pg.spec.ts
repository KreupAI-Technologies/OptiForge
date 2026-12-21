import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import {
  Employee,
  EmployeeStatus,
  EmploymentType,
} from '../../src/modules/hr/entities/employee.entity';
import { LeaveBalance } from '../../src/modules/hr/entities/leave-balance.entity';
import { LeaveEncashment } from '../../src/modules/hr/entities/leave-encashment.entity';
import { LeaveEncashmentRule } from '../../src/modules/hr/entities/leave-encashment-rule.entity';
import { LeaveType } from '../../src/modules/hr/entities/leave-type.entity';
import { LeaveEncashmentService } from '../../src/modules/hr/services/leave-encashment.service';

/**
 * Leave encashment: days and amount computed from the balance and basic
 * salary, days reserved while pending, released on rejection or
 * cancellation, moved out of the balance on the last approval level, and
 * approved by someone other than who raised it.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'hr_encash_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const as = <T>(username: string, fn: () => Promise<T>, isSystemAdmin = false) =>
  TenantContext.run({ companyId: A, userId: username, username, isSystemAdmin }, fn);
const emp = <T>(fn: () => Promise<T>) => as('emp', fn);
const mgr = <T>(fn: () => Promise<T>) => as('mgr', fn);

describePg('HR leave encashment', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: LeaveEncashmentService;
  let employeeId: string;
  let earned: LeaveType;
  const year = new Date().getFullYear();
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };
  const balance = () =>
    as('x', () =>
      ds.getRepository(LeaveBalance).findOneByOrFail({ employeeId, leaveTypeId: earned.id, year }),
    );

  beforeAll(async () => {
    admin = new DataSource({ type: 'postgres', url: baseUrl });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${DB}`);
    installTenantQueryFilter();
    ds = new DataSource({
      type: 'postgres',
      url: url(),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
      subscribers: [TenantSubscriber],
      extra: { max: 8 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'Company A', $2)`, [
      A,
      A,
    ]);
    svc = new LeaveEncashmentService(
      ds.getRepository(LeaveEncashment),
      ds.getRepository(LeaveEncashmentRule),
      ds,
    );
    await as('hr', async () => {
      const e = await ds.getRepository(Employee).save(
        ds.getRepository(Employee).create({
          employeeCode: 'EN1',
          firstName: 'Ravi',
          lastName: 'Kumar',
          fullName: 'Ravi Kumar',
          employmentType: EmploymentType.FULL_TIME,
          joiningDate: '2020-01-01' as any,
          status: EmployeeStatus.ACTIVE,
          basicSalary: 26000,
        }),
      );
      employeeId = e.id;
      const types = ds.getRepository(LeaveType);
      earned = await types.save(
        types.create({
          code: 'EL',
          name: 'Earned Leave',
          maxDaysPerYear: 18,
          allowEncashment: true,
          maxEncashmentDays: 10,
        }),
      );
      await types.save(types.create({ code: 'CL', name: 'Casual Leave', maxDaysPerYear: 12 }));
      const bal = ds.getRepository(LeaveBalance);
      await bal.save(
        bal.create({ employeeId, leaveTypeId: earned.id, year, allocated: 15, available: 15 }),
      );
    });
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('computes, reserves, rejects, resubmits and approves against the balance', async () => {
    const opts = await emp(() => svc.encashable(employeeId));
    expect(opts).toEqual([
      expect.objectContaining({ code: 'EL', encashable: 10, perDayRate: 1000 }),
    ]);

    await expect(
      emp(() => svc.create({ employeeId, leaveTypeCode: 'CL', encashedDays: 1 })),
    ).rejects.toThrow(/can't be encashed/);
    await expect(
      emp(() => svc.create({ employeeId, leaveTypeCode: 'EL', encashedDays: 11 })),
    ).rejects.toThrow(/Only 10 day/);

    const r = await emp(() =>
      svc.create({ employeeId, leaveTypeCode: 'EL', encashedDays: 6, remarks: 'year end' }),
    );
    expect(r).toMatchObject({
      status: 'pending',
      employeeName: 'Ravi Kumar',
      perDayRate: '1000.00',
      grossAmount: '6000.00',
    });
    expect(Number((await balance()).pending)).toBe(6);
    expect((await emp(() => svc.encashable(employeeId)))[0].encashable).toBe(9);

    await expect(emp(() => svc.approve(r.id))).rejects.toThrow(
      /cannot approve a record that you raised/,
    );
    await mgr(() => svc.reject(r.id, 'budget'));
    expect(Number((await balance()).pending)).toBe(0);

    await emp(() => svc.update(r.id, { encashedDays: 4 }));
    await emp(() => svc.submit(r.id));
    const ok = await mgr(() => svc.approve(r.id));
    expect(ok).toMatchObject({ status: 'approved', approvedBy: 'mgr', grossAmount: '4000.00' });
    const b = await balance();
    expect([Number(b.pending), Number(b.encashed), Number(b.available)]).toEqual([0, 4, 11]);

    await expect(mgr(() => svc.process(r.id, { paymentMode: 'bank_transfer' }))).rejects.toThrow(
      /payment reference/,
    );
    const paid = await mgr(() =>
      svc.process(r.id, { paymentMode: 'payroll', paymentMonth: '2026-12' }),
    );
    expect(paid.status).toBe('processed');
  });

  it('needs every level of a matching rule, by different approvers', async () => {
    await as('hr', () =>
      svc.saveRule(null, {
        name: 'Big',
        minAmount: 2000,
        levels: [
          { level: 1, role: 'HR_MANAGER' },
          { level: 2, role: 'FINANCE' },
        ],
      } as any),
    );
    const r = await emp(() => svc.create({ employeeId, leaveTypeCode: 'EL', encashedDays: 3 }));
    await expect(mgr(() => svc.approve(r.id))).rejects.toThrow(
      /needs a holder of the HR_MANAGER role/,
    );
    expect((await as('boss', () => svc.approve(r.id), true)).status).toBe('pending');
    await expect(as('boss', () => svc.approve(r.id), true)).rejects.toThrow(/already approved/);
    expect((await as('cfo', () => svc.approve(r.id), true)).status).toBe('approved');

    const c = await emp(() => svc.create({ employeeId, leaveTypeCode: 'EL', encashedDays: 1 }));
    await emp(() => svc.cancel(c.id));
    expect(Number((await balance()).pending)).toBe(0);
    expect(Number((await balance()).available)).toBe(8);
  });
});
