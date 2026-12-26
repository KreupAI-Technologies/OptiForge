import { Injectable, Logger } from '@nestjs/common';
import { DataSource, In, IsNull, Not } from 'typeorm';
import { companyCurrency } from '../../../common/tenancy';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { StockBalance } from '../../inventory/entities/stock-balance.entity';
import {
  InvoiceType as SupplierInvoiceType,
  PurchaseInvoice,
  PurchaseInvoiceStatus,
} from '../../procurement/entities/purchase-invoice.entity';
import { supplierInvoicePostingLines } from '../../procurement/services/supplier-invoice-posting';
import { BankAccount } from '../entities/bank-account.entity';
import { AccountSubType, ChartOfAccounts } from '../entities/chart-of-accounts.entity';
import { AssetStatus, FixedAsset } from '../entities/fixed-asset.entity';
import { GeneralLedger, TransactionType } from '../entities/general-ledger.entity';
import { Invoice, InvoiceLine, InvoiceStatus, InvoiceType } from '../entities/invoice.entity';
import { JournalEntry, JournalStatus } from '../entities/journal-entry.entity';
import { Payment, PaymentStatus, PaymentType } from '../entities/payment.entity';
import { LedgerPostingService } from '../posting/ledger-posting.service';
import { PostingKey } from '../posting/posting-keys';
import { round2 } from '../services/financial-statements';
import { FinancialStatementsService } from '../services/financial-statements.service';
import { InvoiceService } from '../services/invoice.service';
import { JournalEntryService } from '../services/journal-entry.service';
import { PaymentService } from '../services/payment.service';
import { BooksService, COUNTED, PartySide, dayText } from './books.service';
import { INVOICE_VOUCHER } from './voucher-types';

export interface CheckItem {
  label: string;
  amount?: number;
  href?: string;
}

export interface TallyCheck {
  key: string;
  title: string;
  /** What to do when it is off. */
  help: string;
  ok: boolean;
  left: { label: string; amount: number };
  right: { label: string; amount: number };
  difference: number;
  items: CheckItem[];
  /** `Post missing` can put it right. */
  fixable?: boolean;
}

/** Journals raised by these documents are explained by the document itself. */
const PARTY_DOCUMENTS = [
  'Invoice',
  'Purchase Invoice',
  'Payment',
  'Payment Reversal',
  'Payment Refund',
];
const MAX_ITEMS = 50;
const money = (v: unknown) => Number(v ?? 0) || 0;

/**
 * Do the books tally? Sets every total that lives in two places side by side:
 * the ledger against itself, and against the bills, bank accounts, stock and
 * asset register kept by the other modules.
 */
@Injectable()
export class TallyCheckService {
  private readonly logger = new Logger(TallyCheckService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly statements: FinancialStatementsService,
    private readonly books: BooksService,
    private readonly ledger: LedgerPostingService,
    private readonly journals: JournalEntryService,
    private readonly invoices: InvoiceService,
    private readonly payments: PaymentService,
  ) {}

  async run() {
    const checks = [
      await this.debitsAndCredits(),
      await this.unbalancedVouchers(),
      await this.openingBalances(),
      await this.missingPostings(),
      await this.control('Customer'),
      await this.control('Vendor'),
      await this.banks(),
      await this.stock(),
      await this.assets(),
    ];
    return {
      checkedAt: new Date(),
      currency: companyCurrency(),
      ok: checks.every((c) => c.ok),
      failing: checks.filter((c) => !c.ok).length,
      checks,
    };
  }

  private compare(
    c: Omit<TallyCheck, 'ok' | 'difference' | 'items'> & { items?: CheckItem[] },
  ): TallyCheck {
    const difference = round2(c.left.amount - c.right.amount);
    return {
      ...c,
      left: { ...c.left, amount: round2(c.left.amount) },
      right: { ...c.right, amount: round2(c.right.amount) },
      items: (c.items ?? []).slice(0, MAX_ITEMS),
      difference,
      ok: Math.abs(difference) < 0.01,
    };
  }

  private async debitsAndCredits() {
    const raw = await this.dataSource
      .getRepository(GeneralLedger)
      .createQueryBuilder('g')
      .select('COALESCE(SUM(g.debitAmount), 0)', 'debit')
      .addSelect('COALESCE(SUM(g.creditAmount), 0)', 'credit')
      .where('g.status IN (:...statuses)', { statuses: COUNTED })
      .getRawOne<{ debit: string; credit: string }>();
    return this.compare({
      key: 'ledger',
      title: 'Ledger debits equal credits',
      help: 'Every posting must have two equal sides. Look for the vouchers named in the next check.',
      left: { label: 'Debits', amount: money(raw?.debit) },
      right: { label: 'Credits', amount: money(raw?.credit) },
    });
  }

