import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import {
  BankAccount,
  BankAccountType,
} from '../../src/modules/finance/entities/bank-account.entity';
import {
  AccountSubType,
  AccountType,
  BalanceType,
  ChartOfAccounts,
} from '../../src/modules/finance/entities/chart-of-accounts.entity';
import { FinanceCreditLimit } from '../../src/modules/finance/entities/finance-extras.entity';
import {
  FinancialPeriod,
  FinancialYear,
  PeriodStatus,
  PeriodType,
} from '../../src/modules/finance/entities/financial-period.entity';
import {
  GeneralLedger,
  TransactionType,
} from '../../src/modules/finance/entities/general-ledger.entity';
import {
  Invoice,
  InvoiceLine,
  InvoiceStatus,
  InvoiceType,
} from '../../src/modules/finance/entities/invoice.entity';
import {
  JournalEntry,
  JournalEntryLine,
  JournalStatus,
} from '../../src/modules/finance/entities/journal-entry.entity';
import {
  Payment,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
} from '../../src/modules/finance/entities/payment.entity';
import { LedgerPostingService } from '../../src/modules/finance/posting/ledger-posting.service';
import { PostingAccount } from '../../src/modules/finance/posting/posting-account.entity';
import { PostingAccountsService } from '../../src/modules/finance/posting/posting-accounts.service';
import { BankAccountService } from '../../src/modules/finance/services/bank-account.service';
import { BankReconciliationService } from '../../src/modules/finance/services/bank-reconciliation.service';
import { CreditControlService } from '../../src/modules/finance/services/credit-control.service';
import { FinancialPeriodService } from '../../src/modules/finance/services/financial-period.service';
import { PeriodCloseStep } from '../../src/modules/finance/entities/period-close-step.entity';
import { InvoiceService } from '../../src/modules/finance/services/invoice.service';
import { ProfitCenterService } from '../../src/modules/finance/services/profit-center.service';
import { CostCenter } from '../../src/modules/finance/entities/cost-accounting.entity';
import { AssetDisposalService } from '../../src/modules/finance/services/asset-disposal.service';
import { DisposalMethod } from '../../src/modules/finance/entities/asset-disposal.entity';
import {
  AssetDepreciation,
  AssetStatus,
  FixedAsset,
} from '../../src/modules/finance/entities/fixed-asset.entity';
import { FixedAssetService } from '../../src/modules/finance/services/fixed-asset.service';
import { JournalEntryService } from '../../src/modules/finance/services/journal-entry.service';
import { BudgetCrudService } from '../../src/modules/finance/services/budget-crud.service';
import {
  Budget,
  BudgetLine,
  BudgetStatus,
  BudgetType,
} from '../../src/modules/finance/entities/budget.entity';
import { JournalType } from '../../src/modules/finance/entities/journal-entry.entity';
import { ExpenseClaimService } from '../../src/modules/accounts/services/expense-claim.service';
import { ExpenseClaim } from '../../src/modules/accounts/entities/expense-claim.entity';

