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
import {
  JournalEntry,
  JournalEntryLine,
} from '../../src/modules/finance/entities/journal-entry.entity';
import { LedgerPostingService } from '../../src/modules/finance/posting/ledger-posting.service';
import { PostingAccount } from '../../src/modules/finance/posting/posting-account.entity';
import { PostingAccountsService } from '../../src/modules/finance/posting/posting-accounts.service';
import { JournalEntryService } from '../../src/modules/finance/services/journal-entry.service';
import { Employee, EmployeeStatus } from '../../src/modules/hr/entities/employee.entity';
import { Payroll, PayrollPeriod } from '../../src/modules/hr/entities/payroll.entity';
import { SalarySlip } from '../../src/modules/hr/entities/salary-slip.entity';
import { computeSlip, PayrollService } from '../../src/modules/hr/services/payroll.service';
import { PrismaService } from '../../src/modules/prisma/prisma.service';
import { BonusService, bonusFor } from '../../src/modules/hr/services/bonus.service';
import { PayrollStatutoryFiling } from '../../src/modules/hr/entities/payroll-statutory-filing.entity';
import { PayrollStatutoryFilingService } from '../../src/modules/hr/services/payroll-statutory-filing.service';
import { SalarySlipService } from '../../src/modules/hr/services/salary-slip.service';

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
  let prisma: PrismaService;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  const employee = (
    companyId: string,
    code: string,
    gross: number,
    basic: number,
    status = EmployeeStatus.ACTIVE,
  ) =>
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
      await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, $2, $3)`, [
        c,
        `Company ${c.slice(-2)}`,
        c,
      ]);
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
      await ds.getRepository(FinancialPeriod).save({
        financialYearId: fy.id,
        periodCode: 'P07',
        periodName: `July ${year}`,
        periodType: PeriodType.MONTH,
        periodNumber: 7,
        startDate: `${year}-07-01` as any,
        endDate: `${year}-07-31` as any,
        status: PeriodStatus.OPEN,
      } as any);
      await ds.getRepository(FinancialPeriod).save({
        financialYearId: fy.id,
        periodCode: 'P08',
        periodName: `August ${year}`,
        periodType: PeriodType.MONTH,
        periodNumber: 8,
        startDate: `${year}-08-01` as any,
        endDate: `${year}-08-31` as any,
        status: PeriodStatus.OPEN,
      } as any);
      await ds.getRepository(FinancialPeriod).save({
        financialYearId: fy.id,
        periodCode: 'P11',
        periodName: `November ${year}`,
        periodType: PeriodType.MONTH,
        periodNumber: 11,
        startDate: `${year}-11-01` as any,
        endDate: `${year}-11-30` as any,
        status: PeriodStatus.OPEN,
      } as any);
    });

    const journals = new JournalEntryService(
      ds.getRepository(JournalEntry),
      ds.getRepository(JournalEntryLine),
      ds.getRepository(GeneralLedger),
      ds,
    );
    process.env.DATABASE_URL = url();
    prisma = new PrismaService();
    const ledger = new LedgerPostingService(
      new PostingAccountsService(ds.getRepository(PostingAccount)),
      journals,
    );
    payrolls = new PayrollService(
      ds.getRepository(Payroll),
      ds.getRepository(SalarySlip),
      ds.getRepository(Employee),
      ds,
      ledger,
      prisma,
    );
    filings = new PayrollStatutoryFilingService(ds.getRepository(PayrollStatutoryFiling));
  });

  afterAll(async () => {
    await prisma?.$disconnect();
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
    expect(high).toMatchObject({
      pfEmployee: 1800,
      esiEmployee: 0,
      esiEmployer: 0,
      professionalTax: 200,
    });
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
        payrolls.create({
          title: 'dup',
          month: 6,
          year,
          startDate: `${year}-06-01`,
          endDate: `${year}-06-30`,
          paymentDate: `${year}-06-30`,
        }),
      ),
    ).rejects.toThrow(/already exists/);

    await expect(as('hr', () => payrolls.verify(run.id))).rejects.toThrow(/processed/);
    const processed = await as('hr', () => payrolls.processPayroll(run.id));
    expect(processed).toMatchObject({
      status: 'Processed',
      processedEmployees: 2,
      processedBy: 'hr',
    });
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
    expect(accrual['6110']).toBeCloseTo(
      78000 + e1.pfEmployer + e1.esiEmployer + e2.pfEmployer + e2.esiEmployer,
      2,
    );
    // Professional tax goes to Professional Tax Payable (2140), not Labour Welfare Fund (2170).
    expect(accrual['2140']).toBeCloseTo(-(e1.professionalTax + e2.professionalTax), 2);
    expect(accrual['2170']).toBeUndefined();

    // Posted slips are frozen.
    const slipSvc = new SalarySlipService(ds.getRepository(SalarySlip));
    const postedSlip = (await as('fin', () => payrolls.slips(run.id)))[0];
    await expect(as('hr', () => slipSvc.update(postedSlip.id, { netSalary: 1 }))).rejects.toThrow(
      /cannot be changed/,
    );
    await expect(as('hr', () => slipSvc.remove(postedSlip.id))).rejects.toThrow(
      /cannot be changed/,
    );

    await expect(as('fin', () => payrolls.markAsPaid(run.id, ' '))).rejects.toThrow(
      /payment reference/,
    );
    const paid = await as('fin', () => payrolls.markAsPaid(run.id, 'NEFT-0001'));
    expect(paid).toMatchObject({
      status: 'Paid',
      isPaid: true,
      paymentReferenceNumber: 'NEFT-0001',
    });
    const payment = Object.fromEntries(
      (await net('PayrollPayment')).map((r: any) => [r.code, r.net]),
    );
    expect(payment['2210']).toBeCloseTo(e1.net + e2.net, 2);
    expect((await as('fin', () => payrolls.slips(run.id))).every((s) => s.status === 'Paid')).toBe(
      true,
    );
    await expect(as('fin', () => payrolls.cancel(run.id, 'x'))).rejects.toThrow(
      /cannot be cancelled/,
    );

    // Statutory returns from the approved run.
    const pfReturn = await as('hr', () => filings.generateReturn('pf', 6, year));
    expect(pfReturn).toMatchObject({
      category: 'pf-returns',
      period: `${year}-06`,
      status: 'generated',
    });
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
    expect(filed.details as any).toMatchObject({
      challanNumber: 'TRRN-1',
      late: true,
      filedBy: 'hr',
    });
    await expect(as('hr', () => filings.generateReturn('pf', 6, year))).rejects.toThrow(
      /already filed/,
    );
    await expect(as('hr', () => filings.remove(pfReturn.id))).rejects.toThrow(/cannot be deleted/);
    await expect(as('hr', () => filings.generateReturn('pf', 7, year))).rejects.toThrow(
      /No approved payroll/,
    );

    // A filed return cannot be rewritten through the generic update.
    await expect(
      as('hr', () => filings.update(pfReturn.id, { status: 'generated' } as any)),
    ).rejects.toThrow(/filed return/);
    // Concurrent generation of the same month's return yields one row.
    const [g1, g2] = await Promise.all([
      as('hr', () => filings.generateReturn('esi', 6, year)),
      as('hr', () => filings.generateReturn('esi', 6, year)),
    ]);
    expect(g1.id).toBe(g2.id);

    // Weekly runs in the same month are allowed when their dates do not overlap.
    const w1 = await as('hr', () =>
      payrolls.create({
        title: 'W1',
        period: PayrollPeriod.WEEKLY,
        month: 9,
        year,
        startDate: `${year}-09-01`,
        endDate: `${year}-09-07`,
        paymentDate: `${year}-09-08`,
      }),
    );
    const w2 = await as('hr', () =>
      payrolls.create({
        title: 'W2',
        period: PayrollPeriod.WEEKLY,
        month: 9,
        year,
        startDate: `${year}-09-08`,
        endDate: `${year}-09-14`,
        paymentDate: `${year}-09-15`,
      }),
    );
    await expect(
      as('hr', () =>
        payrolls.create({
          title: 'W2b',
          period: PayrollPeriod.WEEKLY,
          month: 9,
          year,
          startDate: `${year}-09-05`,
          endDate: `${year}-09-11`,
          paymentDate: `${year}-09-12`,
        }),
      ),
    ).rejects.toThrow(/already exists/);
    await as('hr', () => payrolls.remove(w1.id));
    await as('hr', () => payrolls.remove(w2.id));

    // Company B sees none of it.
    expect(await as('hr', () => payrolls.findAll(), B)).toHaveLength(0);
  });

  it('withholds loan EMIs and advance instalments due in the month and settles them on payment', async () => {
    const [e1, e2] = await as('hr', () =>
      Promise.all(
        ['E1', 'E2'].map((code) =>
          ds.getRepository(Employee).findOneByOrFail({ employeeCode: code }),
        ),
      ),
    );
    await as('hr', async () => {
      const type = await prisma.loanType.create({
        data: { code: 'PL', name: 'Personal loan', interestType: 'Simple', companyId: A } as any,
      });
      const loan = await prisma.employeeLoan.create({
        data: {
          loanNumber: 'LN-T-1',
          loanTypeId: type.id,
          employeeId: e2.id,
          requestedAmount: 45000,
          approvedAmount: 45000,
          tenureMonths: 10,
          emiAmount: 5000,
          totalRepayable: 50000,
          outstandingBalance: 50000,
          remainingEMIs: 10,
          status: 'Disbursed',
          companyId: A,
        } as any,
      });
      await prisma.loanRepayment.create({
        data: {
          loanId: loan.id,
          emiNumber: 1,
          dueDate: new Date(`${year}-07-10T00:00:00Z`),
          principalAmount: 4500,
          interestAmount: 500,
          emiAmount: 5000,
          balanceAfterEMI: 45000,
          companyId: A,
        } as any,
      });
      const adv = await prisma.salaryAdvance.create({
        data: {
          advanceNumber: 'ADV-T-1',
          employeeId: e1.id,
          requestedAmount: 4000,
          approvedAmount: 4000,
          repaymentMonths: 2,
          monthlyDeduction: 2000,
          balanceAmount: 4000,
          status: 'Disbursed',
          companyId: A,
        } as any,
      });
      await prisma.advanceRecovery.create({
        data: {
          advanceId: adv.id,
          installmentNumber: 1,
          dueDate: new Date(`${year}-07-05T00:00:00Z`),
          amount: 2000,
          balanceAfter: 2000,
          companyId: A,
        } as any,
      });
    });

    const run = await as('hr', () =>
      payrolls.create({
        title: `July ${year}`,
        month: 7,
        year,
        startDate: `${year}-07-01`,
        endDate: `${year}-07-31`,
        paymentDate: `${year}-07-31`,
      }),
    );
    await as('hr', () => payrolls.processPayroll(run.id));
    const slips = await as('hr', () => payrolls.slips(run.id));
    const s1 = slips.find((s) => s.employeeCode === 'E1')!;
    const s2 = slips.find((s) => s.employeeCode === 'E2')!;
    expect(Number(s2.loan)).toBe(5000);
    expect(Number(s2.netSalary)).toBeCloseTo(computeSlip(60000, 30000).net - 5000, 2);
    expect(Number(s1.advance)).toBe(2000);
    expect(s2.deductions.map((d) => d.component)).toContain('Loan EMI');

    await as('checker', () => payrolls.verify(run.id));
    await as('cfo', () => payrolls.approvePayroll(run.id));
    await as('fin', () => payrolls.postToGL(run.id));
    const rows = await ds.query(
      `SELECT a."accountCode" AS code, SUM(g."debitAmount" - g."creditAmount")::float AS net
         FROM general_ledger g JOIN journal_entries j ON j.id::text = g."journalEntryId"::text
         JOIN chart_of_accounts a ON a.id::text = g."accountId"::text
        WHERE j."sourceId" = $1 AND j."sourceType" = 'Payroll' GROUP BY a."accountCode"`,
      [run.id],
    );
    const acc = Object.fromEntries(rows.map((r: any) => [r.code, r.net]));
    expect(acc['1330']).toBeCloseTo(-(4500 + 2000), 2);
    expect(acc['7010']).toBeCloseTo(-500, 2);
    expect(Math.round(Object.values(acc).reduce((t: number, v: any) => t + v, 0) * 100)).toBe(0);

    await as('fin', () => payrolls.markAsPaid(run.id, 'NEFT-0002'));
    const [emi, inst] = await as(
      'hr',
      async () =>
        [
          await prisma.loanRepayment.findFirstOrThrow({
            where: { emiNumber: 1 },
            include: { loan: true },
          }),
          await prisma.advanceRecovery.findFirstOrThrow({
            where: { installmentNumber: 1 },
            include: { advance: true },
          }),
        ] as const,
    );
    expect(emi.status).toBe('Deducted');
    expect(emi.payslipId).toBe(s2.id);
    expect(emi.loan).toMatchObject({ paidEMIs: 1, status: 'Active' });
    expect(inst.status).toBe('Deducted');
    expect(inst.advance).toMatchObject({ status: 'Repaying' });
    // Settling again is idempotent.
    const resettled = await as('fin', () => payrolls.settleRecoveries(run.id));
    expect(resettled.metadata?.recoveryErrors).toBeUndefined();
    const emiAgain = await as('hr', () =>
      prisma.loanRepayment.findFirstOrThrow({ where: { emiNumber: 1 }, include: { loan: true } }),
    );
    expect(emiAgain.loan).toMatchObject({ paidEMIs: 1 });
  });

  it('computes bonuses, pays approved ones with the next payroll and taxes them in that month', async () => {
    expect(
      bonusFor(
        { calculationType: 'Custom', defaultPercent: 8.33, frequency: 'Annual', isStatutory: true },
        { basic: 9000, gross: 18000, ctc: 0 },
      ),
    ).toEqual({ bonusable: 84000, amount: 6997.2 });
    expect(
      bonusFor(
        { calculationType: 'Custom', defaultPercent: 8.33, frequency: 'Annual', isStatutory: true },
        { basic: 30000, gross: 60000, ctc: 0 },
      ).amount,
    ).toBe(0);

    const bonuses = new BonusService(prisma, ds);
    const type = await as('hr', () =>
      prisma.bonusType.create({
        data: {
          code: 'SPOT',
          name: 'Spot bonus',
          calculationType: 'PercentageOfBasic',
          defaultPercent: 10,
          frequency: 'OneTime',
          companyId: A,
        } as any,
      }),
    );
    const gen = await as('hr', () =>
      bonuses.generateBonuses(type.id, `${year}-${String((year + 1) % 100).padStart(2, '0')}`),
    );
    expect(gen.created).toBe(2);
    expect(
      (
        await as('hr', () =>
          bonuses.generateBonuses(type.id, `${year}-${String((year + 1) % 100).padStart(2, '0')}`),
        )
      ).created,
    ).toBe(0);
    // A monthly scheme is generated per month, each month independently.
    const monthlyType = await as('hr', () =>
      prisma.bonusType.create({
        data: {
          code: 'MON',
          name: 'Monthly',
          calculationType: 'PercentageOfBasic',
          defaultPercent: 1,
          frequency: 'Monthly',
          companyId: A,
        } as any,
      }),
    );
    await expect(
      as('hr', () => bonuses.generateBonuses(monthlyType.id, '2030-31')),
    ).rejects.toThrow(/Pick the month/);
    expect(
      (await as('hr', () => bonuses.generateBonuses(monthlyType.id, '2030-31', 'Apr'))).created,
    ).toBe(2);
    expect(
      (await as('hr', () => bonuses.generateBonuses(monthlyType.id, '2030-31', 'May'))).created,
    ).toBe(2);
    await as('hr', () =>
      prisma.bonusCalculation.deleteMany({ where: { bonusTypeId: monthlyType.id } }),
    );
    const calcs = await as('hr', () =>
      prisma.bonusCalculation.findMany({ where: { bonusTypeId: type.id } }),
    );
    for (const c of calcs) await as('cfo', () => bonuses.approveBonusCalculation(c.id, 'cfo'));

    const e2 = await as('hr', () =>
      ds.getRepository(Employee).findOneByOrFail({ employeeCode: 'E2' }),
    );
    const run = await as('hr', () =>
      payrolls.create({
        title: `Aug ${year}`,
        month: 8,
        year,
        startDate: `${year}-08-01`,
        endDate: `${year}-08-31`,
        paymentDate: `${year}-08-31`,
      }),
    );
    await as('hr', () => payrolls.processPayroll(run.id));
    let s2 = (await as('hr', () => payrolls.slips(run.id))).find((s) => s.employeeId === e2.id)!;
    expect(Number(s2.bonus)).toBe(3000);
    const withBonus = computeSlip(60000, 30000, 1, 3000);
    expect(Number(s2.grossSalary)).toBe(63000);
    expect(Number(s2.tds)).toBeCloseTo(withBonus.tds, 2);
    expect(computeSlip(200000, 100000, 1, 50000).tds - computeSlip(200000, 100000).tds).toBeCloseTo(
      50000 * 0.25 * 1.04,
      0,
    ); // 25% slab plus cess
    expect(
      (
        await as('hr', () =>
          prisma.bonusCalculation.findFirstOrThrow({
            where: { employeeId: e2.id, bonusTypeId: type.id },
          }),
        )
      ).payslipId,
    ).toBe(s2.id);

    // Sent back: the bonus is released and picked up again.
    await as('hr', () => payrolls.sendBack(run.id, 'recheck'));
    expect(
      (
        await as('hr', () =>
          prisma.bonusCalculation.findFirstOrThrow({
            where: { employeeId: e2.id, bonusTypeId: type.id },
          }),
        )
      ).payslipId,
    ).toBeNull();
    await as('hr', () => payrolls.processPayroll(run.id));
    s2 = (await as('hr', () => payrolls.slips(run.id))).find((s) => s.employeeId === e2.id)!;
    expect(Number(s2.bonus)).toBe(3000);

    await as('checker', () => payrolls.verify(run.id));
    await as('cfo', () => payrolls.approvePayroll(run.id));
    await as('fin', () => payrolls.postToGL(run.id));
    await as('fin', () => payrolls.markAsPaid(run.id, 'NEFT-0003'));
    const paid = await as('hr', () =>
      prisma.bonusCalculation.findMany({ where: { bonusTypeId: type.id } }),
    );
    expect(paid.every((b) => b.status === 'Paid' && b.payslipId)).toBe(true);
  });

  it('carries overdue instalments forward and reserves them and bonuses for one run only', async () => {
    const e1 = await as('hr', () =>
      ds.getRepository(Employee).findOneByOrFail({ employeeCode: 'E1' }),
    );
    const { recoveryId, bonusId } = await as('hr', async () => {
      const adv = await prisma.salaryAdvance.create({
        data: {
          advanceNumber: 'ADV-T-2',
          employeeId: e1.id,
          requestedAmount: 1000,
          approvedAmount: 1000,
          repaymentMonths: 1,
          monthlyDeduction: 1000,
          balanceAmount: 1000,
          status: 'Disbursed',
          companyId: A,
        } as any,
      });
      // Due in May: no May run took it, so it is overdue by September.
      const rec = await prisma.advanceRecovery.create({
        data: {
          advanceId: adv.id,
          installmentNumber: 1,
          dueDate: new Date(`${year}-05-05T00:00:00Z`),
          amount: 1000,
          balanceAfter: 0,
          companyId: A,
        } as any,
      });
      const type = await prisma.bonusType.create({
        data: {
          code: 'ONE',
          name: 'One-off',
          calculationType: 'FixedAmount',
          defaultAmount: 500,
          frequency: 'OneTime',
          companyId: A,
        } as any,
      });
      const bonus = await prisma.bonusCalculation.create({
        data: {
          bonusTypeId: type.id,
          employeeId: e1.id,
          financialYear: '2099-00',
          eligibleDays: 30,
          bonusableAmount: 500,
          calculatedAmount: 500,
          finalAmount: 500,
          netAmount: 500,
          status: 'Approved',
          companyId: A,
        } as any,
      });
      return { recoveryId: rec.id, bonusId: bonus.id };
    });
    const [sep, oct] = await Promise.all(
      [9, 10].map((m) =>
        as('hr', () =>
          payrolls.create({
            title: `M${m}`,
            month: m,
            year,
            startDate: `${year}-${String(m).padStart(2, '0')}-01`,
            endDate: `${year}-${String(m).padStart(2, '0')}-28`,
            paymentDate: `${year}-${String(m).padStart(2, '0')}-28`,
          }),
        ),
      ),
    );
    await Promise.all([sep, oct].map((r) => as('hr', () => payrolls.processPayroll(r.id))));
    const e1Slips = (await Promise.all([sep, oct].map((r) => as('hr', () => payrolls.slips(r.id)))))
      .flat()
      .filter((s) => s.employeeId === e1.id);
    expect(e1Slips).toHaveLength(2);
    expect(e1Slips.filter((s) => Number(s.advance) === 1000)).toHaveLength(1);
    expect(e1Slips.filter((s) => Number(s.bonus) === 500)).toHaveLength(1);
    const holder = e1Slips.find((s) => Number(s.advance) === 1000)!;
    const rec = await as('hr', () =>
      prisma.advanceRecovery.findUniqueOrThrow({ where: { id: recoveryId } }),
    );
    expect(rec.payslipId).toBe(holder.id);

    // Cancelling releases the reservations.
    await Promise.all([sep, oct].map((r) => as('hr', () => payrolls.cancel(r.id, 'test'))));
    const [recAfter, bonusAfter] = await as(
      'hr',
      async () =>
        [
          await prisma.advanceRecovery.findUniqueOrThrow({ where: { id: recoveryId } }),
          await prisma.bonusCalculation.findUniqueOrThrow({ where: { id: bonusId } }),
        ] as const,
    );
    expect(recAfter).toMatchObject({ status: 'Pending', payslipId: null });
    expect(bonusAfter).toMatchObject({ status: 'Approved', payslipId: null });
  });

  it('cannot both cancel and post an approved run', async () => {
    const run = await as('hr', () =>
      payrolls.create({
        title: 'Race',
        month: 11,
        year,
        startDate: `${year}-11-01`,
        endDate: `${year}-11-30`,
        paymentDate: `${year}-11-30`,
      }),
    );
    await as('hr', () => payrolls.processPayroll(run.id));
    await as('checker', () => payrolls.verify(run.id));
    await as('cfo', () => payrolls.approvePayroll(run.id));
    const outcomes = await Promise.allSettled([
      as('fin', () => payrolls.postToGL(run.id)),
      as('hr', () => payrolls.cancel(run.id, 'race')),
    ]);
    const final = await as('hr', () => payrolls.findOne(run.id));
    expect(outcomes.filter((o) => o.status === 'fulfilled')).toHaveLength(1);
    expect(['Posted', 'Cancelled']).toContain(final.status);
    const journals = await ds.query(
      `SELECT count(*)::int AS n FROM journal_entries WHERE "sourceId" = $1`,
      [run.id],
    );
    expect(journals[0].n).toBe(final.status === 'Posted' ? 1 : 0);
  });

  it('releases the recoveries and bonus a deleted slip reserved', async () => {
    const e1 = await as('hr', () =>
      ds.getRepository(Employee).findOneByOrFail({ employeeCode: 'E1' }),
    );
    const { recoveryId, bonusId } = await as('hr', async () => {
      const adv = await prisma.salaryAdvance.create({
        data: {
          advanceNumber: 'ADV-T-3',
          employeeId: e1.id,
          requestedAmount: 700,
          approvedAmount: 700,
          repaymentMonths: 1,
          monthlyDeduction: 700,
          balanceAmount: 700,
          status: 'Disbursed',
          companyId: A,
        } as any,
      });
      const rec = await prisma.advanceRecovery.create({
        data: {
          advanceId: adv.id,
          installmentNumber: 1,
          dueDate: new Date(`${year}-12-05T00:00:00Z`),
          amount: 700,
          balanceAfter: 0,
          companyId: A,
        } as any,
      });
      const type = await prisma.bonusType.create({
        data: {
          code: 'DEL',
          name: 'Deleted-slip bonus',
          calculationType: 'FixedAmount',
          defaultAmount: 300,
          frequency: 'OneTime',
          companyId: A,
        } as any,
      });
      const bonus = await prisma.bonusCalculation.create({
        data: {
          bonusTypeId: type.id,
          employeeId: e1.id,
          financialYear: '2099-01',
          eligibleDays: 30,
          bonusableAmount: 300,
          calculatedAmount: 300,
          finalAmount: 300,
          netAmount: 300,
          status: 'Approved',
          companyId: A,
        } as any,
      });
      return { recoveryId: rec.id, bonusId: bonus.id };
    });
    const run = await as('hr', () =>
      payrolls.create({
        title: 'Dec',
        month: 12,
        year,
        startDate: `${year}-12-01`,
        endDate: `${year}-12-31`,
        paymentDate: `${year}-12-31`,
      }),
    );
    await as('hr', () => payrolls.processPayroll(run.id));
    const slip = (await as('hr', () => payrolls.slips(run.id))).find(
      (s) => s.employeeId === e1.id,
    )!;
    const reserved = await as('hr', () =>
      prisma.advanceRecovery.findUniqueOrThrow({ where: { id: recoveryId } }),
    );
    expect(reserved.payslipId).toBe(slip.id);
    expect(
      (await as('hr', () => prisma.bonusCalculation.findUniqueOrThrow({ where: { id: bonusId } })))
        .payslipId,
    ).toBe(slip.id);

    await as('hr', () => new SalarySlipService(ds.getRepository(SalarySlip)).remove(slip.id));
    const [recAfter, bonusAfter] = await as(
      'hr',
      async () =>
        [
          await prisma.advanceRecovery.findUniqueOrThrow({ where: { id: recoveryId } }),
          await prisma.bonusCalculation.findUniqueOrThrow({ where: { id: bonusId } }),
        ] as const,
    );
    expect(recAfter).toMatchObject({ status: 'Pending', payslipId: null });
    expect(bonusAfter).toMatchObject({ status: 'Approved', payslipId: null });
    expect(
      await as('hr', () => ds.getRepository(SalarySlip).findOne({ where: { id: slip.id } })),
    ).toBeNull();

    // A rerun of the month picks them up again.
    await as('hr', () => payrolls.sendBack(run.id, 'rerun'));
    await as('hr', () => payrolls.processPayroll(run.id));
    const again = (await as('hr', () => payrolls.slips(run.id))).find(
      (s) => s.employeeId === e1.id,
    )!;
    expect(
      (
        await as('hr', () =>
          prisma.advanceRecovery.findUniqueOrThrow({ where: { id: recoveryId } }),
        )
      ).payslipId,
    ).toBe(again.id);
  });
});
