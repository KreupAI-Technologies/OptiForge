import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { BooksService } from '../../src/modules/finance/books/books.service';
import { VoucherService } from '../../src/modules/finance/books/voucher.service';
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
} from '../../src/modules/finance/entities/journal-entry.entity';
import { Payment } from '../../src/modules/finance/entities/payment.entity';
import { LedgerPostingService } from '../../src/modules/finance/posting/ledger-posting.service';
import { PostingAccount } from '../../src/modules/finance/posting/posting-account.entity';
import { PostingAccountsService } from '../../src/modules/finance/posting/posting-accounts.service';
import { PostingKey } from '../../src/modules/finance/posting/posting-keys';
import { FinancialStatementsService } from '../../src/modules/finance/services/financial-statements.service';
import { JournalEntryService } from '../../src/modules/finance/services/journal-entry.service';
import { PaymentService } from '../../src/modules/finance/services/payment.service';
import { TallyService } from '../../src/modules/finance/tally/tally.service';
import { parseTally } from '../../src/modules/finance/tally/tally-xml';

/** A Tally company moved in, twice, and out again. Set TENANT_TEST_DATABASE_URL to run it. */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

const as =
  (companyId: string) =>
  <T>(fn: () => Promise<T>) =>
    TenantContext.run({ companyId, isSystemAdmin: false, username: 'boss' } as any, fn);
const inA = as('00000000-0000-4000-8000-0000000000a1');
const inB = as('00000000-0000-4000-8000-0000000000b2');

const ledger = (name: string, group: string, opening = '') =>
  `<LEDGER NAME="${name}"><PARENT>${group}</PARENT><OPENINGBALANCE>${opening}</OPENINGBALANCE></LEDGER>`;
const voucher = (id: string, type: string, date: string, lines: [string, number][], more = '') =>
  `<VOUCHER VCHTYPE="${type}"><GUID>${id}</GUID><DATE>${date}</DATE><VOUCHERNUMBER>${id}</VOUCHERNUMBER>${more}${lines
    .map(
      ([l, debit]) =>
        `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${l}</LEDGERNAME><AMOUNT>${-debit}</AMOUNT></ALLLEDGERENTRIES.LIST>`,
    )
    .join('')}</VOUCHER>`;
const file = (...parts: string[]) => Buffer.from(`<ENVELOPE>${parts.join('')}</ENVELOPE>`);

const masters = file(
  '<GROUP NAME="Our Banks"><PARENT>Bank Accounts</PARENT></GROUP>',
  ledger('Cash', 'Cash-in-hand', '-1000'),
  ledger('HDFC 1234', 'Our Banks', '-5000'),
  ledger('Asha Stores', 'Sundry Debtors', '-700'),
  ledger('Steel Mart', 'Sundry Creditors', '400'),
  ledger('Owner Capital', 'Capital Account', '6000'),
  ledger('GST Sales 18%', 'Sales Accounts'),
  ledger('Shop Rent', 'Indirect Expenses'),
);
const vouchers = file(
  voucher('v1', 'Sales', '20250410', [
    ['Asha Stores', 300],
    ['GST Sales 18%', -300],
  ]),
  voucher('v2', 'Receipt', '20250411', [
    ['HDFC 1234', 500],
    ['Asha Stores', -500],
  ]),
  voucher('v3', 'Payment', '20250412', [
    ['Shop Rent', 200],
    ['Cash', -200],
  ]),
  voucher(
    'v4',
    'Journal',
    '20250412',
    [
      ['Shop Rent', 1],
      ['Cash', -1],
    ],
    '<ISOPTIONAL>Yes</ISOPTIONAL>',
  ),
  voucher('v5', 'Journal', '20250412', [
    ['Shop Rent', 5],
    ['Cash', -4],
  ]),
  voucher('v6', 'Journal', '20250412', [
    ['Unknown', 5],
    ['Cash', -5],
  ]),
  voucher('v7', 'Journal', '20200412', [
    ['Shop Rent', 5],
    ['Cash', -5],
  ]),
);

