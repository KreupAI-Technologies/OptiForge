import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource, EntityManager, In } from 'typeorm';
import {
  assertNotOwnRecord,
  selfApprovalAllowed,
} from '../../../common/approvals/segregation-of-duties';
import { RunOncePerSchedule } from '../../../common/jobs/run-once-per-schedule';
import { nextSequentialNumber } from '../../../common/numbering';
import { companyCurrency, runAsCompany } from '../../../common/tenancy';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Customer } from '../../core/entities/customer.entity';
import { Vendor } from '../../core/entities/vendor.entity';
import { CrmCustomer } from '../../crm/entities/crm-customer.entity';
import { BankAccount } from '../entities/bank-account.entity';
import { ChartOfAccounts } from '../entities/chart-of-accounts.entity';
import { GeneralLedger } from '../entities/general-ledger.entity';
import {
  JournalEntry,
  JournalEntryLine,
  JournalStatus,
  JournalType,
} from '../entities/journal-entry.entity';
import { Payment, PaymentMethod, PaymentStatus, PaymentType } from '../entities/payment.entity';
import { PostingAccountsService } from '../posting/posting-accounts.service';
import { PostingKey } from '../posting/posting-keys';
import { withLedgerBalances } from '../services/ledger-balances';
import { round2 } from '../services/financial-statements';
import { FinancialStatementsService } from '../services/financial-statements.service';
import { periodForDate } from '../services/financial-period.service';
import { JournalEntryService } from '../services/journal-entry.service';
import { PaymentService } from '../services/payment.service';
import { BooksService, PartySide } from './books.service';
import { CreateVoucherDto, VoucherLineDto } from './voucher.dto';
import { EntryVoucherType, VOUCHER_PREFIX, voucherTypeOf } from './voucher-types';

const today = () => new Date().toISOString().slice(0, 10);

export interface VoucherLedger {
  id: string;
  kind: 'account' | 'Customer' | 'Vendor';
  code: string;
  name: string;
  /** Net debit: what is there now, negative when in credit. */
  balance: number;
  isCash: boolean;
}

export interface SavedVoucher {
  id: string;
  kind: 'journal' | 'payment';
  voucherNumber: string;
  voucherType: string;
  status: string;
  inBooks: boolean;
  message: string;
}

interface Party {
  code: string;
  name: string;
}

interface CheckedLine extends VoucherLineDto {
  accountId: string;
  party: { id: string; name: string; type: 'Customer' | 'Vendor' } | null;
  isCash: boolean;
}

/**
 * Checks a voucher the way an accountant expects: two equal sides, a contra
 * only between cash and bank, a payment out of cash or bank, a receipt into
 * it, and a journal that touches neither. Returns what is wrong, or null.
 */
export function voucherProblem(
  type: EntryVoucherType,
  lines: { debit: number; credit: number; isCash: boolean }[],
): string | null {
  if (lines.length < 2) return 'A voucher needs at least two lines';
  if (lines.some((l) => l.debit < 0 || l.credit < 0)) return 'Amounts cannot be negative';
  if (lines.some((l) => l.debit > 0 === l.credit > 0)) {
    return 'Each line needs an amount on one side, debit or credit';
  }
  const debit = round2(lines.reduce((s, l) => s + l.debit, 0));
  const credit = round2(lines.reduce((s, l) => s + l.credit, 0));
  if (debit !== credit) return `Debits are ${debit} and credits are ${credit}; they must be equal`;
  const cash = lines.filter((l) => l.isCash);
  switch (type) {
    case 'Contra':
      return cash.length === lines.length
        ? null
        : 'A contra only moves money between cash and bank accounts';
    case 'Payment':
      if (cash.length === lines.length) return 'Use a contra to move money between cash and bank';
      return cash.length && cash.every((l) => l.credit > 0)
        ? null
        : 'A payment must be made from (credit) a cash or bank account';
    case 'Receipt':
      if (cash.length === lines.length) return 'Use a contra to move money between cash and bank';
      return cash.length && cash.every((l) => l.debit > 0)
        ? null
        : 'A receipt must go into (debit) a cash or bank account';
    default:
      return cash.length
        ? 'A journal does not touch cash or bank; use a payment, receipt or contra'
        : null;
  }
}

