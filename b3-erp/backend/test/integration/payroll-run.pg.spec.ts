import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { GeneralLedger } from '../../src/modules/finance/entities/general-ledger.entity';
import {
  FinancialPeriod,
  FinancialYear,
  PeriodStatus,
  PeriodType,
} from '../../src/modules/finance/entities/financial-period.entity';
import { JournalEntry, JournalEntryLine } from '../../src/modules/finance/entities/journal-entry.entity';
import { LedgerPostingService } from '../../src/modules/finance/posting/ledger-posting.service';
import { PostingAccount } from '../../src/modules/finance/posting/posting-account.entity';
import { PostingAccountsService } from '../../src/modules/finance/posting/posting-accounts.service';
import { JournalEntryService } from '../../src/modules/finance/services/journal-entry.service';
import { Employee, EmployeeStatus } from '../../src/modules/hr/entities/employee.entity';
import { Payroll, PayrollPeriod } from '../../src/modules/hr/entities/payroll.entity';
import { SalarySlip } from '../../src/modules/hr/entities/salary-slip.entity';
import { computeSlip, PayrollService } from '../../src/modules/hr/services/payroll.service';
import { PayrollStatutoryFiling } from '../../src/modules/hr/entities/payroll-statutory-filing.entity';
import { PayrollStatutoryFilingService } from '../../src/modules/hr/services/payroll-statutory-filing.service';