/**
 * GAP-23 finance: bank accounts and statement reconciliation against the
 * ledger, accounting period close / lock / reopen with posting refused in
 * closed periods, and customer credit limits checked against open
 * receivables, on the migrated schema.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'fin_banking_credit_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const Y = 2031;
const asUser = <T>(username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: username, username, isSystemAdmin: false }, fn);
const as = <T>(fn: () => Promise<T>) => asUser('alice', fn);

describePg('Finance banking, periods and credit control', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let ledger: LedgerPostingService;
  let journals: JournalEntryService;
  let banks: BankAccountService;
  let recs: BankReconciliationService;
  let periods: FinancialPeriodService;
  let credit: CreditControlService;
  let invoices: InvoiceService;
  let june: FinancialPeriod;
  let july: FinancialPeriod;
  let bankGl: ChartOfAccounts;
  let chargesGl: ChartOfAccounts;
  let incomeGl: ChartOfAccounts;

  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  const account = (
    accountCode: string,
    accountName: string,
    accountType: AccountType,
    accountSubType: AccountSubType,
  ) =>
    as(() =>
      ds.getRepository(ChartOfAccounts).save({
        accountCode,
        accountName,
        accountType,
        accountSubType,
        normalBalance: [AccountType.ASSET, AccountType.EXPENSE].includes(accountType)
          ? BalanceType.DEBIT
          : BalanceType.CREDIT,
        isActive: true,
        allowPosting: true,
      } as Partial<ChartOfAccounts>),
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

    journals = new JournalEntryService(
      ds.getRepository(JournalEntry),
      ds.getRepository(JournalEntryLine),
      ds.getRepository(GeneralLedger),
      ds,
    );
    ledger = new LedgerPostingService(
      new PostingAccountsService(ds.getRepository(PostingAccount)),
      journals,
    );
    banks = new BankAccountService(ds.getRepository(BankAccount), ds);
    recs = new BankReconciliationService(
      ds.getRepository(
        (await import('../../src/modules/finance/entities/bank-reconciliation.entity'))
          .BankReconciliation,
      ),
      ds.getRepository(
        (await import('../../src/modules/finance/entities/bank-reconciliation.entity'))
          .BankStatement,
      ),
      ds,
      ledger,
    );
    periods = new FinancialPeriodService(ds);
    credit = new CreditControlService(ds);
    invoices = new InvoiceService(
      ds.getRepository(Invoice),
      ds.getRepository(InvoiceLine),
      ds,
      ledger,
      undefined,
      credit,
    );

    await as(async () => {
      const fy = await ds.getRepository(FinancialYear).save({
        yearCode: `FY${Y}`,
        yearName: `FY ${Y}`,
        startDate: `${Y}-01-01` as any,
        endDate: `${Y}-12-31` as any,
      });
      const generated = await periods.generateMonthlyPeriods(fy.id);
      expect(generated).toHaveLength(12);
      // Earlier months are closed so June can close in order.
      await ds
        .getRepository(FinancialPeriod)
        .update({ financialYearId: fy.id, periodNumber: 1 }, { status: PeriodStatus.CLOSED });
      for (let n = 2; n <= 5; n++) {
        await ds
          .getRepository(FinancialPeriod)
          .update({ financialYearId: fy.id, periodNumber: n }, { status: PeriodStatus.CLOSED });
      }
      june = await ds
        .getRepository(FinancialPeriod)
        .findOneByOrFail({ financialYearId: fy.id, periodNumber: 6 });
      july = await ds
        .getRepository(FinancialPeriod)
        .findOneByOrFail({ financialYearId: fy.id, periodNumber: 7 });
      expect(june).toMatchObject({ periodName: `June ${Y}`, periodType: PeriodType.MONTH });
    });
    bankGl = await account(
      '1201',
      'HDFC current account',
      AccountType.ASSET,
      AccountSubType.CURRENT_ASSET,
    );
    chargesGl = await account(
      '6801',
      'Bank charges',
      AccountType.EXPENSE,
      AccountSubType.FINANCIAL_EXPENSE,
    );
    incomeGl = await account(
      '4801',
      'Interest income',
      AccountType.INCOME,
      AccountSubType.NON_OPERATING_INCOME,
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('bank accounts link to an asset ledger account and show its balance', async () => {
    await expect(
      as(() =>
        banks.create({
          accountCode: 'BANK-X',
          accountName: 'Wrong',
          bankName: 'HDFC',
          branchName: 'Fort',
          accountNumber: '1',
          accountType: BankAccountType.CURRENT,
          glAccountId: chargesGl.id,
        }),
      ),
    ).rejects.toThrow(/not an asset account/);
    const bank = await as(() =>
      banks.create({
        accountCode: 'BANK-HDFC',
        accountName: 'HDFC Current',
        bankName: 'HDFC',
        branchName: 'Fort',
        accountNumber: '50100012345678',
        accountType: BankAccountType.CURRENT,
        glAccountId: bankGl.id,
      }),
    );
    expect(bank).toMatchObject({
      isDefault: true,
      bookBalance: 0,
      glAccountCode: '1201',
      status: 'Active',
    });
    await expect(
      as(() =>
        banks.create({
          accountCode: 'BANK-2',
          accountName: 'Second',
          bankName: 'HDFC',
          branchName: 'Fort',
          accountNumber: '2',
          accountType: BankAccountType.CURRENT,
          glAccountId: bankGl.id,
        }),
      ),
    ).rejects.toThrow(/already linked/);
  });

  it('reconciles a statement: auto-match, adjusting entry, proof, second-person approval', async () => {
    const bank = (await as(() => banks.findAll()))[0];
    // A customer receipt of 1000 posted to the bank on 10 June.
    const payment = await as(() =>
      ds.getRepository(Payment).save({
        paymentNumber: 'RCPT-0001',
        paymentType: PaymentType.RECEIPT,
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        paymentDate: `${Y}-06-10` as any,
        partyId: 'cust-1',
        partyName: 'Harbour Grill',
        partyType: 'Customer',
        amount: 1000,
        bankAccountId: bank.id,
        status: PaymentStatus.APPROVED,
        isPosted: true,
      } as Partial<Payment>),
    );
    await as(() =>
      ds.transaction((m) =>
        ledger.post(m, {
          sourceType: 'Payment',
          sourceId: payment.id,
          reference: 'RCPT-0001',
          date: new Date(`${Y}-06-10`),
          description: 'Receipt UTR778899',
          transactionType: TransactionType.RECEIPT,
          lines: [
            { accountId: bankGl.id, debit: 1000 },
            { accountId: incomeGl.id, credit: 1000 },
          ],
          postedBy: 'alice',
        }),
      ),
    );
    // A cheque paid out on 28 June that the bank has not cleared yet.
    await as(() =>
      ds.transaction((m) =>
        ledger.post(m, {
          sourceType: 'Manual',
          sourceId: '11111111-1111-4111-8111-111111111111',
          reference: 'CHQ-000123',
          date: new Date(`${Y}-06-28`),
          description: 'Cheque 000123 to supplier',
          transactionType: TransactionType.PAYMENT,
          lines: [
            { accountId: chargesGl.id, debit: 300 },
            { accountId: bankGl.id, credit: 300 },
          ],
        }),
      ),
    );
    expect((await as(() => banks.findOne(bank.id))).bookBalance).toBe(700);

    const imported = await as(() =>
      recs.importStatement(bank.id, {
        lines: [
          {
            transactionDate: `${Y}-06-11`,
            description: 'NEFT HARBOUR GRILL',
            referenceNumber: 'RCPT-0001',
            creditAmount: 1000,
            balance: 1000,
          },
          {
            transactionDate: `${Y}-06-30`,
            description: 'SMS charges',
            debitAmount: 50,
            balance: 950,
          },
        ],
      }),
    );
    expect(imported).toEqual({ imported: 2, skipped: 0 });
    // Importing the same file again adds nothing.
    expect(
      await as(() =>
        recs.importStatement(bank.id, {
          lines: [
            {
              transactionDate: `${Y}-06-30`,
              description: 'SMS charges',
              debitAmount: 50,
              balance: 950,
            },
          ],
        }),
      ),
    ).toEqual({ imported: 0, skipped: 1 });

    const started = await as(() =>
      recs.start({
        bankAccountId: bank.id,
        statementStartDate: `${Y}-06-01`,
        statementEndDate: `${Y}-06-30`,
        openingBalancePerBank: 0,
        closingBalancePerBank: 950,
      }),
    );
    expect(started.reconciliation.reconciliationNumber).toMatch(new RegExp(`^BRS-${Y}-00001$`));
    const id = started.reconciliation.id;
    await expect(
      as(() =>
        recs.start({
          bankAccountId: bank.id,
          statementStartDate: `${Y}-07-01`,
          statementEndDate: `${Y}-07-31`,
          openingBalancePerBank: 950,
          closingBalancePerBank: 950,
        }),
      ),
    ).rejects.toThrow(/still in progress/);

    expect(await as(() => recs.autoMatch(id))).toEqual({ matched: 1 });
    await expect(as(() => recs.complete(id))).rejects.toThrow(
      /1 statement line\(s\) are not matched/,
    );

    let ws = await as(() => recs.workspace(id));
    const charge = ws.statementLines.find((s) => !s.isMatched)!;
    ws = await as(() =>
      recs.postAdjustment(id, {
        statementLineId: charge.id,
        accountId: chargesGl.id,
        description: 'Bank SMS charges',
      }),
    );
    expect(ws.summary).toMatchObject({
      bookBalance: 650,
      bankBalance: 950,
      outstandingPayments: 300,
      depositsInTransit: 0,
      adjustedBankBalance: 650,
      adjustedBookBalance: 650,
      difference: 0,
      unmatchedStatementLines: 0,
      statementAddsUp: true,
    });

    const done = await as(() => recs.complete(id));
    expect(done.reconciliation).toMatchObject({
      status: 'Completed',
      reconciledBy: 'alice',
      isBalanced: true,
    });
    expect(
      await as(() => ds.getRepository(Payment).findOneByOrFail({ id: payment.id })),
    ).toMatchObject({
      isReconciled: true,
      status: PaymentStatus.RECONCILED,
    });

    await expect(as(() => recs.approve(id))).rejects.toThrow(/another user must approve/i);
    const approved = await asUser('bob', () => recs.approve(id));
    expect(approved.reconciliation).toMatchObject({ status: 'Approved', approvedBy: 'bob' });
    const after = await as(() => banks.findOne(bank.id));
    expect(String(after.lastReconciledDate).slice(0, 10)).toBe(`${Y}-06-30`);
    // The unpresented cheque carries into the next reconciliation.
    const next = await as(() =>
      recs.start({
        bankAccountId: bank.id,
        statementStartDate: `${Y}-07-01`,
        statementEndDate: `${Y}-07-31`,
        openingBalancePerBank: 950,
        closingBalancePerBank: 950,
      }),
    );
    expect(next.ledgerLines.map((l) => l.referenceNumber)).toEqual(['CHQ-000123']);
    await as(() => recs.cancel(next.reconciliation.id));
    await expect(as(() => banks.remove(bank.id))).rejects.toThrow(/Closed instead/);
  });

  it('closes periods in order, refuses postings in a closed period, reopens with a reason, locks', async () => {
    await expect(as(() => periods.close(july.id))).rejects.toThrow(/Close June/);

    // A draft journal dated in June blocks the close.
    const draft = await as(() =>
      ds.getRepository(JournalEntry).save({
        journalNumber: 'JE-DRAFT-1',
        periodId: june.id,
        journalDate: `${Y}-06-20` as any,
        postingDate: `${Y}-06-20` as any,
        description: 'Accrual',
        status: JournalStatus.DRAFT,
        totalDebit: 10,
        totalCredit: 10,
      } as Partial<JournalEntry>),
    );
    await expect(as(() => periods.close(june.id))).rejects.toThrow(/JE-DRAFT-1 \(Draft\)/);
    await as(() =>
      ds.getRepository(JournalEntry).update({ id: draft.id }, { status: JournalStatus.APPROVED }),
    );
    await expect(as(() => periods.close(june.id))).rejects.toThrow(/not posted/);
    await as(() =>
      ds.getRepository(JournalEntry).update({ id: draft.id }, { status: JournalStatus.REJECTED }),
    );

    // The period-close checklist must be worked through and completed.
    await expect(as(() => periods.close(june.id))).rejects.toThrow(
      /Work through the period-close checklist/,
    );
    const steps = ds.getRepository(PeriodCloseStep);
    await as(() =>
      steps.save([
        steps.create({
          financialPeriodId: june.id,
          stepKey: 'bank_reconciliation',
          stepName: 'Bank Reconciliation',
          sortOrder: 1,
          status: 'in-progress',
        }),
        steps.create({
          financialPeriodId: june.id,
          stepKey: 'management_review',
          stepName: 'Management Review',
          sortOrder: 2,
          status: 'completed',
        }),
      ]),
    );
    await expect(as(() => periods.close(june.id))).rejects.toThrow(
      /Complete the period-close steps first: Bank Reconciliation$/,
    );
    await as(() => steps.update({ financialPeriodId: june.id }, { status: 'completed' }));

    const closed = await as(() => periods.close(june.id, 'June books final'));
    expect(closed).toMatchObject({ status: PeriodStatus.CLOSED, closedBy: 'alice' });

    // Neither document posting nor manual journals get into June now.
    await expect(
      as(() =>
        ds.transaction((m) =>
          ledger.post(m, {
            sourceType: 'Manual',
            sourceId: '22222222-2222-4222-8222-222222222222',
            reference: 'X',
            date: new Date(`${Y}-06-15`),
            description: 'late',
            transactionType: TransactionType.JOURNAL_ENTRY,
            lines: [
              { accountId: chargesGl.id, debit: 5 },
              { accountId: bankGl.id, credit: 5 },
            ],
          }),
        ),
      ),
    ).rejects.toThrow(/closed/);
    const manual = await as(() =>
      ds.getRepository(JournalEntry).save({
        journalNumber: 'JE-MAN-1',
        periodId: june.id,
        journalDate: `${Y}-06-15` as any,
        postingDate: `${Y}-06-15` as any,
        description: 'Manual',
        status: JournalStatus.APPROVED,
        totalDebit: 5,
        totalCredit: 5,
      } as Partial<JournalEntry>),
    );
    await expect(
      as(() => ds.transaction((m) => journals.postWithin(m, manual, 'alice'))),
    ).rejects.toThrow(/June 2031 is closed/);

    await expect(as(() => periods.reopen(june.id, ' '))).rejects.toThrow(/reason/);
    const reopened = await as(() => periods.reopen(june.id, 'Missed supplier invoice'));
    expect(reopened.status).toBe(PeriodStatus.OPEN);
    expect(reopened.description).toMatch(/Missed supplier invoice/);
    await as(() =>
      ds.getRepository(JournalEntry).update({ id: manual.id }, { status: JournalStatus.REJECTED }),
    );

    await expect(as(() => periods.lock(june.id))).rejects.toThrow(/Only a closed period/);
    await as(() => periods.close(june.id));
    const firstFive = await as(() =>
      ds
        .getRepository(FinancialPeriod)
        .find({ where: { financialYearId: june.financialYearId }, order: { periodNumber: 'ASC' } }),
    );
    for (const p of firstFive.slice(0, 5)) await as(() => periods.lock(p.id));
    expect((await as(() => periods.lock(june.id))).status).toBe(PeriodStatus.LOCKED);
    await expect(as(() => periods.reopen(june.id, 'again'))).rejects.toThrow(/locked/);
    await expect(as(() => periods.closeYear(june.financialYearId))).rejects.toThrow(/still open/);
  });

  it('checks credit limits against open receivables; limit changes need another approver', async () => {
    const limit = await as(() =>
      ds
        .getRepository(FinanceCreditLimit)
        .save({ customerId: 'cust-9', customerName: 'Spice Route', creditLimit: 1000 } as any),
    );
    const sale = (n: string, total: number, status: InvoiceStatus) =>
      as(() =>
        ds.getRepository(Invoice).save({
          invoiceNumber: n,
          invoiceType: InvoiceType.SALES_INVOICE,
          invoiceDate: `${Y}-07-05` as any,
          dueDate: `${Y - 6}-07-05` as any,
          partyId: 'cust-9',
          partyName: 'Spice Route',
          partyType: 'Customer',
          status,
          subtotal: total,
          totalAmount: total,
          balanceAmount: total,
          currency: 'INR',
          exchangeRate: 1,
        } as Partial<Invoice>),
      );
    await sale('INV-OPEN-1', 800, InvoiceStatus.SENT);
    const next = await sale('INV-NEXT-1', 300, InvoiceStatus.SUBMITTED);

    const [pos] = await as(() => credit.positions());
    expect(pos).toMatchObject({
      outstanding: 800,
      overdue: 800,
      available: 200,
      utilizationPercent: 80,
      position: 'good',
    });
    await expect(as(() => invoices.approve(next.id))).rejects.toThrow(
      /over the credit limit of 1000.00/,
    );

    const req = await as(() =>
      credit.requestChange(limit.id, { requestedLimit: 2000, justification: 'Seasonal orders' }),
    );
    expect(req.requestNumber).toMatch(/^CLR-\d{4}-00001$/);
    await expect(
      as(() => credit.requestChange(limit.id, { requestedLimit: 3000, justification: 'x' })),
    ).rejects.toThrow(/still pending/);
    await expect(as(() => credit.decide(req.id, { approve: true }))).rejects.toThrow(
      /another user must approve/i,
    );
    const decided = await asUser('bob', () => credit.decide(req.id, { approve: true }));
    expect(decided).toMatchObject({ status: 'Approved', decidedBy: 'bob' });
    expect(Number(decided.approvedLimit)).toBe(2000);

    expect((await as(() => invoices.approve(next.id))).status).toBe(InvoiceStatus.APPROVED);

    await as(() => credit.hold(limit.id, 'Cheque bounced'));
    const third = await sale('INV-NEXT-2', 10, InvoiceStatus.SUBMITTED);
    await expect(as(() => invoices.approve(third.id))).rejects.toThrow(/on credit hold/);
    const released = await as(() => credit.release(limit.id, 'Paid by RTGS'));
    expect(released).toMatchObject({ onHold: false, position: 'good', outstanding: 1100 });
  });

  it('reports profit-center results from the posted ledger, children rolled up', async () => {
    const cogs = await account(
      '5101',
      'Cost of goods sold',
      AccountType.EXPENSE,
      AccountSubType.COST_OF_GOODS_SOLD,
    );
    const sales = await account(
      '4101',
      'Sales',
      AccountType.INCOME,
      AccountSubType.OPERATING_INCOME,
    );
    const pc = await as(() =>
      ds
        .getRepository(CostCenter)
        .save({ costCenterCode: 'PC-OVENS', costCenterName: 'Ovens', isProfitCenter: true } as any),
    );
    await as(() =>
      ds.getRepository(CostCenter).save({
        costCenterCode: 'CC-OVEN-SVC',
        costCenterName: 'Oven service',
        parentCostCenterId: pc.id,
      } as any),
    );
    const journal = async (n: string, lines: Array<[string, number, number, string | null]>) =>
      as(async () => {
        const je = await ds.getRepository(JournalEntry).save({
          journalNumber: n,
          periodId: july.id,
          journalDate: `${Y}-07-10` as any,
          postingDate: `${Y}-07-10` as any,
          description: n,
          status: JournalStatus.APPROVED,
          totalDebit: lines.reduce((s, l) => s + l[1], 0),
          totalCredit: lines.reduce((s, l) => s + l[2], 0),
        } as Partial<JournalEntry>);
        await ds.getRepository(JournalEntryLine).save(
          lines.map(
            ([accountId, debitAmount, creditAmount, costCenter], i) =>
              ({
                journalEntryId: je.id,
                lineNumber: i + 1,
                accountId,
                debitAmount,
                creditAmount,
                costCenter,
                description: n,
              }) as any,
          ),
        );
        await ds.transaction((m) => journals.postWithin(m, je, 'alice'));
      });
    await journal('JE-PC-1', [
      [bankGl.id, 10000, 0, null],
      [sales.id, 0, 10000, 'PC-OVENS'],
    ]);
    await journal('JE-PC-2', [
      [cogs.id, 6000, 0, 'PC-OVENS'],
      [bankGl.id, 0, 6000, null],
    ]);
    await journal('JE-PC-3', [
      [chargesGl.id, 1000, 0, 'CC-OVEN-SVC'],
      [bankGl.id, 0, 1000, null],
    ]);
    const [row] = await as(() =>
      new ProfitCenterService(ds).performance(`${Y}-07-01`, `${Y}-07-31`),
    );
    expect(row).toMatchObject({
      code: 'PC-OVENS',
      costCenters: ['CC-OVEN-SVC'],
      revenue: 10000,
      directCosts: 6000,
      grossProfit: 4000,
      grossMargin: 40,
      operatingCosts: 1000,
      netProfit: 3000,
      netMargin: 30,
    });
  });

  it('disposes of a fixed asset: request, second-person approval, gain or loss at book value', async () => {
    const asset = await as(() =>
      ds.getRepository(FixedAsset).save({
        assetCode: 'FA-001',
        assetName: 'Combi oven line',
        assetCategory: 'Machinery',
        acquisitionDate: `${Y}-01-01` as any,
        acquisitionCost: 100000,
        accumulatedDepreciation: 30000,
        netBookValue: 70000,
        usefulLifeYears: 5,
        depreciationStartDate: `${Y}-01-01` as any,
        status: AssetStatus.ACTIVE,
      } as any),
    );
    const svc = new AssetDisposalService(ds, ledger);
    const d = await as(() =>
      svc.request({
        assetId: asset.id,
        disposalMethod: DisposalMethod.SALE,
        disposalDate: `${Y}-08-01`,
        saleProceeds: 65000,
        disposalCost: 1000,
        buyer: 'Kitchen Resale',
        reason: 'Replaced',
      }),
    );
    expect(d.disposalNumber).toBe(`AD-${Y}-00001`);
    await expect(as(() => svc.complete(d.id))).rejects.toThrow(/Only an approved/);
    await expect(as(() => svc.approve(d.id))).rejects.toThrow(/another user must approve/i);
    await asUser('bob', () => svc.approve(d.id));
    const done = await as(() => svc.complete(d.id));
    expect(done).toMatchObject({ status: 'completed' });
    expect(Number(done.bookValue)).toBe(70000);
    expect(Number(done.gainLoss)).toBe(-6000);
    // Off the books: Dr acc. dep 30000 + bank 64000 + loss 6000 = Cr cost 100000.
    const je = await as(() =>
      ds
        .getRepository(JournalEntry)
        .findOneOrFail({ where: { id: done.journalEntryId! }, relations: ['lines'] }),
    );
    expect(je).toMatchObject({
      sourceType: 'AssetDisposal',
      sourceId: d.id,
      status: JournalStatus.POSTED,
    });
    const codes = await as(() => ds.getRepository(ChartOfAccounts).find());
    const codeOf = (accountId: string) => codes.find((c) => c.id === accountId)?.accountCode;
    const sides = je.lines
      .map((l: any) => [codeOf(l.accountId), Number(l.debitAmount) - Number(l.creditAmount)])
      .sort((a: any, b: any) => String(a[0]).localeCompare(String(b[0])));
    expect(sides).toEqual([
      ['1021', 64000],
      ['1530', -100000],
      ['1531', 30000],
      ['7530', 6000],
    ]);
    expect(
      await as(() => ds.getRepository(FixedAsset).findOneByOrFail({ id: asset.id })),
    ).toMatchObject({ status: AssetStatus.SOLD });
    await expect(
      as(() =>
        svc.request({
          assetId: asset.id,
          disposalMethod: DisposalMethod.SCRAP,
          disposalDate: `${Y}-08-02`,
          reason: 'x',
        }),
      ),
    ).rejects.toThrow(/sold/);
  });

  it('creates budgets in the right financial year and rolls a year forward as drafts', async () => {
    const budgets = new BudgetCrudService(ds.getRepository(Budget), ds);
    await expect(
      as(() =>
        budgets.create({
          budgetName: 'Too early',
          startDate: '2020-04-01',
          totalBudget: 10,
        } as any),
      ),
    ).rejects.toThrow(/No financial year covers 2020-04-01/);
    const ops = await as(() =>
      budgets.create({
        budgetName: `Operations ${Y}`,
        budgetType: 'Operating' as any,
        startDate: `${Y}-01-01`,
        endDate: `${Y}-12-31`,
        department: 'Operations',
        totalBudget: 1000,
        status: BudgetStatus.APPROVED,
      } as any),
    );
    expect(ops).toMatchObject({
      budgetCode: `BUD-${Y}-0001`,
      budgetType: BudgetType.OPERATING,
      status: BudgetStatus.DRAFT,
      totalBudget: 1000,
    });
    await as(() =>
      ds.getRepository(BudgetLine).save({
        budgetId: ops.id,
        accountId: chargesGl.id,
        accountName: 'Bank charges',
        accountCode: '6801',
        annualBudgetedAmount: 1000,
      } as any),
    );
    await expect(
      as(() => budgets.copyYear({ fromYear: Y, toYear: Y + 1, upliftPercent: 10 })),
    ).rejects.toThrow(/No financial year covers/);
    await as(() =>
      ds.getRepository(FinancialYear).save({
        yearCode: `FY${Y + 1}`,
        yearName: `FY ${Y + 1}`,
        startDate: `${Y + 1}-01-01` as any,
        endDate: `${Y + 1}-12-31` as any,
      }),
    );
    const { created } = await as(() =>
      budgets.copyYear({ fromYear: Y, toYear: Y + 1, upliftPercent: 10 }),
    );
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      budgetCode: `BUD-${Y + 1}-0001`,
      budgetName: `Operations ${Y + 1}`,
      status: BudgetStatus.DRAFT,
      totalBudget: 1100,
      spent: 0,
    });
    const lines = await as(() => ds.getRepository(BudgetLine).findBy({ budgetId: created[0].id }));
    expect(lines.map((l) => Number(l.annualBudgetedAmount))).toEqual([1100]);
    await expect(as(() => budgets.copyYear({ fromYear: Y, toYear: Y + 1 }))).rejects.toThrow(
      /already exists/,
    );
  });

  it('records who raised a journal and refuses self-approval', async () => {
    const open = await as(() =>
      ds
        .getRepository(FinancialPeriod)
        .find({ where: { status: PeriodStatus.OPEN }, order: { startDate: 'ASC' } }),
    );
    const period = open[open.length - 1];
    const day = String(period.startDate).slice(0, 10);
    const je = await as(() =>
      journals.create({
        journalType: JournalType.STANDARD,
        periodId: period.id,
        journalDate: day,
        postingDate: day,
        description: 'Accrue bank charges',
        lines: [
          {
            lineNumber: 1,
            accountId: chargesGl.id,
            description: 'Charges',
            debitAmount: 50,
            creditAmount: 0,
          },
          {
            lineNumber: 2,
            accountId: bankGl.id,
            description: 'Charges',
            debitAmount: 0,
            creditAmount: 50,
          },
        ],
      } as any),
    );
    expect(je.createdBy).toBe('alice');
    const submitted = await as(() => journals.submit(je.id));
    expect(submitted.submittedBy).toBe('alice');
    await expect(as(() => journals.approve(je.id, 'someone-else'))).rejects.toThrow(
      /another user must approve/i,
    );
    await expect(asUser('bob', () => journals.reject(je.id, 'bob', ' '))).rejects.toThrow(/reason/);
    const approved = await asUser('bob', () => journals.approve(je.id, 'spoofed'));
    expect(approved).toMatchObject({ status: JournalStatus.APPROVED, approvedBy: 'bob' });
  });

  it('will not close a period while its close checklist has open tasks', async () => {
    const [first] = await as(() =>
      ds
        .getRepository(FinancialPeriod)
        .find({ where: { status: PeriodStatus.OPEN }, order: { startDate: 'ASC' }, take: 1 }),
    );
    await as(() =>
      ds.getRepository(FinancialPeriod).update(first.id, {
        closingChecklist: [{ taskName: 'Bank reconciled', completed: false }] as any,
      }),
    );
    await expect(as(() => periods.close(first.id))).rejects.toThrow(
      /Finish the close checklist first: Bank reconciled/,
    );
    const ticked = await as(() => periods.setChecklistTask(first.id, 0, true));
    expect(ticked.closingChecklist[0]).toMatchObject({ completed: true, completedBy: 'alice' });
    await expect(as(() => periods.setChecklistTask(first.id, 5, true))).rejects.toThrow(
      /No such checklist task/,
    );
  });

  it('expense claims move through guarded states; the claimant cannot approve', async () => {
    const claims = new ExpenseClaimService(ds.getRepository(ExpenseClaim));
    const asClaimant = <T>(fn: () => Promise<T>) =>
      TenantContext.run(
        {
          companyId: A,
          userId: 'carol',
          username: 'carol',
          employeeId: 'E-7',
          isSystemAdmin: false,
        },
        fn,
      );
    const c = await asClaimant(() =>
      claims.create({
        employeeId: 'E-7',
        employeeName: 'Carol',
        claimDate: `${Y}-06-10` as any,
        totalAmount: 1200,
        category: 'Travel',
        description: 'Site visit',
        status: 'approved',
        approvedBy: 'carol',
      } as any),
    );
    expect(c).toMatchObject({ status: 'draft' });
    expect(c.approvedBy ?? null).toBeNull();
    await expect(asUser('bob', () => claims.approve(c.id))).rejects.toThrow(/it is draft/);
    await asClaimant(() => claims.submit(c.id));
    await expect(
      asClaimant(() => claims.update(c.id, { totalAmount: 9999 } as any)),
    ).rejects.toThrow(/Cannot edit/);
    await expect(asClaimant(() => claims.approve(c.id))).rejects.toThrow(
      /another user must approve/i,
    );
    const ok = await asUser('bob', () => claims.approve(c.id));
    expect(ok).toMatchObject({ status: 'approved', approvedBy: 'bob' });
    await expect(asUser('bob', () => claims.processPayment(c.id, ''))).rejects.toThrow(
      /payment reference/,
    );
    const paid = await asUser('dave', () => claims.processPayment(c.id, 'UTR-1'));
    expect(paid).toMatchObject({ status: 'paid', paidBy: 'dave', paymentReference: 'UTR-1' });
  });

  it('depreciates once per monthly period and posts the charge to the ledger', async () => {
    const svc = new FixedAssetService(
      ds.getRepository(FixedAsset),
      ds,
      ledger,
      new PostingAccountsService(ds.getRepository(PostingAccount)),
    );
    const asset = await as(() =>
      ds.getRepository(FixedAsset).save({
        assetCode: 'FA-DEP-1',
        assetName: 'Dishwasher tunnel',
        assetCategory: 'Plant and Machinery',
        acquisitionDate: `${Y}-01-01` as any,
        acquisitionCost: 120000,
        salvageValue: 0,
        accumulatedDepreciation: 0,
        netBookValue: 120000,
        usefulLifeYears: 5,
        depreciationStartDate: `${Y}-01-01` as any,
        status: AssetStatus.ACTIVE,
      } as any),
    );
    const [open] = await as(() =>
      ds.getRepository(FinancialPeriod).find({
        where: { status: PeriodStatus.OPEN, periodType: PeriodType.MONTH },
        order: { startDate: 'ASC' },
        take: 1,
      }),
    );
    const first = await as(() => svc.runDepreciation(open.id));
    expect(first).toMatchObject({
      periodId: open.id,
      processed: 1,
      alreadyDone: 0,
      totalDepreciation: 2000,
    });
    const again = await as(() => svc.runDepreciation(open.id));
    expect(again).toMatchObject({ processed: 0, alreadyDone: 1, totalDepreciation: 0 });

    const after = await as(() => ds.getRepository(FixedAsset).findOneByOrFail({ id: asset.id }));
    expect(Number(after.accumulatedDepreciation)).toBe(2000);
    expect(Number(after.netBookValue)).toBe(118000);
    const [row] = await as(() =>
      ds.getRepository(AssetDepreciation).find({ where: { assetId: asset.id } }),
    );
    expect(row).toMatchObject({ periodId: open.id, kind: 'run', isPosted: true });
    const je = await as(() =>
      ds
        .getRepository(JournalEntry)
        .findOneOrFail({ where: { id: row.journalEntryId! }, relations: ['lines'] }),
    );
    expect(je).toMatchObject({ sourceType: 'AssetDepreciation', status: JournalStatus.POSTED });
    const debit = je.lines.find((l: any) => Number(l.debitAmount) > 0) as any;
    const credit = je.lines.find((l: any) => Number(l.creditAmount) > 0) as any;
    expect(Number(debit.debitAmount)).toBe(2000);
    expect(Number(credit.creditAmount)).toBe(2000);

    await expect(as(() => svc.manualDepreciationEntry('FA-DEP-1', 500000))).rejects.toThrow(
      /Only 118000 is left/,
    );
    await expect(
      as(() =>
        ds.getRepository(AssetDepreciation).save({
          ...row,
          id: undefined,
          depreciationNumber: `${row.depreciationNumber}-X`,
          journalEntryId: null,
        } as any),
      ),
    ).rejects.toThrow(/UQ_asset_depreciation_asset_period_run|duplicate key/);
  });
});