/**
 * Voucher entry. A receipt from a customer or payment to a supplier becomes a
 * payment record, so it settles bills and shows on the receivables and
 * payables screens; everything else is a journal entry with its voucher type.
 *
 * Whoever enters a voucher can't approve it, like every other record, unless
 * the installation allows self-approval: then it goes into the books on save.
 */
@Injectable()
export class VoucherService {
  private readonly logger = new Logger(VoucherService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly statements: FinancialStatementsService,
    private readonly accounts: PostingAccountsService,
    private readonly journals: JournalEntryService,
    private readonly payments: PaymentService,
    private readonly books: BooksService,
  ) {}

  /** What a voucher line can name: postable accounts, customers and suppliers, with today's balance. */
  async ledgers(): Promise<{ currency: string; approval: boolean; ledgers: VoucherLedger[] }> {
    const [rows, all, customers, vendors, owed, owing] = await Promise.all([
      this.dataSource
        .getRepository(ChartOfAccounts)
        .find({ where: { isActive: true, allowPosting: true }, order: { accountCode: 'ASC' } }),
      this.statements.accounts(),
      this.parties('Customer'),
      this.parties('Vendor'),
      this.books.partyBalances('Customer'),
      this.books.partyBalances('Vendor'),
    ]);
    const cash = await this.statements.cashAccountIds(all);
    // Customers and suppliers are entered by name, not on the control account.
    const control = await this.statements.postingAccountIds([
      PostingKey.ACCOUNTS_RECEIVABLE,
      PostingKey.ACCOUNTS_PAYABLE,
    ]);
    const withBalances = await withLedgerBalances(
      this.dataSource.getRepository(GeneralLedger),
      rows.filter((r) => !control.has(r.id)),
    );
    const asLedgers = (
      kind: 'Customer' | 'Vendor',
      parties: Map<string, Party>,
      balances: { partyId: string; balance: number }[],
      sign: 1 | -1,
    ): VoucherLedger[] => {
      const balance = new Map(balances.map((p) => [p.partyId, sign * p.balance]));
      return [...parties]
        .map(([id, p]) => ({ id, kind, ...p, balance: balance.get(id) ?? 0, isCash: false }))
        .sort((a, b) => a.name.localeCompare(b.name));
    };
    return {
      currency: companyCurrency(),
      approval: !selfApprovalAllowed(),
      ledgers: [
        ...withBalances.map((a) => ({
          id: a.id,
          kind: 'account' as const,
          code: a.accountCode,
          name: a.accountName,
          balance: (a.normalBalance === 'Credit' ? -1 : 1) * Number(a.currentBalance),
          isCash: cash.has(a.id),
        })),
        ...asLedgers('Customer', customers, owed, 1),
        ...asLedgers('Vendor', vendors, owing, -1),
      ],
    };
  }

  async create(dto: CreateVoucherDto): Promise<SavedVoucher> {
    const lines = await this.check(dto);
    const postDated = dto.nature === 'Post-dated';
    if (postDated && dto.date <= today()) {
      throw new BadRequestException('A post-dated voucher needs a date after today');
    }
    if (!postDated && dto.date > today()) {
      throw new BadRequestException('This date is still to come; mark the voucher post-dated');
    }
    await periodForDate(this.dataSource.manager, dto.date);
    const regular = dto.nature === 'Regular' || postDated;
    const parties = lines.filter((l) => l.party);
    const settles = lines.some((l) => l.bills?.length);
    const wrongParty = parties.some(
      (l) => l.party!.type !== (dto.voucherType === 'Receipt' ? 'Customer' : 'Vendor'),
    );
    if (
      regular &&
      parties.length === 1 &&
      lines.length === 2 &&
      !wrongParty &&
      (dto.voucherType === 'Payment' || dto.voucherType === 'Receipt')
    ) {
      return this.createPayment(dto, lines, postDated);
    }
    if (settles) {
      throw new BadRequestException(
        'Bills are settled by a receipt from a customer, or a payment to a supplier, with one cash or bank line',
      );
    }
    return this.createJournal(dto, lines, regular);
  }

