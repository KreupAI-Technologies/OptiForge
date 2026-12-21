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
import {
  LeaveApplication,
  LeavePeriod,
} from '../../src/modules/hr/entities/leave-application.entity';
import { LeaveBalance } from '../../src/modules/hr/entities/leave-balance.entity';
import { LeaveType } from '../../src/modules/hr/entities/leave-type.entity';
import { LeaveApplicationService } from '../../src/modules/hr/services/leave-application.service';

/**
 * GAP-23 HR leave: days counted from the dates, leave-type rules, overlap and
 * balance checks, approval by someone other than the applicant moving the
 * days from pending to used, rejection and cancellation giving them back.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'hr_leave_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(username: string, fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);
const emp = <T>(fn: () => Promise<T>) => as('emp', fn);
const mgr = <T>(fn: () => Promise<T>) => as('mgr', fn);

/** The next Monday at least `weeks` weeks ahead, as YYYY-MM-DD, kept inside this calendar year when possible. */
const monday = (weeks: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 7 * weeks + ((8 - d.getUTCDay()) % 7 || 7));
  return d.toISOString().slice(0, 10);
};
const plus = (s: string, n: number) =>
  new Date(Date.parse(s) + n * 86_400_000).toISOString().slice(0, 10);

describePg('HR leave applications', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: LeaveApplicationService;
  let employeeId: string;
  let casual: LeaveType;
  let earned: LeaveType;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };
  const balance = (typeId: string, year: number) =>
    as('x', () =>
      ds.getRepository(LeaveBalance).findOneByOrFail({ employeeId, leaveTypeId: typeId, year }),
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
    await ds.query(
      `INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'Company A', $2), ($3, 'Company B', $4)`,
      [A, A, B, B],
    );
    svc = new LeaveApplicationService(
      ds.getRepository(LeaveApplication),
      ds.getRepository(LeaveBalance),
      ds.getRepository(LeaveType),
      ds,
    );
    await as('hr', async () => {
      const e = await ds.getRepository(Employee).save(
        ds.getRepository(Employee).create({
          employeeCode: 'LV1',
          firstName: 'Meera',
          lastName: 'Nair',
          fullName: 'Meera Nair',
          employmentType: EmploymentType.FULL_TIME,
          joiningDate: '2020-01-01' as any,
          status: EmployeeStatus.ACTIVE,
        }),
      );
      employeeId = e.id;
      const types = ds.getRepository(LeaveType);
      casual = await types.save(
        types.create({
          code: 'CL',
          name: 'Casual Leave',
          maxDaysPerYear: 12,
          maxDaysPerApplication: 3,
          allowHalfDay: true,
          includeWeekends: false,
        }),
      );
      earned = await types.save(
        types.create({
          code: 'EL',
          name: 'Earned Leave',
          maxDaysPerYear: 18,
          minAdvanceNoticeDays: 7,
        }),
      );
      const bal = ds.getRepository(LeaveBalance);
      for (const year of [new Date().getFullYear(), new Date().getFullYear() + 1]) {
        await bal.save(
          bal.create({ employeeId, leaveTypeId: casual.id, year, allocated: 12, available: 12 }),
        );
        await bal.save(
          bal.create({ employeeId, leaveTypeId: earned.id, year, allocated: 4, available: 4 }),
        );
      }
    });
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('counts working days, enforces the type rules and runs approval against the balance', async () => {
    const mon = monday(3);
    const base = { employeeId, leaveTypeId: casual.id, reason: 'Family function' };

    // Mon-Fri with weekends excluded is 5 days: more than casual allows per application.
    await expect(
      emp(() => svc.create({ ...base, fromDate: mon, toDate: plus(mon, 4) })),
    ).rejects.toThrow(/at most 3/);
    await expect(
      emp(() => svc.create({ ...base, fromDate: plus(mon, 2), toDate: mon })),
    ).rejects.toThrow(/before it starts/);
    // Friday to Monday spans a weekend: 2 working days, the Monday afternoon only half.
    const fri = plus(mon, 4);
    const a = await emp(() =>
      svc.create({
        ...base,
        fromDate: fri,
        toDate: plus(fri, 3),
        toDatePeriod: LeavePeriod.FIRST_HALF,
        totalDays: 99,
        submit: true,
      }),
    );
    expect(a.status).toBe('Submitted');
    expect(Number(a.totalDays)).toBe(1.5);
    expect(a.applicationNumber).toMatch(/^LA-/);
    expect(Number((await balance(casual.id, new Date(fri).getFullYear())).pending)).toBe(1.5);

    // Overlapping dates are refused; earned leave needs a week's notice.
    await expect(
      emp(() =>
        svc.create({ ...base, fromDate: plus(fri, 3), toDate: plus(fri, 3), submit: true }),
      ),
    ).rejects.toThrow(/overlap/);
    const soon = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    await expect(
      emp(() => svc.create({ ...base, leaveTypeId: earned.id, fromDate: soon, toDate: soon })),
    ).rejects.toThrow(/notice/);

    // Applicant can't approve their own leave; edits are closed once submitted.
    await expect(emp(() => svc.approve(a.id))).rejects.toThrow();
    await expect(emp(() => svc.update(a.id, { reason: 'x' }))).rejects.toThrow(/can't be edited/);
    const ok = await mgr(() => svc.approve(a.id, 'Enjoy'));
    expect(ok.status).toBe('Approved');
    expect(ok.finalApproverId).toBe('mgr');
    const b1 = await balance(casual.id, new Date(fri).getFullYear());
    expect([Number(b1.pending), Number(b1.used), Number(b1.available)]).toEqual([0, 1.5, 10.5]);
    await expect(mgr(() => svc.approve(a.id))).rejects.toThrow(/submitted/);

    // Cancelling before it starts gives the days back.
    await emp(() => svc.cancel(a.id, 'Plans changed'));
    const b2 = await balance(casual.id, new Date(fri).getFullYear());
    expect([Number(b2.used), Number(b2.available)]).toEqual([0, 12]);

    // Balance: 4 earned days, a 5-day request is refused at submit; a draft is kept.
    const el = await emp(() =>
      svc.create({
        employeeId,
        leaveTypeId: earned.id,
        reason: 'Trip',
        fromDate: monday(5),
        toDate: plus(monday(5), 4),
      }),
    );
    expect(el.status).toBe('Draft');
    await expect(emp(() => svc.submit(el.id))).rejects.toThrow(/Only 4 day/);
    await emp(() => svc.update(el.id, { toDate: plus(monday(5), 3) }));
    const sub = await emp(() => svc.submit(el.id));
    expect(Number(sub.totalDays)).toBe(4);

    // Rejection needs a reason and releases the pending days; it can then be resubmitted.
    await expect(mgr(() => svc.reject(el.id, ''))).rejects.toThrow(/why/);
    await mgr(() => svc.reject(el.id, 'Quarter close'));
    expect(Number((await balance(earned.id, new Date(monday(5)).getFullYear())).pending)).toBe(0);
    await expect(emp(() => svc.remove(el.id))).rejects.toThrow(/draft/);
    const again = await emp(() => svc.submit(el.id));
    expect(again.rejectionReason).toBeNull();

    // Another company sees nothing.
    expect(await as('x', () => svc.findAll({}), B)).toHaveLength(0);
  });
});