/**
 * GAP-23 payroll: a run is processed into slips with statutory deductions,
 * verified, approved by someone else, posted to the ledger as a balanced
 * salary journal and paid (bank journal), scoped to one company.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'payroll_run_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(username: string, fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);
const year = new Date().getFullYear();

describePg('Payroll run workflow', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let payrolls: PayrollService;
  let filings: PayrollStatutoryFilingService;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  const employee = (companyId: string, code: string, gross: number, basic: number, status = EmployeeStatus.ACTIVE) =>
    as(
      'hr',
      () =>
        ds.getRepository(Employee).save({
          employeeCode: code,
          firstName: code,
          lastName: 'Test',
          fullName: `${code} Test`,
          email: `${code.toLowerCase()}@example.com`,
          dateOfBirth: '1990-01-01' as any,
          gender: 'Male' as any,
          joiningDate: '2020-01-01' as any,
          status,
          grossSalary: gross,
          basicSalary: basic,
        } as any),
      companyId,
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
    for (const c of [A, B]) {
      await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, $2, $3)`, [c, `Company ${c.slice(-2)}`, c]);
    }
    await as('fin', async () => {
      const fy = await ds.getRepository(FinancialYear).save({
        yearCode: `FY${year}`,
        yearName: `FY ${year}`,
        startDate: `${year}-01-01` as any,
        endDate: `${year}-12-31` as any,
      } as any);
      await ds.getRepository(FinancialPeriod).save({
        financialYearId: fy.id,
        periodCode: 'P06',
        periodName: `June ${year}`,
        periodType: PeriodType.MONTH,
        periodNumber: 6,
        startDate: `${year}-06-01` as any,
        endDate: `${year}-06-30` as any,
        status: PeriodStatus.OPEN,
      } as any);
    });

    const journals = new JournalEntryService(
      ds.getRepository(JournalEntry),
      ds.getRepository(JournalEntryLine),
      ds.getRepository(GeneralLedger),
      ds,
    );
    const ledger = new LedgerPostingService(new PostingAccountsService(ds.getRepository(PostingAccount)), journals);
    payrolls = new PayrollService(
      ds.getRepository(Payroll),
      ds.getRepository(SalarySlip),
      ds.getRepository(Employee),
      ds,
      ledger,
    );
    filings = new PayrollStatutoryFilingService(ds.getRepository(PayrollStatutoryFiling));
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('computes statutory deductions', () => {
    const low = computeSlip(18000, 9000);
    expect(low).toMatchObject({ pfEmployee: 1080, esiEmployee: 135, professionalTax: 200, tds: 0 });
    expect(low.net).toBe(18000 - 1080 - 135 - 200);
    const high = computeSlip(200000, 100000);
    expect(high).toMatchObject({ pfEmployee: 1800, esiEmployee: 0, esiEmployer: 0, professionalTax: 200 });
    expect(high.tds).toBeGreaterThan(0);
  });

  it('runs draft -> processed -> verified -> approved -> posted -> paid', async () => {
    await employee(A, 'E1', 18000, 9000);
    await employee(A, 'E2', 60000, 30000, EmployeeStatus.ON_PROBATION);
    await employee(A, 'E3', 50000, 25000, EmployeeStatus.RESIGNED);
    await employee(B, 'X1', 99000, 50000);

    const run = await as('hr', () =>
      payrolls.create({
        title: `June ${year}`,
        period: PayrollPeriod.MONTHLY,
        month: 6,
        year,
        startDate: `${year}-06-01`,
        endDate: `${year}-06-30`,
        paymentDate: `${year}-06-30`,
      }),
    );
    expect(run).toMatchObject({ status: 'Draft', createdBy: 'hr' });
    await expect(
      as('hr', () =>
        payrolls.create({ title: 'dup', month: 6, year, startDate: `${year}-06-01`, endDate: `${year}-06-30`, paymentDate: `${year}-06-30` }),
      ),
    ).rejects.toThrow(/already exists/);

    await expect(as('hr', () => payrolls.verify(run.id))).rejects.toThrow(/processed/);
    const processed = await as('hr', () => payrolls.processPayroll(run.id));
    expect(processed).toMatchObject({ status: 'Processed', processedEmployees: 2, processedBy: 'hr' });
    const slips = await as('hr', () => payrolls.slips(run.id));
    expect(slips.map((s) => s.employeeCode).sort()).toEqual(['E1', 'E2']);
    expect(Number(processed.totalGrossSalary)).toBe(78000);

    // Send back discards slips; process again.
    await as('hr', () => payrolls.sendBack(run.id, 'Attendance not final'));
    expect(await as('hr', () => payrolls.slips(run.id))).toHaveLength(0);
    await as('hr', () => payrolls.processPayroll(run.id));
    await as('checker', () => payrolls.verify(run.id, 'Checked against attendance'));

    await expect(as('hr', () => payrolls.approvePayroll(run.id))).rejects.toThrow(/Another user/);
    await expect(as('hr', () => payrolls.postToGL(run.id))).rejects.toThrow(/approved/);
    const approved = await as('cfo', () => payrolls.approvePayroll(run.id));
    expect(approved).toMatchObject({ status: 'Approved', approvedBy: 'cfo' });

    const posted = await as('fin', () => payrolls.postToGL(run.id));
    expect(posted).toMatchObject({ status: 'Posted', isPosted: true, postedBy: 'fin' });
    expect(posted.journalEntryId).toBeTruthy();
    const net = (sourceType: string) =>
      ds.query(
        `SELECT a."accountCode" AS code, SUM(g."debitAmount" - g."creditAmount")::float AS net
           FROM general_ledger g JOIN journal_entries j ON j.id::text = g."journalEntryId"::text
           JOIN chart_of_accounts a ON a.id::text = g."accountId"::text
          WHERE j."sourceId" = $1 AND j."sourceType" = $2 GROUP BY a."accountCode"`,
        [run.id, sourceType],
      );
    const accrual = Object.fromEntries((await net('Payroll')).map((r: any) => [r.code, r.net]));
    const total = Object.values(accrual).reduce((s: number, v: any) => s + v, 0);
    expect(Math.round(total * 100)).toBe(0);
    const e1 = computeSlip(18000, 9000);
    const e2 = computeSlip(60000, 30000);
    expect(accrual['2210']).toBeCloseTo(-(e1.net + e2.net), 2);
    expect(accrual['2150']).toBeCloseTo(-(e1.pfEmployee * 2 + e2.pfEmployee * 2), 2);
    expect(accrual['6110']).toBeCloseTo(78000 + e1.pfEmployer + e1.esiEmployer + e2.pfEmployer + e2.esiEmployer, 2);

    await expect(as('fin', () => payrolls.markAsPaid(run.id, ' '))).rejects.toThrow(/payment reference/);
    const paid = await as('fin', () => payrolls.markAsPaid(run.id, 'NEFT-0001'));
    expect(paid).toMatchObject({ status: 'Paid', isPaid: true, paymentReferenceNumber: 'NEFT-0001' });
    const payment = Object.fromEntries((await net('PayrollPayment')).map((r: any) => [r.code, r.net]));
    expect(payment['2210']).toBeCloseTo(e1.net + e2.net, 2);
    expect((await as('fin', () => payrolls.slips(run.id))).every((s) => s.status === 'Paid')).toBe(true);
    await expect(as('fin', () => payrolls.cancel(run.id, 'x'))).rejects.toThrow(/cannot be cancelled/);

    // Statutory returns from the approved run.
    const pfReturn = await as('hr', () => filings.generateReturn('pf', 6, year));
    expect(pfReturn).toMatchObject({ category: 'pf-returns', period: `${year}-06`, status: 'generated' });
    expect(Number(pfReturn.amount)).toBeCloseTo(e1.pfEmployee * 2 + e2.pfEmployee * 2, 2);
    expect((pfReturn.details as any).employees).toBe(2);
    const esiReturn = await as('hr', () => filings.generateReturn('esi', 6, year));
    expect((esiReturn.details as any).employees).toBe(1); // only E1 is under the ESI ceiling
    const again = await as('hr', () => filings.generateReturn('pf', 6, year));
    expect(again.id).toBe(pfReturn.id);
    const filed = await as('hr', () =>
      filings.fileReturn(pfReturn.id, { challanNumber: 'TRRN-1', paidOn: `${year}-07-20` }),
    );
    expect(filed.status).toBe('filed');
    expect((filed.details as any)).toMatchObject({ challanNumber: 'TRRN-1', late: true, filedBy: 'hr' });
    await expect(as('hr', () => filings.generateReturn('pf', 6, year))).rejects.toThrow(/already filed/);
    await expect(as('hr', () => filings.remove(pfReturn.id))).rejects.toThrow(/cannot be deleted/);
    await expect(as('hr', () => filings.generateReturn('pf', 7, year))).rejects.toThrow(/No approved payroll/);

    // Company B sees none of it.
    expect(await as('hr', () => payrolls.findAll(), B)).toHaveLength(0);
  });
});
