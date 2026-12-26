import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { Vendor } from '../../src/modules/core/entities/vendor.entity';
import { Customer } from '../../src/modules/core/entities/customer.entity';
import { BooksService } from '../../src/modules/finance/books/books.service';
import { TallyCheckService } from '../../src/modules/finance/books/tally-check.service';
import { CreateVoucherDto } from '../../src/modules/finance/books/voucher.dto';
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
  Invoice,
  InvoiceLine,
  InvoiceStatus,
  InvoiceType,
} from '../../src/modules/finance/entities/invoice.entity';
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
import { InvoiceService } from '../../src/modules/finance/services/invoice.service';
import { JournalEntryService } from '../../src/modules/finance/services/journal-entry.service';
import { PaymentService } from '../../src/modules/finance/services/payment.service';

/**
 * Vouchers from entry to the books, and the tally check finding and mending
 * what is missing. Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const user = (username: string, id: string, companyId = A) => ({
  companyId,
  isSystemAdmin: false,
  username,
  userId: id,
});
const clerk = <T>(fn: () => Promise<T>) =>
  TenantContext.run(user('clerk', '00000000-0000-4000-8000-00000000c1e1') as any, fn);
const boss = <T>(fn: () => Promise<T>) =>
  TenantContext.run(user('boss', '00000000-0000-4000-8000-00000000b055') as any, fn);
const shift = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const today = shift(0);

describePg('Books and vouchers on a real PostgreSQL', () => {
  jest.setTimeout(120_000);
  let ds: DataSource;
  let vouchers: VoucherService;
  let books: BooksService;
  let tally: TallyCheckService;
  let invoices: InvoiceService;
  let journals: JournalEntryService;
  let payments: PaymentService;
  let account: Record<'cash' | 'bank' | 'rent' | 'capital', ChartOfAccounts>;
  let customer: Customer;

  const check = async (key: string) => (await tally.run()).checks.find((c) => c.key === key)!;
  const balance = async (id: string) =>
    (await vouchers.ledgers()).ledgers.find((l) => l.id === id)?.balance;
  const entry = (dto: Partial<CreateVoucherDto>): CreateVoucherDto => ({
    voucherType: 'Payment',
    nature: 'Regular',
    date: today,
    narration: 'Test',
    lines: [
      { accountId: account.rent.id, debit: 500, credit: 0 },
      { accountId: account.cash.id, debit: 0, credit: 500 },
    ],
    ...dto,
  });
  const sale = async (total: number, isPosted: boolean) => {
    const saved = await ds.getRepository(Invoice).save({
      invoiceNumber: `S-${total}`,
      invoiceType: InvoiceType.SALES_INVOICE,
      invoiceDate: today as any,
      dueDate: shift(30) as any,
      partyId: customer.id,
      partyName: customer.customerName,
      partyType: 'Customer',
      subtotal: total,
      totalAmount: total,
      balanceAmount: total,
      status: isPosted ? InvoiceStatus.SENT : InvoiceStatus.APPROVED,
      isPosted,
    });
    await ds.getRepository(InvoiceLine).save({
      invoiceId: saved.id,
      lineNumber: 1,
      productName: 'Item',
      unit: 'Nos',
      quantity: 1,
      unitPrice: total,
      amount: total,
      totalAmount: total,
    });
    return saved;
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
    journals = new JournalEntryService(
      ds.getRepository(JournalEntry),
      ds.getRepository(JournalEntryLine),
      ds.getRepository(GeneralLedger),
      ds,
    );
    const ledger = new LedgerPostingService(accounts, journals);
    invoices = new InvoiceService(
      ds.getRepository(Invoice),
      ds.getRepository(InvoiceLine),
      ds,
      ledger,
    );
    payments = new PaymentService(ds.getRepository(Payment), ds, ledger, accounts);
    const statements = new FinancialStatementsService(ds);
    books = new BooksService(ds, statements);
    tally = new TallyCheckService(ds, statements, books, ledger, journals, invoices, payments);
    vouchers = new VoucherService(ds, statements, accounts, journals, payments, books);

    await clerk(async () => {
      // Two years, so a post-dated voucher always finds its period.
      for (const year of [new Date().getUTCFullYear(), new Date().getUTCFullYear() + 1]) {
        const fy = await ds.getRepository(FinancialYear).save({
          yearCode: `FY${year}`,
          yearName: `FY ${year}`,
          startDate: `${year}-01-01` as any,
          endDate: `${year}-12-31` as any,
        });
        await ds.getRepository(FinancialPeriod).save({
          financialYearId: fy.id,
          periodCode: `P${year}`,
          periodName: `Year ${year}`,
          periodType: PeriodType.YEAR,
          periodNumber: 1,
          startDate: `${year}-01-01` as any,
          endDate: `${year}-12-31` as any,
          status: PeriodStatus.OPEN,
        });
      }
      await ds.getRepository(Vendor).save({ vendorCode: 'V-1', vendorName: 'Steel Co' } as any);
      customer = (await ds
        .getRepository(Customer)
        .save({ customerCode: 'C-1', customerName: 'Acme' } as any)) as Customer;
      // Posting adds the standard accounts it needs.
      const find = async (key: PostingKey) =>
        ds
          .getRepository(ChartOfAccounts)
          .findOneByOrFail({ id: await accounts.resolve(ds.manager, key) });
      const cash = await find(PostingKey.CASH);
      const make = (code: string, name: string, type: string, sub: string, side: string) =>
        ds.getRepository(ChartOfAccounts).save({
          accountCode: code,
          accountName: name,
          accountType: type,
          accountSubType: sub,
          normalBalance: side,
        } as any) as unknown as Promise<ChartOfAccounts>;
      account = {
        cash,
        bank: await find(PostingKey.BANK),
        rent: await make('9001', 'Rent', 'Expense', 'Operating Expense', 'Debit'),
        capital: await make('9002', 'Capital', 'Equity', 'Share Capital', 'Credit'),
      };
    });
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('counts opening balances in the ledger and checks that they agree', async () => {
    await clerk(async () => {
      const repo = ds.getRepository(ChartOfAccounts);
      await repo.update({ id: account.cash.id }, { openingBalance: 1000 });
      expect(await check('opening')).toMatchObject({ ok: false, difference: 1000 });
      await repo.update({ id: account.capital.id }, { openingBalance: 1000 });
      expect(await check('opening')).toMatchObject({ ok: true });
      expect(await balance(account.cash.id)).toBe(1000);
    });
  });

  it('puts a voucher in the books only when another user approves it', async () => {
    const saved = await clerk(() => vouchers.create(entry({})));
    expect(saved).toMatchObject({ kind: 'journal', voucherType: 'Payment', inBooks: false });
    await clerk(async () => {
      expect(await balance(account.cash.id)).toBe(1000);
      await expect(vouchers.approve(saved.id)).rejects.toThrow(/raised/);
    });
    expect(await boss(() => vouchers.approve(saved.id))).toMatchObject({ inBooks: true });
    await clerk(async () => {
      expect(await balance(account.cash.id)).toBe(500);
      const day = await books.dayBook({ startDate: today, endDate: today });
      expect(day.vouchers).toEqual([
        expect.objectContaining({ voucherType: 'Payment', particulars: 'Rent', amount: 500 }),
      ]);
    });
  });

  it('refuses ledgers that do not fit the voucher type', async () => {
    await clerk(() =>
      expect(vouchers.create(entry({ voucherType: 'Contra' }))).rejects.toThrow(/cash and bank/),
    );
  });

  it('keeps optional vouchers out until they are made regular', async () => {
    const saved = await clerk(() => vouchers.create(entry({ nature: 'Optional' })));
    await expect(boss(() => vouchers.approve(saved.id))).rejects.toThrow(/make it regular/);
    await clerk(() => vouchers.makeRegular(saved.id));
    expect(await boss(() => vouchers.approve(saved.id))).toMatchObject({ inBooks: true });
    await clerk(async () => expect(await balance(account.cash.id)).toBe(0));
  });

  it('settles the bill a receipt names and leaves the rest on account', async () => {
    const bill = await clerk(() => sale(800, false));
    await boss(() => invoices.postToGL(bill.id));
    const saved = await clerk(() =>
      vouchers.create(
        entry({
          voucherType: 'Receipt',
          lines: [
            {
              partyType: 'Customer',
              partyId: customer.id,
              debit: 0,
              credit: 900,
              bills: [
                { invoiceId: bill.id, invoiceNumber: 'S-800', invoiceAmount: 800, amount: 800 },
              ],
            },
            { accountId: account.cash.id, debit: 900, credit: 0 },
          ],
        }),
      ),
    );
    expect(saved.kind).toBe('payment');
    await boss(() => vouchers.approve(saved.id));
    await clerk(async () => {
      const after = await ds.getRepository(Invoice).findOneByOrFail({ id: bill.id });
      expect(after).toMatchObject({ status: InvoiceStatus.PAID });
      // Cash went to the cash ledger, not to the default bank.
      expect(await balance(account.cash.id)).toBe(900);
      const { parties, totals } = await books.outstandings('Customer');
      expect(parties).toEqual([
        expect.objectContaining({ partyName: 'Acme', pending: 0, onAccount: -100 }),
      ]);
      expect(totals.ledgerBalance).toBe(-100);
      expect(await check('receivables')).toMatchObject({ ok: true });
    });
  });

  it('holds a post-dated voucher until its date', async () => {
    const saved = await clerk(() =>
      vouchers.create(entry({ nature: 'Post-dated', date: shift(20) })),
    );
    expect(await boss(() => vouchers.approve(saved.id))).toMatchObject({
      status: 'Approved',
      inBooks: false,
    });
    await clerk(async () => {
      expect(await vouchers.postDue()).toBe(0);
      await ds
        .getRepository(JournalEntry)
        .update({ id: saved.id }, { postingDate: today as any, journalDate: today as any });
      expect(await vouchers.postDue()).toBe(1);
      expect(await vouchers.postDue()).toBe(0);
      expect(await balance(account.cash.id)).toBe(400);
    });
  });

  it('finds a posted invoice that never reached the ledger and enters it once', async () => {
    await clerk(async () => {
      await sale(250, true);
      expect(await check('missing')).toMatchObject({ ok: false, difference: 1, fixable: true });
      expect(await check('receivables')).toMatchObject({ ok: false, difference: -250 });
      const first = await tally.postMissing();
      expect(first).toMatchObject({ posted: 1, failed: [] });
      expect(first.check.checks.filter((c) => !c.ok).map((c) => c.key)).toEqual([]);
      expect(await tally.postMissing()).toMatchObject({ posted: 0, failed: [] });
    });
  });

  it('settles a foreign bill at its own rate', async () => {
    const bill = await clerk(async () => {
      const b = await sale(100, false);
      await ds.getRepository(Invoice).update({ id: b.id }, { currency: 'USD', exchangeRate: 80 });
      await invoices.postToGL(b.id);
      return b;
    });
    const pay = async (amount: number) => {
      const saved = await clerk(() =>
        vouchers.create(
          entry({
            voucherType: 'Receipt',
            lines: [
              {
                partyType: 'Customer',
                partyId: customer.id,
                debit: 0,
                credit: amount,
                bills: [
                  { invoiceId: bill.id, invoiceNumber: 'S-100', invoiceAmount: 8000, amount },
                ],
              },
              { accountId: account.cash.id, debit: amount, credit: 0 },
            ],
          }),
        ),
      );
      await boss(() => vouchers.approve(saved.id));
      return clerk(() => ds.getRepository(Invoice).findOneByOrFail({ id: bill.id }));
    };
    const part = await pay(2000);
    expect([Number(part.paidAmount), Number(part.balanceAmount)]).toEqual([25, 75]);
    expect(await pay(6000)).toMatchObject({ status: InvoiceStatus.PAID });
    expect(await clerk(() => check('receivables'))).toMatchObject({ ok: true });
  });

  it('keeps waiting vouchers out of the books on the older screens too', async () => {
    const memo = await clerk(() => vouchers.create(entry({ nature: 'Memorandum' })));
    await expect(clerk(() => journals.submit(memo.id))).rejects.toThrow(/make it regular/);
    const later = await clerk(() =>
      vouchers.create(entry({ nature: 'Post-dated', date: shift(20) })),
    );
    await boss(() => vouchers.approve(later.id));
    await expect(boss(() => journals.post(later.id, ''))).rejects.toThrow(/post-dated/);
    const cheque = await clerk(() =>
      vouchers.create(
        entry({
          voucherType: 'Receipt',
          nature: 'Post-dated',
          date: shift(20),
          lines: [
            { partyType: 'Customer', partyId: customer.id, debit: 0, credit: 50 },
            { accountId: account.cash.id, debit: 50, credit: 0 },
          ],
        }),
      ),
    );
    await boss(() => vouchers.approve(cheque.id));
    await expect(boss(() => payments.postToGL(cheque.id))).rejects.toThrow(/post-dated/);
  });

  it('enters a missing cash payment in the cash ledger', async () => {
    await clerk(async () => {
      const before = (await balance(account.cash.id))!;
      const paid = await ds.getRepository(Payment).save({
        paymentNumber: 'OLD-1',
        paymentType: 'Receipt',
        paymentDate: today,
        partyId: customer.id,
        partyName: customer.customerName,
        partyType: 'Customer',
        paymentMethod: 'Cash',
        amount: 70,
        status: 'Processed',
        isPosted: true,
      } as any);
      expect(await tally.postMissing()).toMatchObject({ posted: 1, failed: [] });
      expect(await balance(account.cash.id)).toBe(before + 70);
      const after = await ds.getRepository(Payment).findOneByOrFail({ id: (paid as any).id });
      expect(after.ledgerAccountId).toBe(account.cash.id);
    });
  });

  it('shows another company nothing', async () => {
    await TenantContext.run(user('other', B, B) as any, async () => {
      expect((await books.dayBook({ startDate: today, endDate: today })).vouchers).toEqual([]);
      expect((await books.outstandings('Customer')).parties).toEqual([]);
      expect((await vouchers.ledgers()).ledgers).toEqual([]);
    });
  });
});