  private async unbalancedVouchers() {
    const rows = await this.dataSource
      .getRepository(GeneralLedger)
      .createQueryBuilder('g')
      .select('g.journalEntryId', 'id')
      .addSelect('MAX(g.referenceNumber)', 'number')
      .addSelect('SUM(g.debitAmount - g.creditAmount)', 'off')
      .where('g.status IN (:...statuses)', { statuses: COUNTED })
      .groupBy('g.journalEntryId')
      .having('ABS(SUM(g.debitAmount - g.creditAmount)) > 0.005')
      .getRawMany<{ id: string | null; number: string; off: string }>();
    return this.compare({
      key: 'vouchers',
      title: 'Every voucher balances',
      help: 'Open the voucher and pass a journal for the missing side.',
      left: { label: 'Vouchers out of balance', amount: rows.length },
      right: { label: 'Allowed', amount: 0 },
      items: rows.map((r) => ({
        label: r.number || 'Lines without a voucher',
        amount: round2(money(r.off)),
        href: r.id ? `/finance/journal/${r.id}` : undefined,
      })),
    });
  }

  private async openingBalances() {
    const accounts = await this.dataSource.getRepository(ChartOfAccounts).find({
      where: { openingBalance: Not(0) },
      select: ['id', 'accountCode', 'accountName', 'normalBalance', 'openingBalance'],
    });
    const side = (credit: boolean) =>
      accounts
        .map((a) => money(a.openingBalance) * ((a.normalBalance === 'Credit') === credit ? 1 : -1))
        .filter((v) => v > 0)
        .reduce((s, v) => s + v, 0);
    return this.compare({
      key: 'opening',
      title: 'Opening balances agree',
      help: 'Correct the opening balance of a ledger in the chart of accounts until both sides are the same.',
      left: { label: 'Opening debits', amount: side(false) },
      right: { label: 'Opening credits', amount: side(true) },
    });
  }

  /** Documents marked as posted that have no voucher, and posted vouchers with no ledger lines. */
  private async missing() {
    const invoices = await this.dataSource.getRepository(Invoice).find({
      where: {
        isPosted: true,
        journalEntryId: IsNull(),
        invoiceType: Not(InvoiceType.PROFORMA),
        status: Not(In([InvoiceStatus.CANCELLED, InvoiceStatus.VOID])),
      },
      order: { invoiceDate: 'ASC' },
    });
    const payments = await this.dataSource.getRepository(Payment).find({
      where: {
        isPosted: true,
        journalEntryId: IsNull(),
        status: In([PaymentStatus.PROCESSED, PaymentStatus.RECONCILED]),
      },
      order: { paymentDate: 'ASC' },
    });
    const bills = await this.dataSource.getRepository(PurchaseInvoice).find({
      where: {
        isPostedToAccounting: true,
        journalEntryId: IsNull(),
        status: Not(In([PurchaseInvoiceStatus.CANCELLED, PurchaseInvoiceStatus.REJECTED])),
      },
      order: { invoiceDate: 'ASC' },
    });
    const posted = await this.dataSource.getRepository(JournalEntry).find({
      where: { status: JournalStatus.POSTED, isTemplate: false },
      order: { postingDate: 'ASC' },
    });
    const inLedger = new Set(
      (
        await this.dataSource
          .getRepository(GeneralLedger)
          .createQueryBuilder('g')
          .select('DISTINCT g.journalEntryId', 'id')
          .where('g.journalEntryId IS NOT NULL')
          .getRawMany<{ id: string }>()
      ).map((r) => r.id),
    );
    return { invoices, payments, bills, journals: posted.filter((j) => !inLedger.has(j.id)) };
  }

