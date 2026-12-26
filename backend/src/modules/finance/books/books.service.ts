import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { companyCurrency } from '../../../common/tenancy';
import {
  InvoiceType as SupplierInvoiceType,
  PurchaseInvoice,
  PurchaseInvoiceStatus,
} from '../../procurement/entities/purchase-invoice.entity';
import { ChartOfAccounts } from '../entities/chart-of-accounts.entity';
import { EntryStatus, GeneralLedger } from '../entities/general-ledger.entity';
import { Invoice, InvoiceStatus, InvoiceType } from '../entities/invoice.entity';
import { JournalEntry, JournalEntryLine, JournalStatus } from '../entities/journal-entry.entity';
import { Payment, PaymentStatus, PaymentType } from '../entities/payment.entity';
import { PostingKey } from '../posting/posting-keys';
import { round2 } from '../services/financial-statements';
import { openingNet } from '../services/ledger-balances';
import { FinancialStatementsService, RangeQuery } from '../services/financial-statements.service';
import {
  BookAccount,
  Movement,
  OpenBill,
  daysBetween,
  groupPath,
  groupRows,
  monthRows,
  partyBills,
} from './books';
import { VOUCHER_TYPES, voucherTypeOf } from './voucher-types';

/** The same lines the financial statements count. */
export const COUNTED = [EntryStatus.POSTED, EntryStatus.REVERSED];
const IN_BOOKS = [JournalStatus.POSTED, JournalStatus.REVERSED];
const WAITING = [JournalStatus.DRAFT, JournalStatus.PENDING_APPROVAL, JournalStatus.APPROVED];
const MAX_VOUCHERS = 3000;

export const dayText = (d: Date | string): string =>
  (d instanceof Date ? d.toISOString() : String(d)).slice(0, 10);
const today = () => new Date().toISOString().slice(0, 10);

export type PartySide = 'Customer' | 'Vendor';

export interface DayBookRow {
  id: string;
  kind: 'journal' | 'payment';
  date: string;
  voucherType: string;
  voucherNumber: string;
  particulars: string;
  narration: string;
  reference: string | null;
  amount: number;
  status: string;
  nature: string;
}

/**
 * The books read the way an accountant pages through them: day book, cash and
 * bank book, group summary down to the voucher, bills outstanding and
 * exceptions. All of it comes from the posted ledger.
 */
