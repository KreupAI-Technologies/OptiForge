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
import { ExitService, STANDARD_CLEARANCE } from '../../src/modules/hr/exits/exit.service';
import { PrismaService } from '../../src/modules/prisma/prisma.service';

/**
 * GAP-23 HR exits: resignation accepted by another user, clearance by every
 * department, exit interview, full & final settlement (calculated, approved
 * by another user, paid after clearance), documents and the final exit that
 * marks the employee resigned.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'hr_exits_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const as = <T>(username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: username, username, isSystemAdmin: false }, fn);
const hr = <T>(fn: () => Promise<T>) => as('hr', fn);
const lead = <T>(fn: () => Promise<T>) => as('lead', fn);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const daysAgo = (n: number) => iso(new Date(Date.now() - n * 86_400_000));

describePg('HR exits', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let svc: ExitService;
  let n = 0;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  const employee = (joined: string, status = EmployeeStatus.ACTIVE) =>
    hr(() =>
      ds.getRepository(Employee).save(
        ds.getRepository(Employee).create({
          employeeCode: `EX${++n}`,
          firstName: 'Anil',
          lastName: `Kumar ${n}`,
          fullName: `Anil Kumar ${n}`,
          employmentType: EmploymentType.FULL_TIME,
          joiningDate: joined as any,
          grossSalary: 60000,
          basicSalary: 26000,
          status,
        }),
      ),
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
    process.env.DATABASE_URL = url();
    prisma = new PrismaService();
    svc = new ExitService(prisma, ds);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  const completeItems = async (id: string) => {
    const d = await hr(() => svc.detail(id));
    for (const item of d.clearance!.clearanceItems.filter((i) => i.status === 'pending')) {
      await hr(() => svc.updateClearanceItem(id, item.id, { status: 'completed' }));
    }
  };
  const clearAll = async (
    id: string,
    depts: Array<'IT' | 'HR' | 'Finance' | 'Admin' | 'Manager'> = [
      'IT',
      'HR',
      'Finance',
      'Admin',
      'Manager',
    ],
  ) => {
    await completeItems(id);
    for (const dept of depts) {
      await hr(() => svc.signOff(id, dept));
    }
  };

  it('takes a resignation through clearance, settlement and exit', async () => {
    const e = await employee('2018-01-01');
    const r = await hr(() =>
      svc.submit({
        employeeId: e.id,
        resignationDate: daysAgo(40),
        noticePeriodDays: 60,
        resignationReason: 'better_opportunity',
      }),
    );
    expect(r).toMatchObject({
      status: 'submitted',
      employeeCode: e.employeeCode,
      noticePeriodDays: 60,
    });
    expect(r.resignationNumber).toMatch(/^RES-0000\d$/);
    await expect(
      hr(() => svc.submit({ employeeId: e.id, resignationReason: 'personal' })),
    ).rejects.toThrow(/already has resignation/);
    await expect(hr(() => svc.signOff(r.id, 'IT'))).rejects.toThrow(
      /once the resignation is accepted/,
    );

    // Accept with a last day 10 days ago: 30 days served of 60 -> 30 days shortfall.
    const accepted = await lead(() => svc.accept(r.id, { approvedLastDay: daysAgo(10) }));
    expect(accepted).toMatchObject({
      status: 'accepted',
      hrApprovedBy: 'lead',
      noticePeriodServed: 30,
      shortfallDays: 30,
      stage: 'clearance',
    });
    expect(accepted.clearance!.clearanceItems).toHaveLength(STANDARD_CLEARANCE.length);
    await expect(lead(() => svc.accept(r.id, {}))).rejects.toThrow(/only a submitted one/);

    // Clearance: IT can't sign off with open items or unreturned assets.
    await expect(hr(() => svc.signOff(r.id, 'IT'))).rejects.toThrow(/open items/);
    let d = await hr(() =>
      svc.addAssetReturn(r.id, {
        assetType: 'laptop',
        assetName: 'ThinkPad T14',
        assetTag: 'LT-77',
      }),
    );
    const laptop = d.clearance!.assetReturns[0];
    await expect(
      hr(() => svc.recordAssetReturn(r.id, laptop.id, { status: 'damaged' })),
    ).rejects.toThrow(/amount to recover/);
    await hr(() =>
      svc.recordAssetReturn(r.id, laptop.id, { status: 'damaged', recoveryAmount: 5000 }),
    );

    // Exit interview.
    await hr(() =>
      svc.scheduleInterview(r.id, { scheduledDate: daysAgo(11), interviewerName: 'HR' }),
    );
    d = await hr(() =>
      svc.recordInterview(r.id, {
        reasonForLeaving: 'Growth',
        overallExperience: 4,
        wouldRejoin: true,
      }),
    );
    expect(d.exitInterview).toMatchObject({ status: 'completed', overallExperience: 4 });

    // Settlement: 8+ years of service -> gratuity; shortfall -> notice recovery; laptop damage recovered.
    d = await hr(() => svc.calculateSettlement(r.id, { bonus: 10000, taxDeduction: 2000 }));
    const s = d.settlement!;
    expect(s.status).toBe('pending_approval');
    expect(Number(s.noticePeriodRecovery)).toBe(60000);
    expect(Number(s.assetRecovery)).toBe(5000);
    expect(Number(s.gratuity)).toBeGreaterThan(0);
    expect(Number(s.netPayable)).toBeCloseTo(
      Number(s.totalEarnings) - Number(s.totalDeductions),
      2,
    );
    await expect(hr(() => svc.approveSettlement(r.id))).rejects.toThrow(/Another user/);
    // Recoveries are final only once IT signs off.
    await expect(lead(() => svc.approveSettlement(r.id))).rejects.toThrow(/IT must sign off/);
    // A changed recovery sends the calculated settlement back for recalculation.
    d = await hr(() =>
      svc.recordAssetReturn(r.id, laptop.id, { status: 'damaged', recoveryAmount: 6000 }),
    );
    expect(d.settlement!.status).toBe('pending');
    await completeItems(r.id);
    await hr(() => svc.signOff(r.id, 'IT'));
    await expect(lead(() => svc.approveSettlement(r.id))).rejects.toThrow(
      /recalculate the settlement/,
    );
    d = await hr(() => svc.calculateSettlement(r.id, { bonus: 10000, taxDeduction: 2000 }));
    expect(Number(d.settlement!.assetRecovery)).toBe(6000);
    await lead(() => svc.approveSettlement(r.id));
    await expect(
      hr(() => svc.paySettlement(r.id, { paymentMode: 'bank_transfer', paymentReference: 'UTR1' })),
    ).rejects.toThrow(/Complete the clearance/);
    await expect(hr(() => svc.calculateSettlement(r.id, {}))).rejects.toThrow(
      /no longer be recalculated/,
    );

    await clearAll(r.id, ['HR', 'Finance', 'Admin', 'Manager']);
    d = await hr(() => svc.detail(r.id));
    expect(d.clearance!.status).toBe('completed');
    expect(d.stage).toBe('settlement');
    await expect(hr(() => svc.generateDocument(r.id, 'relieving_letter'))).rejects.toThrow(
      /settlement paid/,
    );
    await expect(hr(() => svc.complete(r.id))).rejects.toThrow(/not paid/);
    d = await hr(() =>
      svc.paySettlement(r.id, { paymentMode: 'bank_transfer', paymentReference: 'UTR1' }),
    );
    expect(d.stage).toBe('ready_to_exit');

    d = await hr(() => svc.generateDocument(r.id, 'relieving_letter'));
    d = await hr(() => svc.generateDocument(r.id, 'experience_certificate'));
    expect(d.exitDocuments.map((x) => x.documentType).sort()).toEqual([
      'experience_certificate',
      'relieving_letter',
    ]);
    await expect(hr(() => svc.generateDocument(r.id, 'relieving_letter'))).rejects.toThrow(
      /already issued/,
    );
    await hr(() => svc.deliverDocument(r.id, d.exitDocuments[0].id, { deliveryMode: 'email' }));

    d = await hr(() => svc.complete(r.id));
    expect(d.status).toBe('exited');
    const after = await hr(() => ds.getRepository(Employee).findOneByOrFail({ id: e.id }));
    expect(after.status).toBe(EmployeeStatus.RESIGNED);
    expect(String(after.lastWorkingDay).slice(0, 10)).toBe(daysAgo(10));
  });

  it('early release waives the shortfall; rejected and withdrawn resignations stop the exit', async () => {
    const e = await employee(daysAgo(400));
    const r = await hr(() =>
      svc.submit({
        employeeId: e.id,
        resignationDate: daysAgo(5),
        noticePeriodDays: 30,
        resignationReason: 'relocation',
      }),
    );
    await lead(() => svc.accept(r.id, {}));
    await expect(
      hr(() => svc.requestEarlyRelease(r.id, { earlyReleaseDate: daysAgo(10), reason: 'x' })),
    ).rejects.toThrow(/before the resignation date/);
    await hr(() =>
      svc.requestEarlyRelease(r.id, { earlyReleaseDate: daysAgo(1), reason: 'Moving city' }),
    );
    const d = await lead(() => svc.decideEarlyRelease(r.id, true));
    expect(d).toMatchObject({
      status: 'accepted',
      earlyReleaseApproved: true,
      noticePeriodServed: 4,
      shortfallDays: 26,
    });
    const calc = await hr(() => svc.calculateSettlement(r.id, {}));
    expect(Number(calc.settlement!.noticePeriodRecovery)).toBe(0);
    expect(Number(calc.settlement!.gratuity)).toBe(0); // about a year of service
    // A further early release re-opens the calculated settlement for recalculation.
    await hr(() =>
      svc.requestEarlyRelease(r.id, { earlyReleaseDate: daysAgo(2), reason: 'Earlier move' }),
    );
    const again = await lead(() => svc.decideEarlyRelease(r.id, true));
    expect(again.settlement!.status).toBe('pending');

    const w = await hr(() => svc.withdraw(r.id, 'Stayed on'));
    expect(w.status).toBe('withdrawn');
    expect(w.clearance!.status).toBe('on_hold');

    const e2 = await employee('2020-01-01');
    const r2 = await hr(() => svc.submit({ employeeId: e2.id, resignationReason: 'personal' }));
    await expect(lead(() => svc.reject(r2.id, ''))).resolves.toBeDefined();
    expect((await hr(() => svc.detail(r2.id))).status).toBe('rejected');
    // A new resignation can be raised after a rejection.
    await expect(
      hr(() => svc.submit({ employeeId: e2.id, resignationReason: 'personal' })),
    ).resolves.toMatchObject({ status: 'submitted' });
    const summary = await hr(() => svc.summary());
    expect(summary.pendingAcceptance).toBe(1);
  });
});