  private async missingPostings() {
    const m = await this.missing();
    const items: CheckItem[] = [
      ...m.journals.map((j) => ({
        label: `Voucher ${j.journalNumber}`,
        amount: money(j.totalDebit),
        href: `/finance/journal/${j.id}`,
      })),
      ...m.invoices.map((i) => ({
        label: `${i.invoiceType} ${i.invoiceNumber}, ${i.partyName}`,
        amount: money(i.totalAmount),
        href: `/finance/invoices/view/${i.id}`,
      })),
      ...m.payments.map((p) => ({
        label: `${p.paymentType} ${p.paymentNumber}, ${p.partyName}`,
        amount: money(p.amount),
        href: `/finance/payments/view/${p.id}`,
      })),
      ...m.bills.map((b) => ({
        label: `Supplier invoice ${b.internalInvoiceNumber}, ${b.vendorName}`,
        amount: money(b.totalAmount),
      })),
    ];
    return this.compare({
      key: 'missing',
      title: 'Every posted document is in the ledger',
      help: 'These are marked as posted but never reached the ledger, usually after an import. Post missing puts them in on their own dates.',
      left: { label: 'Missing from the ledger', amount: items.length },
      right: { label: 'Allowed', amount: 0 },
      items,
      fixable: items.length > 0,
    });
  }

  /** The receivables or payables account against open bills, money on account and hand-made vouchers. */
  private async control(side: PartySide) {
    const customer = side === 'Customer';
    const [bills, parties] = await Promise.all([
      this.books.openBills(side),
      this.books.partyBalances(side),
    ]);
    const pending = bills.reduce((s, b) => s + b.pending, 0);

    const payments = await this.dataSource.getRepository(Payment).find({
      where: {
        isPosted: true,
        paymentType: customer ? PaymentType.RECEIPT : PaymentType.PAYMENT,
        status: In([PaymentStatus.PROCESSED, PaymentStatus.RECONCILED, PaymentStatus.REFUNDED]),
      },
    });
    const onAccount = payments.reduce((s, p) => {
      const settled = money(p.amount) + (p.hasTDS ? money(p.tdsAmount) : 0);
      const refunded = p.status === PaymentStatus.REFUNDED ? money(p.refundAmount) : 0;
      // A payment refunded in full was reversed with its allocations.
      if (refunded && round2(refunded) === round2(money(p.amount))) return s;
      const allocated = (p.invoiceAllocations ?? []).reduce(
        (a, x) => a + money(x.allocatedAmount),
        0,
      );
      return s + (settled - allocated - refunded) * (money(p.exchangeRate) || 1);
    }, 0);

    const notes = await this.dataSource.getRepository(Invoice).find({
      where: {
        isPosted: true,
        invoiceType: customer ? InvoiceType.CREDIT_NOTE : InvoiceType.DEBIT_NOTE,
        status: Not(In([InvoiceStatus.CANCELLED, InvoiceStatus.VOID])),
      },
    });
    let credits = notes.reduce(
      (s, n) => s + money(n.balanceAmount) * (money(n.exchangeRate) || 1),
      0,
    );
    if (!customer) {
      const supplierNotes = await this.dataSource.getRepository(PurchaseInvoice).find({
        where: {
          isPostedToAccounting: true,
          invoiceType: In([SupplierInvoiceType.DEBIT_NOTE, SupplierInvoiceType.CREDIT_NOTE]),
        },
      });
      credits += supplierNotes.reduce(
        (s, n) => s + Math.abs(money(n.balanceAmount)) * (money(n.exchangeRate) || 1),
        0,
      );
    }

    const ids = [
      ...(await this.statements.postingAccountIds([
        customer ? PostingKey.ACCOUNTS_RECEIVABLE : PostingKey.ACCOUNTS_PAYABLE,
      ])),
    ];
    const manual = ids.length
      ? await this.dataSource
          .getRepository(GeneralLedger)
          .createQueryBuilder('g')
          .select('COALESCE(SUM(g.debitAmount - g.creditAmount), 0)', 'net')
          .where('g.accountId IN (:...ids)', { ids })
          .andWhere('g.status IN (:...statuses)', { statuses: COUNTED })
          .andWhere('(g.referenceType IS NULL OR g.referenceType NOT IN (:...documents))', {
            documents: PARTY_DOCUMENTS,
          })
          .getRawOne<{ net: string }>()
      : { net: '0' };
    const vouchers =
      (customer ? 1 : -1) * (money(manual?.net) + (await this.books.controlOpening(ids)));
    const control = parties.reduce((s, p) => s + p.balance, 0);
    const noParty = parties.find((p) => p.partyId === '')?.balance ?? 0;
    return this.compare({
      key: customer ? 'receivables' : 'payables',
      title: customer
        ? 'Customers owe what the ledger says'
        : 'Suppliers are owed what the ledger says',
      help: 'Post the missing documents first. What is left is a bill whose balance was changed without a voucher.',
      left: { label: customer ? 'Receivables ledger' : 'Payables ledger', amount: control },
      right: {
        label: 'Open bills, on account and journals',
        amount: pending - onAccount - credits + vouchers,
      },
      items: [
        { label: 'Open bills', amount: round2(pending), href: '/finance/books/outstandings' },
        { label: 'Received or paid on account', amount: round2(-onAccount) },
        { label: 'Credit and debit notes not used yet', amount: round2(-credits) },
        { label: 'Journals, vouchers and opening balance', amount: round2(vouchers) },
        ...(noParty
          ? [{ label: 'Of the ledger balance, posted without a party', amount: noParty }]
          : []),
      ].filter((i) => i.amount !== 0),
    });
  }

