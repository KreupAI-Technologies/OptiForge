import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { GeneralLedger } from '../../src/modules/finance/entities/general-ledger.entity';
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
import { PayrollSalaryRevision } from '../../src/modules/hr/entities/payroll-salary-revision.entity';
import { PayrollTaxRecord } from '../../src/modules/hr/entities/payroll-tax-record.entity';
import { computeSlip, PayrollService } from '../../src/modules/hr/services/payroll.service';
import { PayrollSalaryRevisionService } from '../../src/modules/hr/services/payroll-salary-revision.service';
import {
  financialYearOf,
  PayrollTaxDeclarationService,
} from '../../src/modules/hr/services/payroll-tax-declaration.service';
import { PrismaService } from '../../src/modules/prisma/prisma.service';
import { PayrollTaxRecordService } from '../../src/modules/hr/services/payroll-tax-record.service';

/**
 * GAP-23 payroll: a salary revision is proposed, approved by someone else
 * and implemented onto the employee; an investment declaration is
 * submitted, verified against proofs, approved and lowers TDS in the run.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'payroll_revision_declaration_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const as = <T>(username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: username, username, isSystemAdmin: false }, fn);
const today = new Date().toISOString().slice(0, 10);

describePg('Salary revisions and tax declarations', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let payrolls: PayrollService;
  let revisions: PayrollSalaryRevisionService;
  let declarations: PayrollTaxDeclarationService;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };
  const employee = (code: string, gross: number, basic: number) =>
    as('hr', () =>
      ds.getRepository(Employee).save({
        employeeCode: code,
        firstName: code,
        lastName: 'Test',
        fullName: `${code} Test`,
        email: `${code.toLowerCase()}@example.com`,
        dateOfBirth: '1990-01-01' as any,
        gender: 'Male' as any,
        joiningDate: '2020-01-01' as any,
        status: EmployeeStatus.ACTIVE,
        grossSalary: gross,
        basicSalary: basic,
        ctc: gross * 12,
      } as any),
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
    await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, $2, $3)`, [
      A,
      'Company A',
      A,
    ]);
    process.env.DATABASE_URL = url();
    prisma = new PrismaService();
    const journals = new JournalEntryService(
      ds.getRepository(JournalEntry),
      ds.getRepository(JournalEntryLine),
      ds.getRepository(GeneralLedger),
      ds,
    );
    payrolls = new PayrollService(
      ds.getRepository(Payroll),
      ds.getRepository(SalarySlip),
      ds.getRepository(Employee),
      ds,
      new LedgerPostingService(
        new PostingAccountsService(ds.getRepository(PostingAccount)),
        journals,
      ),
      prisma,
    );
    revisions = new PayrollSalaryRevisionService(ds.getRepository(PayrollSalaryRevision));
    declarations = new PayrollTaxDeclarationService(ds.getRepository(PayrollTaxRecord));
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('old regime tax and the financial year', () => {
    expect(financialYearOf(2026, 3)).toBe('2025-26');
    expect(financialYearOf(2026, 4)).toBe('2026-27');
    // 1,50,000 a month: old regime with 2,00,000 of deductions vs new regime.
    const withDecl = computeSlip(150000, 75000, 1, 0, { deductions: 200000 });
    const oldTaxable = 150000 * 12 - 50000 - 200000; // 15,50,000
    const oldTax = (12500 + 100000 + (oldTaxable - 1000000) * 0.3) * 1.04;
    expect(withDecl.tds).toBeCloseTo(oldTax / 12, 2);
    expect(computeSlip(30000, 15000, 1, 0, { deductions: 150000 }).tds).toBe(0); // 87A rebate
  });

  it('propose -> approve (someone else) -> implement writes the employee salary', async () => {
    const e = await employee('R1', 50000, 25000);
    await expect(as('hr', () => revisions.create({ category: 'revision' } as any))).rejects.toThrow(
      /Propose/,
    );
    const r = await as('hr', () =>
      revisions.propose({
        employeeId: e.id,
        revisionType: 'annual',
        effectiveDate: today,
        incrementPercent: 10,
        reason: 'Annual cycle',
      }),
    );
    expect(r).toMatchObject({ status: 'proposed', employeeCode: 'R1' });
    expect(Number(r.revisedSalary)).toBe(55000);
    expect(Number((r.details as any).revisedBasic)).toBe(27500);
    await expect(
      as('hr', () =>
        revisions.propose({
          employeeId: e.id,
          revisionType: 'annual',
          effectiveDate: today,
          incrementPercent: 5,
          reason: 'x',
        }),
      ),
    ).rejects.toThrow(/open revision/);
    const r2 = await employee('R2', 40000, 20000);
    await expect(
      as('hr', () =>
        revisions.propose({
          employeeId: r2.id,
          revisionType: 'annual',
          effectiveDate: today,
          incrementPercent: -5,
          reason: 'x',
        }),
      ),
    ).rejects.toThrow(/Only a correction/);
    await expect(as('hr', () => revisions.implement(r.id))).rejects.toThrow(/approved/);
    await expect(as('hr', () => revisions.approve(r.id))).rejects.toThrow(/proposed a revision/);
    await as('head', () => revisions.approve(r.id));
    await expect(
      as('hr', () => revisions.update(r.id, { status: 'implemented' } as any)),
    ).rejects.toThrow(/propose, approve/);
    // Another category cannot be turned into a revision through the generic update.
    const other = await as('hr', () =>
      revisions.create({ category: 'increment-arrears', employeeId: r.employeeId } as any),
    );
    await expect(
      as('hr', () =>
        revisions.update(other.id, { category: 'revision', status: 'approved' } as any),
      ),
    ).rejects.toThrow(/propose, approve/);
    const done = await as('hr', () => revisions.implement(r.id));
    expect(done.status).toBe('implemented');
    expect((done.details as any).letterNumber).toMatch(/^INC\/\d{4}\/0001$/);
    const after = await as('hr', () => ds.getRepository(Employee).findOneByOrFail({ id: e.id }));
    expect(Number(after.grossSalary)).toBe(55000);
    expect(Number(after.basicSalary)).toBe(27500);
    expect(Number(after.ctc)).toBe(660000);
    await expect(as('hr', () => revisions.cancel(r.id, 'x'))).rejects.toThrow(
      /cannot be cancelled/,
    );
    await expect(as('hr', () => revisions.remove(r.id))).rejects.toThrow(/salary history/);

    const bulk = await as('hr', () =>
      revisions.proposeBulk({
        employeeIds: [e.id, 'missing'],
        incrementPercent: 5,
        effectiveDate: today,
        reason: 'Mid-year',
      }),
    );
    expect(bulk.created).toHaveLength(1);
    expect(bulk.skipped).toHaveLength(1);
  });

  it('declaration submitted, verified against proofs, approved, and used for TDS', async () => {
    const e = await employee('T1', 150000, 75000);
    const month = new Date().getMonth() + 1;
    const year = new Date().getFullYear();
    const fy = financialYearOf(year, month);
    await expect(
      as('emp', () =>
        declarations.save({
          employeeId: e.id,
          financialYear: fy,
          regime: 'old',
          declared: { HRA: 120000 },
        }),
      ),
    ).rejects.toThrow(/rent paid/);
    const d = await as('emp', () =>
      declarations.save({
        employeeId: e.id,
        financialYear: fy,
        regime: 'old',
        declared: { '80C': 200000, '80D': 25000 },
      }),
    );
    expect(Number(d.amount)).toBe(175000); // 80C capped at 1.5 lakh
    await as('emp', () =>
      declarations.addProof(d.id, { section: '80C', reference: 'PPF passbook', amount: 150000 }),
    );
    await as('emp', () =>
      declarations.addProof(d.id, {
        section: '80D',
        reference: 'Mediclaim receipt',
        amount: 20000,
      }),
    );
    await as('emp', () => declarations.submit(d.id));
    await expect(
      as('emp', () => declarations.verify(d.id, { verified: { '80C': 150000 } })),
    ).rejects.toThrow(/your own/);
    await expect(
      as('hr', () => declarations.verify(d.id, { verified: { '80D': 25000 } })),
    ).rejects.toThrow(/proofs show/);
    const v = await as('hr', () =>
      declarations.verify(d.id, { verified: { '80C': 150000, '80D': 20000 } }),
    );
    expect(Number(v.amount)).toBe(170000);
    await expect(as('hr', () => declarations.approve(d.id))).rejects.toThrow(/cannot also approve/);
    await as('payroll-head', () => declarations.approve(d.id));
    await expect(
      as('emp', () =>
        declarations.save({
          employeeId: e.id,
          financialYear: fy,
          regime: 'old',
          declared: { '80C': 1 },
        }),
      ),
    ).rejects.toThrow(/no longer be edited/);
    // The generic tax-record endpoints cannot write declarations.
    const records = new PayrollTaxRecordService(ds.getRepository(PayrollTaxRecord), {} as any);
    await expect(
      as('hr', () =>
        records.create({
          category: 'declarations',
          status: 'approved',
          employeeId: e.id,
          financialYear: fy,
        } as any),
      ),
    ).rejects.toThrow(/declaration workflow/);
    await expect(as('hr', () => records.update(d.id, { amount: 999999 } as any))).rejects.toThrow(
      /declaration workflow/,
    );
    const form16 = await as('hr', () =>
      records.create({ category: 'form16', employeeId: e.id, financialYear: fy } as any),
    );
    await expect(
      as('hr', () =>
        records.update(form16.id, { category: 'declarations', status: 'approved' } as any),
      ),
    ).rejects.toThrow(/declaration workflow/);

    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const run = await as('hr', () =>
      payrolls.create({
        title: 'Run',
        period: PayrollPeriod.MONTHLY,
        month,
        year,
        startDate: `${year}-${String(month).padStart(2, '0')}-01`,
        endDate: `${year}-${String(month).padStart(2, '0')}-${lastDay}`,
        paymentDate: `${year}-${String(month).padStart(2, '0')}-${lastDay}`,
      }),
    );
    await as('hr', () => payrolls.processPayroll(run.id));
    const slips = await as('hr', () => payrolls.slips(run.id));
    const slip = slips.find((s) => s.employeeCode === 'T1')!;
    expect(Number(slip.tds)).toBeCloseTo(
      computeSlip(150000, 75000, 1, 0, { deductions: 170000 }).tds,
      2,
    );
    expect(Number(slip.tds)).not.toBeCloseTo(computeSlip(150000, 75000).tds, 0);
  });
});