  /**
   * Approves a voucher and puts it in the books, or, when it is post-dated,
   * approves it to enter on its date.
   */
  async approve(id: string): Promise<SavedVoucher> {
    const journal = await this.dataSource.getRepository(JournalEntry).findOne({ where: { id } });
    if (journal) {
      if (journal.voucherNature === 'Optional' || journal.voucherNature === 'Memorandum') {
        throw new BadRequestException(
          `This voucher is ${journal.voucherNature.toLowerCase()}; make it regular first`,
        );
      }
      if (journal.status === JournalStatus.DRAFT) await this.journals.submit(id);
      if (journal.status !== JournalStatus.APPROVED) await this.journals.approve(id, '');
      if (this.dayOf(journal.postingDate) <= today()) {
        await this.journals.post(id, '');
      }
      return this.savedJournal(id);
    }
    const payment = await this.dataSource.getRepository(Payment).findOne({ where: { id } });
    if (!payment) throw new NotFoundException('Voucher not found');
    if (payment.status !== PaymentStatus.APPROVED) {
      assertNotOwnRecord(payment as unknown as Record<string, unknown>);
      await this.payments.approve(id);
    }
    if (!payment.isPostDated || this.dayOf(payment.paymentDate) <= today()) {
      await this.payments.postToGL(id);
    }
    return this.savedPayment(id);
  }

  /** Takes an optional or memorandum voucher into the normal flow. */
  async makeRegular(id: string): Promise<SavedVoucher> {
    const repo = this.dataSource.getRepository(JournalEntry);
    const journal = await repo.findOne({ where: { id } });
    if (!journal) throw new NotFoundException('Voucher not found');
    if (journal.voucherNature !== 'Optional' && journal.voucherNature !== 'Memorandum') {
      throw new BadRequestException('Only an optional or memorandum voucher can be made regular');
    }
    const late = this.dayOf(journal.postingDate) > today();
    await repo.update({ id }, { voucherNature: late ? 'Post-dated' : 'Regular' });
    return this.submitOrPost(id);
  }

  /** Every night: approved post-dated vouchers whose date has come. */
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  @RunOncePerSchedule('finance.postDatedVouchers')
  async sweep(): Promise<number> {
    const due = async (table: typeof JournalEntry | typeof Payment) =>
      (
        await this.dataSource
          .getRepository<any>(table)
          .createQueryBuilder('v')
          .select('DISTINCT v.companyId', 'companyId')
          .where('v.companyId IS NOT NULL')
          .andWhere(
            table === Payment
              ? 'v.isPostDated = true AND v.isPosted = false'
              : "v.voucherNature = 'Post-dated' AND v.postedAt IS NULL",
          )
          .getRawMany<{ companyId: string }>()
      ).map((r) => r.companyId);
    let posted = 0;
    for (const companyId of new Set([...(await due(JournalEntry)), ...(await due(Payment))])) {
      posted += await runAsCompany(companyId, 'post-dated-vouchers', () => this.postDue());
    }
    if (posted) this.logger.log(`Posted ${posted} post-dated voucher(s)`);
    return posted;
  }

  /** The signed-in company's share of the nightly run. */
  async postDue(): Promise<number> {
    const now = today();
    const journals = await this.dataSource.getRepository(JournalEntry).find({
      where: { voucherNature: 'Post-dated', status: JournalStatus.APPROVED },
    });
    const payments = await this.dataSource.getRepository(Payment).find({
      where: { isPostDated: true, isPosted: false, status: PaymentStatus.APPROVED },
    });
    let posted = 0;
    const attempt = async (number: string, work: () => Promise<unknown>) => {
      try {
        await work();
        posted++;
      } catch (e) {
        this.logger.error(`Post-dated voucher ${number} was not posted: ${(e as Error).message}`);
      }
    };
    for (const j of journals.filter((x) => this.dayOf(x.postingDate) <= now)) {
      await attempt(j.journalNumber, () => this.journals.post(j.id, 'system'));
    }
    for (const p of payments.filter((x) => this.dayOf(x.paymentDate) <= now)) {
      await attempt(p.paymentNumber, () => this.payments.postToGL(p.id));
    }
    return posted;
  }

  // -------------------------------------------------------------------------

  private dayOf(d: Date | string): string {
    return (d instanceof Date ? d.toISOString() : String(d)).slice(0, 10);
  }