  /** Each bank account needs its own ledger, or its book balance can't be known. */
  private async banks() {
    const rows = (await this.dataSource.getRepository(BankAccount).find()).filter(
      (b) => String(b.status) !== 'Closed',
    );
    const unlinked = rows.filter((b) => !b.glAccountId);
    return this.compare({
      key: 'banks',
      title: 'Every bank account has its ledger',
      help: 'Edit the bank account and choose its ledger account. Then reconcile it with the bank statement.',
      left: { label: 'Bank accounts without a ledger', amount: unlinked.length },
      right: { label: 'Allowed', amount: 0 },
      items: unlinked.map((b) => ({
        label: `${b.accountName}, ${b.bankName}`,
        href: '/finance/cash/bank-accounts',
      })),
    });
  }

  private async stock() {
    const accounts = await this.dataSource.getRepository(ChartOfAccounts).find({
      select: ['id', 'parentAccountId', 'accountCode', 'accountName'],
    });
    const inventory = await this.statements.postingAccountIds([PostingKey.INVENTORY]);
    const wip = await this.statements.postingAccountIds([PostingKey.WORK_IN_PROGRESS]);
    const parents = new Set(
      accounts
        .filter((a) => inventory.has(a.id) && a.parentAccountId)
        .map((a) => a.parentAccountId),
    );
    const own = accounts.filter(
      (a) => (inventory.has(a.id) || parents.has(a.parentAccountId)) && !wip.has(a.id),
    );
    const tb = await this.statements.trialBalance({});
    const closing = new Map(tb.data.map((r) => [r.accountId, r.closingBalance]));
    const raw = await this.dataSource
      .getRepository(StockBalance)
      .createQueryBuilder('b')
      .select('COALESCE(SUM(b.stockValue), 0)', 'value')
      .getRawOne<{ value: string }>();
    return this.compare({
      key: 'stock',
      title: 'Stock is worth what the ledger says',
      help: 'Check for stock entered without a value, then pass a stock adjustment or a journal for the rest.',
      left: {
        label: 'Inventory ledgers',
        amount: own.reduce((s, a) => s + (closing.get(a.id) ?? 0), 0),
      },
      right: { label: 'Stock on hand', amount: money(raw?.value) },
      items: own
        .filter((a) => closing.get(a.id))
        .map((a) => ({
          label: `${a.accountCode} ${a.accountName}`,
          amount: closing.get(a.id),
          href: `/finance/books/ledger/${a.id}`,
        })),
    });
  }

  private async assets() {
    const accounts = await this.dataSource.getRepository(ChartOfAccounts).find({
      where: { accountSubType: AccountSubType.FIXED_ASSET },
      select: ['id'],
    });
    const ids = new Set(accounts.map((a) => a.id));
    const tb = await this.statements.trialBalance({});
    const own = tb.data.filter((r) => ids.has(r.accountId));
    const register = await this.dataSource.getRepository(FixedAsset).find({
      where: {
        status: Not(In([AssetStatus.DISPOSED, AssetStatus.SOLD, AssetStatus.WRITTEN_OFF])),
      },
      select: ['id', 'acquisitionCost', 'accumulatedDepreciation'],
    });
    return this.compare({
      key: 'assets',
      title: 'Fixed assets are worth what the ledger says',
      help: 'Run depreciation, and check that each purchase and disposal was posted.',
      left: {
        label: 'Fixed asset ledgers',
        amount: own.reduce((s, r) => s + r.closingBalance, 0),
      },
      right: {
        label: 'Asset register, after depreciation',
        amount: register.reduce(
          (s, a) => s + money(a.acquisitionCost) - money(a.accumulatedDepreciation),
          0,
        ),
      },
      items: own
        .filter((r) => r.closingBalance)
        .map((r) => ({
          label: `${r.accountCode} ${r.accountName}`,
          amount: r.closingBalance,
          href: `/finance/books/ledger/${r.accountId}`,
        })),
    });
  }

