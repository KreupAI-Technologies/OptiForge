import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { nextSequentialNumber } from '../../src/common/numbering';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { TenantSubscriber } from '../../src/common/tenancy/tenant.subscriber';
import { Company } from '../../src/modules/core/entities/company.entity';
import { ChartOfAccounts } from '../../src/modules/finance/entities/chart-of-accounts.entity';
import {
  FinancialPeriod,
  FinancialYear,
  PeriodStatus,
  PeriodType,
} from '../../src/modules/finance/entities/financial-period.entity';
import { GeneralLedger } from '../../src/modules/finance/entities/general-ledger.entity';
import {
  JournalEntry,
  JournalEntryLine,
  JournalStatus,
  JournalType,
} from '../../src/modules/finance/entities/journal-entry.entity';
import { JournalEntryService } from '../../src/modules/finance/services/journal-entry.service';

/**
 * Journal and GL numbering, and posting, on a real PostgreSQL.
 * Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

const COMPANY = '00000000-0000-0000-0000-0000000000c1';

describePg('Journal numbering and posting on a real PostgreSQL', () => {
  let ds: DataSource;
  let service: JournalEntryService;
  const year = new Date().getFullYear();

  const draft = (n = 2) => ({
    journalType: JournalType.STANDARD,
    periodId: '00000000-0000-0000-0000-0000000000f1',
    journalDate: `${year}-01-15`,
    postingDate: `${year}-01-15`,
    description: 'Test entry',
    lines: Array.from({ length: n }, (_, i) => ({
      lineNumber: i + 1,
      accountId: '00000000-0000-0000-0000-0000000000a1',
      description: `Line ${i + 1}`,
      debitAmount: i === 0 ? 100 : 0,
      creditAmount: i === 0 ? 0 : 100 / (n - 1),
    })),
  });

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [
        Company,
        ChartOfAccounts,
        FinancialYear,
        FinancialPeriod,
        GeneralLedger,
        JournalEntry,
        JournalEntryLine,
      ],
      subscribers: [TenantSubscriber],
      synchronize: true,
      dropSchema: true,
      extra: { max: 12 },
    });
    await ds.initialize();
    // The fixtures here don't need real accounts, periods or companies.
    await ds.query(`
      DO $$ DECLARE r record; BEGIN
        FOR r IN SELECT conrelid::regclass AS t, conname FROM pg_constraint
                  WHERE contype = 'f' AND connamespace = 'public'::regnamespace LOOP
          EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.t, r.conname);
        END LOOP;
      END $$;`);
    const real = new JournalEntryService(
      ds.getRepository(JournalEntry),
      ds.getRepository(JournalEntryLine),
      ds.getRepository(GeneralLedger),
      ds,
    );
    // Every call runs as a user of COMPANY, as TenantInterceptor would arrange,
    // so per-company number series see the rows stamped above.
    service = new Proxy(real, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        return typeof value === 'function'
          ? (...args: unknown[]) =>
              TenantContext.run({ companyId: COMPANY, isSystemAdmin: false }, () =>
                value.apply(target, args),
              )
          : value;
      },
    });
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('numbers journals in sequence (it used to give every entry 000001)', async () => {
    const first = await service.create(draft() as any);
    const second = await service.create(draft() as any);
    expect(first.journalNumber).toBe(`JE-${year}-000001`);
    expect(second.journalNumber).toBe(`JE-${year}-000002`);
  });

  it('saves each line once on create and on update', async () => {
    const lines = ds.getRepository(JournalEntryLine);
    const entry = await service.create(draft(3) as any);
    expect(await lines.countBy({ journalEntryId: entry.id })).toBe(3);

    await service.update(entry.id, { lines: draft(4).lines } as any);
    expect(await lines.countBy({ journalEntryId: entry.id })).toBe(4);
  });

  it('gives concurrent transactions distinct numbers', async () => {
    const numbers = await Promise.all(
      Array.from({ length: 10 }, () =>
        ds.transaction(async (m) => {
          const n = await nextSequentialNumber(m, JournalEntry, 'journalNumber', {
            prefix: `JX-${year}-`,
            width: 6,
          });
          await m.insert(JournalEntry, {
            journalNumber: n,
            journalType: JournalType.STANDARD,
            periodId: draft().periodId,
            journalDate: new Date(),
            postingDate: new Date(),
            description: 'concurrent',
          } as any);
          return n;
        }),
      ),
    );
    expect(new Set(numbers).size).toBe(10);
    expect([...numbers].sort()).toEqual(
      Array.from({ length: 10 }, (_, i) => `JX-${year}-${String(i + 1).padStart(6, '0')}`),
    );
  });

  it('ignores numbers whose tail is not all digits', async () => {
    await ds.getRepository(JournalEntry).insert({
      journalNumber: `JE-${year}-OPENING`,
      journalType: JournalType.STANDARD,
      periodId: draft().periodId,
      journalDate: new Date(),
      postingDate: new Date(),
      description: 'opening balance',
      companyId: COMPANY,
    } as any);
    const next = await TenantContext.run({ companyId: COMPANY, isSystemAdmin: false }, () =>
      ds.transaction((m) =>
        nextSequentialNumber(m, JournalEntry, 'journalNumber', { prefix: `JE-${year}-`, width: 6 }),
      ),
    );
    expect(next).toBe(`JE-${year}-000004`);
  });

  it('posts once even when two posts race, with distinct GL numbers', async () => {
    const entry = await service.create(draft(3) as any);
    await ds.getRepository(JournalEntry).update(entry.id, { status: JournalStatus.APPROVED });

    const results = await Promise.allSettled([
      service.post(entry.id, 'u1'),
      service.post(entry.id, 'u2'),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const failed = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(failed.reason).toBeInstanceOf(BadRequestException);

    const gl = await ds.getRepository(GeneralLedger).find({ where: { journalEntryId: entry.id } });
    expect(gl).toHaveLength(3);
    expect(new Set(gl.map((g) => g.transactionNumber)).size).toBe(3);
    expect(gl.every((g) => /^TXN-\d{4}-\d{8}$/.test(g.transactionNumber))).toBe(true);
  });

  it('reverses a posted journal and posts the reversal in the same transaction', async () => {
    await TenantContext.run({ companyId: COMPANY, isSystemAdmin: false }, () =>
      ds.getRepository(FinancialPeriod).save({
        financialYearId: draft().periodId,
        periodCode: 'P01',
        periodName: `January ${year}`,
        periodType: PeriodType.MONTH,
        periodNumber: 1,
        startDate: `${year}-01-01` as any,
        endDate: `${year}-01-31` as any,
        status: PeriodStatus.OPEN,
      }),
    );
    const entry = await service.create(draft() as any);
    await ds.getRepository(JournalEntry).update(entry.id, { status: JournalStatus.APPROVED });
    await service.post(entry.id, 'u1');

    const reversed = await service.reverse(entry.id, {
      reversedBy: 'u2',
      reversalDate: `${year}-01-31`,
      reason: 'test',
    });
    expect(reversed.isReversed).toBe(true);

    const reversal = await ds
      .getRepository(JournalEntry)
      .findOneByOrFail({ id: (reversed as any).reversalJournalId });
    expect(reversal.status).toBe(JournalStatus.POSTED);
    expect(reversal.journalType).toBe(JournalType.REVERSING);

    await expect(
      service.reverse(entry.id, { reversedBy: 'u2', reversalDate: `${year}-01-31` }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