@Injectable()
export class BooksService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly statements: FinancialStatementsService,
  ) {}

  /** Every voucher in the books between two dates, oldest first, and a count per type. */
  async dayBook(q: RangeQuery & { voucherType?: string }) {
    const { from, to } = await this.statements.range(q);
    const rows = await this.dataSource
      .getRepository(JournalEntry)
      .createQueryBuilder('j')
      .where('j.status IN (:...statuses)', { statuses: IN_BOOKS })
      .andWhere('j.isTemplate IS NOT TRUE')
      .andWhere('j.postingDate >= :from AND j.postingDate <= :to', { from, to })
      .orderBy('j.postingDate', 'ASC')
      .addOrderBy('j.createdAt', 'ASC')
      .addOrderBy('j.journalNumber', 'ASC')
      .getMany();
    const byType = VOUCHER_TYPES.map((type) => {
      const own = rows.filter((r) => voucherTypeOf(r) === type);
      return {
        voucherType: type,
        count: own.length,
        amount: round2(own.reduce((s, r) => s + Number(r.totalDebit), 0)),
      };
    }).filter((t) => t.count > 0);
    const wanted = q.voucherType ? rows.filter((r) => voucherTypeOf(r) === q.voucherType) : rows;
    const shown = wanted.slice(0, MAX_VOUCHERS);
    return {
      startDate: from,
      endDate: to,
      currency: companyCurrency(),
      byType,
      total: round2(wanted.reduce((s, r) => s + Number(r.totalDebit), 0)),
      count: wanted.length,
      truncated: wanted.length > shown.length,
      vouchers: await this.describe(shown),
    };
  }

  /** Vouchers that are not in the books: awaiting approval, optional, memorandum, post-dated. */
  async waiting() {
    const journals = await this.dataSource.getRepository(JournalEntry).find({
      where: { status: In(WAITING), isTemplate: false },
      order: { journalDate: 'ASC', journalNumber: 'ASC' },
      take: MAX_VOUCHERS,
    });
    const payments = await this.dataSource.getRepository(Payment).find({
      where: {
        isPosted: false,
        status: In([PaymentStatus.DRAFT, PaymentStatus.SUBMITTED, PaymentStatus.APPROVED]),
      },
      order: { paymentDate: 'ASC' },
      take: MAX_VOUCHERS,
    });
    return {
      currency: companyCurrency(),
      vouchers: [
        ...(await this.describe(journals)),
        ...payments.map((p) => ({
          id: p.id,
          kind: 'payment' as const,
          date: dayText(p.paymentDate),
          voucherType: p.paymentType === PaymentType.RECEIPT ? 'Receipt' : 'Payment',
          voucherNumber: p.paymentNumber,
          particulars: p.partyName,
          narration: p.description ?? p.notes ?? '',
          reference: p.chequeNumber || p.transactionReference || p.referenceNumber || null,
          amount: round2(Number(p.amount)),
          status: String(p.status),
          nature: p.isPostDated ? 'Post-dated' : 'Regular',
        })),
      ].sort((a, b) => a.date.localeCompare(b.date)),
    };
  }

  /** One level of the chart with totals; `accountId` opens a group. `scope=cash` is the cash and bank book. */
  async groupSummary(q: RangeQuery & { accountId?: string; scope?: string }) {
    const accounts = await this.bookAccounts();
    if (q.accountId && !accounts.some((a) => a.id === q.accountId)) {
      throw new NotFoundException('Account not found');
    }
    const tb = await this.statements.trialBalance(q);
    const figures = new Map<string, Movement>(
      tb.data.map((r) => [
        r.accountId,
        { opening: r.openingBalance, debit: r.periodDebit, credit: r.periodCredit },
      ]),
    );
    let rows;
    if (q.scope === 'cash') {
      const cash = await this.statements.cashAccountIds(await this.statements.accounts());
      const posting = accounts.filter((a) => cash.has(a.id)).map((a) => ({ ...a, parentId: null }));
      rows = groupRows(posting, figures);
    } else {
      rows = groupRows(accounts, figures, q.accountId ?? null);
    }
    const sum = (k: 'opening' | 'debit' | 'credit' | 'closing') =>
      round2(rows.reduce((s, r) => s + r[k], 0));
    return {
      startDate: tb.startDate,
      endDate: tb.asOfDate,
      currency: tb.currency,
      path: groupPath(accounts, q.accountId ?? null).map((a) => ({ id: a.id, name: a.name })),
      rows,
      totals: {
        opening: sum('opening'),
        debit: sum('debit'),
        credit: sum('credit'),
        closing: sum('closing'),
      },
    };
  }

  /** A ledger month by month, and every voucher in it with the account on the other side. */
  async ledger(accountId: string, q: RangeQuery) {
    const accounts = await this.bookAccounts();
    const account = accounts.find((a) => a.id === accountId);
    if (!account) throw new NotFoundException('Account not found');
    const gl = await this.statements.generalLedger({ ...q, accountId });
    const opening = gl.accounts[0]?.openingBalance ?? 0;
    const moved = new Map<string, { debit: number; credit: number }>();
    for (const e of gl.entries) {
      const m = moved.get(e.date.slice(0, 7)) ?? { debit: 0, credit: 0 };
      moved.set(e.date.slice(0, 7), { debit: m.debit + e.debit, credit: m.credit + e.credit });
    }
    const ids = [...new Set(gl.entries.map((e) => e.journalEntryId).filter(Boolean))] as string[];
    const { journals, lines } = await this.load(ids);
    const names = new Map(accounts.map((a) => [a.id, a.name]));
    return {
      account: { id: account.id, code: account.code, name: account.name, type: account.type },
      path: groupPath(accounts, account.id).map((a) => ({ id: a.id, name: a.name })),
      startDate: gl.periodStart,
      endDate: gl.periodEnd,
      currency: gl.currency,
      opening,
      closing: gl.accounts[0]?.closingBalance ?? opening,
      truncated: gl.truncated,
      months: monthRows(opening, moved, gl.periodStart, gl.periodEnd),
      entries: gl.entries.map((e) => {
        const others = (lines.get(e.journalEntryId ?? '') ?? []).filter(
          (l) => l.accountId !== accountId && Number(l.debitAmount) > 0 !== e.debit > 0,
        );
        const first = others[0];
        const contra = first ? (first.partyName ?? names.get(first.accountId) ?? '') : '';
        const journal = journals.get(e.journalEntryId ?? '');
        return {
          id: e.id,
          journalEntryId: e.journalEntryId,
          date: e.date,
          particulars: contra
            ? `${contra}${others.length > 1 ? ' and others' : ''}`
            : e.description,
          narration: e.description,
          partyName: e.partyName,
          voucherType: journal ? voucherTypeOf(journal) : 'Journal',
          voucherNumber: e.voucherNumber,
          debit: e.debit,
          credit: e.credit,
          balance: e.runningBalance,
          reconciled: e.reconciled,
        };
      }),
    };
  }

  /** Bills not yet settled, party by party, next to the party's ledger balance. */
  async outstandings(side: PartySide) {
    if (side !== 'Customer' && side !== 'Vendor') {
      throw new BadRequestException('side must be Customer or Vendor');
    }
    const [bills, ledger] = await Promise.all([this.openBills(side), this.partyBalances(side)]);
    const parties = partyBills(
      bills,
      ledger.filter((l) => l.partyId !== ''),
    );
    const noParty = round2(ledger.find((l) => l.partyId === '')?.balance ?? 0);
    const sum = (f: (p: (typeof parties)[number]) => number) =>
      round2(parties.reduce((s, p) => s + f(p), 0));
    return {
      side,
      asOf: today(),
      currency: companyCurrency(),
      parties,
      totals: {
        pending: sum((p) => p.pending),
        overdue: sum((p) => p.overdue),
        onAccount: sum((p) => p.onAccount),
        ledgerBalance: sum((p) => p.ledgerBalance),
      },
      /** Posted to the control account without naming a party. */
      noParty,
    };
  }

  /** Things an accountant looks for before closing: cash gone negative, balances on the wrong side. */
  async exceptions(q: RangeQuery) {
    const { from, to } = await this.statements.range(q);
    const accounts = await this.statements.accounts();
    const names = new Map(accounts.map((a) => [a.id, a]));
    const cash = [...(await this.statements.cashAccountIds(accounts))];
    const negativeCash: {
      accountId: string;
      accountName: string;
      date: string;
      balance: number;
    }[] = [];
    for (const id of cash) {
      const gl = await this.statements.generalLedger({
        startDate: from,
        endDate: to,
        accountId: id,
      });
      const lastOfDay = new Map(gl.entries.map((e) => [e.date, e.runningBalance]));
      for (const [date, balance] of lastOfDay) {
        if (balance < 0)
          negativeCash.push({ accountId: id, accountName: names.get(id)!.name, date, balance });
      }
    }
    const tb = await this.statements.trialBalance({ startDate: from, endDate: to });
    const cashIds = new Set(cash);
    const normal = await this.dataSource
      .getRepository(ChartOfAccounts)
      .find({ select: ['id', 'normalBalance'] });
    const creditSide = new Set(normal.filter((a) => a.normalBalance === 'Credit').map((a) => a.id));
    const wrongSide = tb.data
      .filter((r) => !cashIds.has(r.accountId))
      .filter((r) => (creditSide.has(r.accountId) ? r.closingBalance > 0 : r.closingBalance < 0))
      .map((r) => ({
        accountId: r.accountId,
        accountCode: r.accountCode,
        accountName: r.accountName,
        accountType: r.accountType,
        expected: creditSide.has(r.accountId) ? 'Credit' : 'Debit',
        balance: r.closingBalance,
      }));
    return { startDate: from, endDate: to, currency: tb.currency, negativeCash, wrongSide };
  }

  /** The control account's balance per party ('' = lines that name none); positive = owed. */
  async partyBalances(side: PartySide) {
    const ids = [
      ...(await this.statements.postingAccountIds([
        side === 'Customer' ? PostingKey.ACCOUNTS_RECEIVABLE : PostingKey.ACCOUNTS_PAYABLE,
      ])),
    ];
    if (!ids.length) return [];
    const rows = await this.dataSource
      .getRepository(GeneralLedger)
      .createQueryBuilder('g')
      .select("COALESCE(g.partyId, '')", 'partyId')
      .addSelect('MAX(g.partyName)', 'partyName')
      .addSelect('SUM(g.debitAmount - g.creditAmount)', 'net')
      .where('g.accountId IN (:...ids)', { ids })
      .andWhere('g.status IN (:...statuses)', { statuses: COUNTED })
      .groupBy("COALESCE(g.partyId, '')")
      .getRawMany<{ partyId: string; partyName: string | null; net: string }>();
    // The control account's own opening balance names no party either.
    const opening = await this.controlOpening(ids);
    if (opening) {
      const none = rows.find((r) => r.partyId === '');
      if (none) none.net = String(Number(none.net) + opening);
      else rows.push({ partyId: '', partyName: null, net: String(opening) });
    }
    const sign = side === 'Customer' ? 1 : -1;
    return rows.map((r) => ({
      partyId: r.partyId,
      partyName: r.partyName ?? r.partyId,
      balance: round2(sign * Number(r.net)),
    }));
  }

  /** Net debit opening balance of the given accounts. */
  async controlOpening(ids: string[]): Promise<number> {
    if (!ids.length) return 0;
    const accounts = await this.dataSource
      .getRepository(ChartOfAccounts)
      .find({ where: { id: In(ids) } });
    return round2(accounts.reduce((s, a) => s + openingNet(a), 0));
  }

  /** Posted bills with something left to settle. */
  async openBills(side: PartySide): Promise<(OpenBill & { partyId: string; partyName: string })[]> {
    const now = today();
    const invoices = await this.dataSource.getRepository(Invoice).find({
      where: {
        isPosted: true,
        invoiceType: side === 'Customer' ? InvoiceType.SALES_INVOICE : InvoiceType.PURCHASE_INVOICE,
      },
      order: { dueDate: 'ASC' },
    });
    const out = invoices
      .filter(
        (i) =>
          Number(i.balanceAmount) > 0 &&
          ![InvoiceStatus.CANCELLED, InvoiceStatus.VOID].includes(i.status),
      )
      .map((i) => ({
        id: i.id,
        number: i.invoiceNumber,
        source: 'invoice' as OpenBill['source'],
        partyId: i.partyId,
        partyName: i.partyName,
        date: dayText(i.invoiceDate),
        dueDate: dayText(i.dueDate),
        // The ledger is in the company's currency.
        amount: round2(Number(i.totalAmount) * (Number(i.exchangeRate) || 1)),
        pending: round2(Number(i.balanceAmount) * (Number(i.exchangeRate) || 1)),
        overdueDays: daysBetween(dayText(i.dueDate), now),
      }));
    if (side === 'Vendor') {
      const bills = await this.dataSource.getRepository(PurchaseInvoice).find({
        where: { isPostedToAccounting: true },
        order: { dueDate: 'ASC' },
      });
      for (const b of bills) {
        const left = Number(b.balanceAmount);
        if (
          !(left > 0) ||
          b.invoiceType === SupplierInvoiceType.CREDIT_NOTE ||
          [PurchaseInvoiceStatus.CANCELLED, PurchaseInvoiceStatus.REJECTED].includes(b.status)
        )
          continue;
        const rate = Number(b.exchangeRate) || 1;
        const due = dayText(b.dueDate ?? b.invoiceDate);
        out.push({
          id: b.id,
          number: b.vendorInvoiceNumber || b.internalInvoiceNumber,
          source: 'supplier-invoice',
          partyId: b.vendorId,
          partyName: b.vendorName,
          date: dayText(b.invoiceDate),
          dueDate: due,
          amount: round2(Number(b.totalAmount) * rate),
          pending: round2(left * rate),
          overdueDays: daysBetween(due, now),
        });
      }
    }
    return out;
  }

  private async bookAccounts(): Promise<BookAccount[]> {
    const rows = await this.dataSource.getRepository(ChartOfAccounts).find({
      select: ['id', 'accountCode', 'accountName', 'accountType', 'parentAccountId'],
    });
    return rows.map((r) => ({
      id: r.id,
      code: r.accountCode,
      name: r.accountName,
      type: r.accountType,
      parentId: r.parentAccountId ?? null,
    }));
  }

  private async load(ids: string[]) {
    const journals = ids.length
      ? await this.dataSource.getRepository(JournalEntry).find({ where: { id: In(ids) } })
      : [];
    const rows = ids.length
      ? await this.dataSource.getRepository(JournalEntryLine).find({
          where: { journalEntryId: In(ids) },
          order: { lineNumber: 'ASC' },
        })
      : [];
    const lines = new Map<string, JournalEntryLine[]>();
    for (const l of rows) lines.set(l.journalEntryId, [...(lines.get(l.journalEntryId) ?? []), l]);
    return { journals: new Map(journals.map((j) => [j.id, j])), lines };
  }

  /** Vouchers as the day book prints them: the party, else the account the money went to or came from. */
  private async describe(journals: JournalEntry[]): Promise<DayBookRow[]> {
    const { lines } = await this.load(journals.map((j) => j.id));
    const names = new Map((await this.bookAccounts()).map((a) => [a.id, a.name]));
    return journals.map((j) => {
      const type = voucherTypeOf(j);
      const own = lines.get(j.id) ?? [];
      const creditSide = ['Receipt', 'Purchase', 'Credit Note', 'Receipt Note'].includes(type);
      const lead =
        own.find((l) => l.partyName) ??
        own.find((l) => Number(creditSide ? l.creditAmount : l.debitAmount) > 0) ??
        own[0];
      return {
        id: j.id,
        kind: 'journal',
        date: dayText(j.postingDate ?? j.journalDate),
        voucherType: type,
        voucherNumber: j.journalNumber,
        particulars: lead ? (lead.partyName ?? names.get(lead.accountId) ?? '') : '',
        narration: j.description,
        reference: j.chequeNumber || j.referenceNumber || null,
        amount: round2(Number(j.totalDebit)),
        status: String(j.status),
        nature: j.voucherNature || 'Regular',
      };
    });
  }
}