  /**
   * Posts what `missing` finds, each on its own date and in its own
   * transaction. Balances on the bills are already right, so only the ledger
   * moves. One that can't be posted is reported and left as it was.
   */
  async postMissing() {
    const m = await this.missing();
    const actor = TenantContext.current()?.username ?? 'system';
    const failed: { document: string; reason: string }[] = [];
    let posted = 0;
    const attempt = async (document: string, work: () => Promise<void>) => {
      try {
        await work();
        posted++;
      } catch (e) {
        failed.push({ document, reason: (e as Error).message });
      }
    };
    for (const j of m.journals) {
      await attempt(`Voucher ${j.journalNumber}`, () =>
        this.dataSource.transaction(async (manager) => {
          const { postedAt, postedBy } = j;
          await manager.findOne(JournalEntry, {
            where: { id: j.id },
            lock: { mode: 'pessimistic_write' },
          });
          if (await manager.count(GeneralLedger, { where: { journalEntryId: j.id } })) return;
          await this.journals.postWithin(manager, j, postedBy || actor);
          await manager.update(JournalEntry, { id: j.id }, { postedAt, postedBy });
        }),
      );
    }
    for (const i of m.invoices) {
      await attempt(`${i.invoiceType} ${i.invoiceNumber}`, () =>
        this.dataSource.transaction(async (manager) => {
          i.lines = await manager.find(InvoiceLine, {
            where: { invoiceId: i.id },
            order: { lineNumber: 'ASC' },
          });
          const journal = await this.ledger.post(manager, {
            sourceType: 'Invoice',
            sourceId: i.id,
            reference: i.invoiceNumber,
            date: new Date(dayText(i.invoiceDate)),
            description: `${i.invoiceType} ${i.invoiceNumber} - ${i.partyName}`,
            transactionType: TransactionType.INVOICE,
            voucherType: INVOICE_VOUCHER[i.invoiceType],
            lines: await this.invoices.postingLines(manager, i),
            postedBy: actor,
          });
          await manager.update(Invoice, { id: i.id }, { journalEntryId: journal.id });
        }),
      );
    }
    for (const p of m.payments) {
      const receipt = p.paymentType === PaymentType.RECEIPT;
      await attempt(`${p.paymentType} ${p.paymentNumber}`, () =>
        this.dataSource.transaction(async (manager) => {
          await this.payments.fixLedgerAccount(manager, p);
          const journal = await this.ledger.post(manager, {
            sourceType: 'Payment',
            sourceId: p.id,
            reference: p.paymentNumber,
            date: new Date(dayText(p.paymentDate)),
            description: `${p.paymentType} ${p.paymentNumber} - ${p.partyName}`,
            transactionType: receipt ? TransactionType.RECEIPT : TransactionType.PAYMENT,
            voucherType: receipt ? 'Receipt' : 'Payment',
            lines: await this.payments.postingLines(manager, p),
            postedBy: actor,
          });
          await manager.update(
            Payment,
            { id: p.id },
            { journalEntryId: journal.id, ledgerAccountId: p.ledgerAccountId },
          );
        }),
      );
    }
    for (const b of m.bills) {
      await attempt(`Supplier invoice ${b.internalInvoiceNumber}`, () =>
        this.dataSource.transaction(async (manager) => {
          const journal = await this.ledger.post(manager, {
            sourceType: 'Purchase Invoice',
            sourceId: b.id,
            reference: b.internalInvoiceNumber,
            date: new Date(dayText(b.invoiceDate)),
            description: `Supplier invoice ${b.vendorInvoiceNumber ?? b.internalInvoiceNumber} - ${b.vendorName}`,
            transactionType: TransactionType.INVOICE,
            voucherType:
              b.invoiceType === SupplierInvoiceType.DEBIT_NOTE ? 'Debit Note' : 'Purchase',
            lines: await supplierInvoicePostingLines(manager, b),
            postedBy: actor,
          });
          await manager.update(
            PurchaseInvoice,
            { id: b.id },
            { journalEntryId: journal.id, journalEntryNumber: journal.journalNumber },
          );
        }),
      );
    }
    this.logger.log(`Posted ${posted} missing document(s), ${failed.length} could not be posted`);
    return { posted, failed, check: await this.run() };
  }
}