describePg('Moving books between Tally and a real PostgreSQL', () => {
  jest.setTimeout(120_000);
  let ds: DataSource;
  let tally: TallyService;
  let books: BooksService;
  let statements: FinancialStatementsService;
  let sales: ChartOfAccounts;

  const closing = async () => {
    const tb = await statements.trialBalance({ startDate: '2025-04-01', endDate: '2025-12-31' });
    return {
      balanced: tb.isBalanced,
      of: Object.fromEntries(tb.data.map((r) => [r.accountName, r.closingBalance])),
    };
  };

  beforeAll(async () => {
    installTenantQueryFilter();
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [__dirname + '/../../src/**/*.entity.ts'],
      subscribers: [TenantSubscriber],
      synchronize: true,
      dropSchema: true,
      extra: { max: 12 },
    });
    await ds.initialize();
    await ds.query(`
      DO $$ DECLARE r record; BEGIN
        FOR r IN SELECT conrelid::regclass AS t, conname FROM pg_constraint
                  WHERE contype = 'f' AND connamespace = 'public'::regnamespace LOOP
          EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.t, r.conname);
        END LOOP;
      END $$;`);
    const accounts = new PostingAccountsService(ds.getRepository(PostingAccount));
    const journals = new JournalEntryService(
      ds.getRepository(JournalEntry),
      ds.getRepository(JournalEntryLine),
      ds.getRepository(GeneralLedger),
      ds,
    );
    const posting = new LedgerPostingService(accounts, journals);
    const payments = new PaymentService(ds.getRepository(Payment), ds, posting, accounts);
    statements = new FinancialStatementsService(ds);
    books = new BooksService(ds, statements);
    const entry = new VoucherService(ds, statements, accounts, journals, payments, books);
    tally = new TallyService(ds, statements, posting, accounts, entry);
    for (const run of [inA, inB]) {
      await run(async () => {
        const fy = await ds.getRepository(FinancialYear).save({
          yearCode: 'FY25',
          yearName: 'FY 2025',
          startDate: '2025-04-01' as any,
          endDate: '2026-03-31' as any,
        });
        await ds.getRepository(FinancialPeriod).save({
          financialYearId: fy.id,
          periodCode: 'P25',
          periodName: 'Year 2025',
          periodType: PeriodType.YEAR,
          periodNumber: 1,
          startDate: '2025-04-01' as any,
          endDate: '2026-03-31' as any,
          status: PeriodStatus.OPEN,
        });
        await ds.getRepository(ChartOfAccounts).save({
          accountCode: '1020',
          accountName: 'Bank Accounts',
          accountType: 'Asset',
          accountSubType: 'Current Asset',
          normalBalance: 'Debit',
          allowPosting: false,
        } as any);
        const id = await accounts.resolve(ds.manager, PostingKey.SALES_REVENUE);
        await accounts.resolve(ds.manager, PostingKey.CASH);
        const own = await ds.getRepository(ChartOfAccounts).findOneByOrFail({ id });
        if (run === inA) sales = own;
      });
    }
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('says what a file would do without writing anything', async () => {
    await inA(async () => {
      const plan = await tally.preview(masters, { accounts: { 'GST Sales 18%': sales.id } });
      expect(plan.ledgers.map((l) => [l.name, l.kind, l.action])).toEqual([
        ['Cash', 'account', 'matched'],
        ['HDFC 1234', 'account', 'new'],
        ['Asha Stores', 'Customer', 'new'],
        ['Steel Mart', 'Vendor', 'new'],
        ['Owner Capital', 'account', 'new'],
        ['GST Sales 18%', 'account', 'matched'],
        ['Shop Rent', 'account', 'new'],
      ]);
      expect(plan.openingDifference).toBe(300);
      const early = await tally.preview(vouchers, {});
      expect(early.vouchers).toMatchObject({ found: 7, ready: 0, problemCount: 6 });
      expect(await ds.getRepository(JournalEntry).count()).toBe(0);
    });
  });

  it('enters ledgers and opening balances once, the difference on its own line', async () => {
    await inA(async () => {
      const options = { openingDate: '2025-04-01', accounts: { 'GST Sales 18%': sales.id } };
      expect(await tally.import(masters, options)).toMatchObject({ created: 5, openings: 5 });
      expect(await tally.import(masters, options)).toMatchObject({ created: 0, openings: 0 });
      const { balanced, of } = await closing();
      expect(balanced).toBe(true);
      expect(of).toMatchObject({
        'HDFC 1234': 5000,
        'Owner Capital': -6000,
        'Opening Balance Equity': -300,
      });
      const [owed] = await books.partyBalances('Customer');
      expect(owed).toMatchObject({ partyName: 'Asha Stores', balance: 700 });
      const cash = await statements.cashAccountIds(await statements.accounts());
      const hdfc = await ds
        .getRepository(ChartOfAccounts)
        .findOneByOrFail({ accountName: 'HDFC 1234' });
      expect(cash.has(hdfc.id)).toBe(true);
    });
  });

  it('enters good vouchers once and explains the others', async () => {
    await inA(async () => {
      const plan = await tally.preview(vouchers, {});
      expect(plan.vouchers).toMatchObject({ ready: 3, already: 0, problemCount: 3 });
      expect(plan.vouchers.skipped).toEqual([
        { reason: 'Optional in Tally, so not in its books', count: 1 },
      ]);
      expect(plan.vouchers.problems.map((p) => p.reason)).toEqual([
        'Its debits and credits are not equal',
        expect.stringContaining('"Unknown"'),
        expect.stringContaining('No accounting period'),
      ]);
      expect(await tally.import(vouchers, {})).toMatchObject({
        posted: 3,
        failed: [],
        remaining: 0,
      });
      expect(await tally.import(vouchers, {})).toMatchObject({ posted: 0, remaining: 0 });
      const { balanced, of } = await closing();
      expect(balanced).toBe(true);
      expect(of).toMatchObject({ 'HDFC 1234': 5500, 'Shop Rent': 200 });
      const [owed] = await books.partyBalances('Customer');
      expect(owed.balance).toBe(500);
      const day = await books.dayBook({ startDate: '2025-04-10', endDate: '2025-04-12' });
      expect(day.vouchers.map((v) => v.voucherType)).toEqual(['Sales', 'Receipt', 'Payment']);
    });
  });

  it('gives Tally files whose totals agree, under the names Tally uses', async () => {
    await inA(async () => {
      const q = { startDate: '2025-04-11', endDate: '2025-12-31' };
      const out = parseTally(Buffer.from(await tally.exportMasters(q)));
      expect(Math.round(out.ledgers.reduce((s, l) => s + l.opening, 0) * 100)).toBe(0);
      const by = Object.fromEntries(out.ledgers.map((l) => [l.name, l]));
      expect(by['Cash']).toMatchObject({ group: 'Cash-in-hand', opening: 1000 });
      expect(by['Asha Stores']).toMatchObject({ group: 'Sundry Debtors', opening: 1000 });
      expect(by['Steel Mart']).toMatchObject({ group: 'Sundry Creditors', opening: -400 });
      expect(by['Profit & Loss A/c']).toMatchObject({ opening: -300 });
      const sent = parseTally(Buffer.from(await tally.exportVouchers(q))).vouchers;
      expect(sent.map((v) => v.type)).toEqual(['Receipt', 'Payment']);
      expect(sent.flatMap((v) => v.lines.map((l) => l.ledger)).every((n) => by[n])).toBe(true);
      // Sent back here, nothing is entered again.
      const back = await tally.preview(Buffer.from(await tally.exportVouchers(q)), {});
      expect(back.vouchers).toMatchObject({ ready: 0, problemCount: 0 });
    });
  });

  it('keeps one company out of another', async () => {
    await inB(async () => {
      const plan = await tally.preview(vouchers, {});
      expect(plan.vouchers).toMatchObject({ ready: 0, already: 0 });
      const own = await tally.preview(masters, {});
      expect(own.ledgers.every((l) => l.action !== 'linked')).toBe(true);
    });
  });
});