  /**
   * Customers or suppliers by id. Customers live in CRM and in the core master,
   * and invoices may name either; whoever has a balance is offered as well.
   */
  async parties(side: PartySide): Promise<Map<string, Party>> {
    const out = new Map<string, Party>();
    if (side === 'Vendor') {
      for (const v of await this.dataSource.getRepository(Vendor).find()) {
        out.set(v.id, { code: v.vendorCode ?? '', name: v.vendorName });
      }
    } else {
      for (const c of await this.dataSource.getRepository(CrmCustomer).find()) {
        out.set(c.id, { code: '', name: c.customerName });
      }
      for (const c of await this.dataSource.getRepository(Customer).find()) {
        out.set(c.id, { code: c.customerCode ?? '', name: c.customerName });
      }
    }
    for (const p of await this.books.partyBalances(side)) {
      if (p.partyId && !out.has(p.partyId)) out.set(p.partyId, { code: '', name: p.partyName });
    }
    return out;
  }

  /** Resolves each line's account and party, and refuses a voucher that breaks its type's rules. */
  private async check(dto: CreateVoucherDto): Promise<CheckedLine[]> {
    const manager = this.dataSource.manager;
    const cash = await this.statements.cashAccountIds(await this.statements.accounts());
    const ids = dto.lines.map((l) => l.accountId).filter((id): id is string => !!id);
    const accounts = new Map(
      (ids.length ? await manager.find(ChartOfAccounts, { where: { id: In(ids) } }) : []).map(
        (a) => [a.id, a],
      ),
    );
    const lines: CheckedLine[] = [];
    for (const l of dto.lines) {
      if (l.partyType) {
        const party = (await this.parties(l.partyType)).get(l.partyId ?? '');
        if (!party) throw new BadRequestException(`${l.partyType} not found`);
        lines.push({
          ...l,
          accountId: await this.accounts.resolve(
            manager,
            l.partyType === 'Customer'
              ? PostingKey.ACCOUNTS_RECEIVABLE
              : PostingKey.ACCOUNTS_PAYABLE,
          ),
          party: { id: l.partyId!, name: party.name, type: l.partyType },
          isCash: false,
        });
        continue;
      }
      const account = accounts.get(l.accountId ?? '');
      if (!account) throw new BadRequestException('Choose a ledger on every line');
      if (!account.allowPosting || !account.isActive) {
        throw new BadRequestException(`${account.accountName} does not accept postings`);
      }
      lines.push({ ...l, accountId: account.id, party: null, isCash: cash.has(account.id) });
    }
    const problem = voucherProblem(dto.voucherType, lines);
    if (problem) throw new BadRequestException(problem);
    return lines;
  }

  private async createPayment(
    dto: CreateVoucherDto,
    lines: CheckedLine[],
    postDated: boolean,
  ): Promise<SavedVoucher> {
    const party = lines.find((l) => l.party)!;
    const cash = lines.find((l) => l.isCash)!;
    const bank = await this.dataSource
      .getRepository(BankAccount)
      .findOne({ where: { glAccountId: cash.accountId } });
    const account = await this.dataSource
      .getRepository(ChartOfAccounts)
      .findOne({ where: { id: cash.accountId } });
    const inCash = !bank && /\bcash\b/i.test(account?.accountName ?? '');
    const amount = round2(party.debit + party.credit);
    const bills = party.bills ?? [];
    if (round2(bills.reduce((s, b) => s + b.amount, 0)) > amount) {
      throw new BadRequestException('The bills add up to more than the voucher');
    }
    const created = await this.payments.create({
      paymentType: dto.voucherType === 'Receipt' ? PaymentType.RECEIPT : PaymentType.PAYMENT,
      paymentDate: dto.date,
      partyId: party.party!.id,
      partyName: party.party!.name,
      partyType: party.party!.type,
      paymentMethod: inCash
        ? PaymentMethod.CASH
        : dto.chequeNumber
          ? PaymentMethod.CHEQUE
          : PaymentMethod.BANK_TRANSFER,
      amount,
      // Bills are listed and settled at their worth in the company's currency.
      currency: companyCurrency(),
      exchangeRate: 1,
      bankAccountId: bank?.id,
      bankName: bank?.bankName,
      chequeNumber: dto.chequeNumber || undefined,
      chequeDate: dto.chequeDate || undefined,
      referenceNumber: dto.reference || undefined,
      description: dto.narration,
      invoiceAllocations: bills.map((b) => ({
        invoiceId: b.invoiceId,
        invoiceNumber: b.invoiceNumber,
        invoiceAmount: b.invoiceAmount,
        allocatedAmount: round2(b.amount),
      })),
    });
    await this.dataSource.getRepository(Payment).update(
      { id: created.id },
      {
        isPostDated: postDated,
        createdBy: this.actor(),
        ...(bank ? {} : { ledgerAccountId: cash.accountId }),
      },
    );
    if (selfApprovalAllowed()) return this.approve(created.id);
    return this.savedPayment(created.id);
  }

  private async createJournal(
    dto: CreateVoucherDto,
    lines: CheckedLine[],
    regular: boolean,
  ): Promise<SavedVoucher> {
    const id = await this.dataSource.transaction(async (manager: EntityManager) => {
      const total = round2(lines.reduce((s, l) => s + l.debit, 0));
      const period = await periodForDate(manager, dto.date);
      const entry = await manager.save(
        manager.create(JournalEntry, {
          journalNumber: await nextSequentialNumber(manager, JournalEntry, 'journalNumber', {
            prefix: `${VOUCHER_PREFIX[dto.voucherType]}-${dto.date.slice(0, 4)}-`,
            width: 6,
          }),
          journalType: JournalType.STANDARD,
          voucherType: dto.voucherType,
          voucherNature: dto.nature,
          periodId: period.id,
          journalDate: dto.date as unknown as Date,
          postingDate: dto.date as unknown as Date,
          description: dto.narration,
          referenceNumber: dto.reference || undefined,
          chequeNumber: dto.chequeNumber || null,
          chequeDate: (dto.chequeDate || null) as unknown as Date,
          status: JournalStatus.DRAFT,
          totalDebit: total,
          totalCredit: total,
          isBalanced: true,
          createdBy: this.actor(),
        }),
      );
      await manager.save(
        lines.map((l, i) =>
          manager.create(JournalEntryLine, {
            journalEntryId: entry.id,
            lineNumber: i + 1,
            accountId: l.accountId,
            description: l.narration || dto.narration,
            debitAmount: l.debit,
            creditAmount: l.credit,
            costCenter: l.costCenter || undefined,
            partyId: l.party?.id,
            partyName: l.party?.name,
            partyType: l.party?.type,
          }),
        ),
      );
      return entry.id;
    });
    if (!regular) return this.savedJournal(id);
    return this.submitOrPost(id);
  }

  private async submitOrPost(id: string): Promise<SavedVoucher> {
    await this.journals.submit(id);
    if (selfApprovalAllowed()) return this.approve(id);
    return this.savedJournal(id);
  }

  private actor(): string {
    return TenantContext.current()?.username ?? 'system';
  }

  private async savedJournal(id: string): Promise<SavedVoucher> {
    const j = await this.dataSource.getRepository(JournalEntry).findOneOrFail({ where: { id } });
    const inBooks = j.status === JournalStatus.POSTED;
    return {
      id,
      kind: 'journal',
      voucherNumber: j.journalNumber,
      voucherType: voucherTypeOf(j),
      status: j.status,
      inBooks,
      message: this.message(inBooks, j.status === JournalStatus.APPROVED, j.voucherNature),
    };
  }

  private async savedPayment(id: string): Promise<SavedVoucher> {
    const p = await this.dataSource.getRepository(Payment).findOneOrFail({ where: { id } });
    return {
      id,
      kind: 'payment',
      voucherNumber: p.paymentNumber,
      voucherType: p.paymentType === PaymentType.RECEIPT ? 'Receipt' : 'Payment',
      status: p.status,
      inBooks: p.isPosted,
      message: this.message(
        p.isPosted,
        p.status === PaymentStatus.APPROVED,
        p.isPostDated ? 'Post-dated' : 'Regular',
      ),
    };
  }

  private message(inBooks: boolean, approved: boolean, nature: string): string {
    if (inBooks) return 'Entered in the books';
    if (nature === 'Optional' || nature === 'Memorandum') {
      return `Kept as ${nature.toLowerCase()}, outside the books`;
    }
    if (approved) return 'Approved; it enters the books on its date';
    return 'Saved; it enters the books when another user approves it';
  }
}
