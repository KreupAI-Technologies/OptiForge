import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { advisoryTransactionLock, nextSequentialNumber } from '../../../common/numbering';
import { companyCurrency } from '../../../common/tenancy';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Vendor, VendorStatus } from '../../core/entities/vendor.entity';
import { CrmCustomer } from '../../crm/entities/crm-customer.entity';
import { COUNTED, dayText } from '../books/books.service';
import { VoucherService, voucherProblem } from '../books/voucher.service';
import { ENTRY_VOUCHER_TYPES, EntryVoucherType, voucherTypeOf } from '../books/voucher-types';
import {
  AccountSubType,
  AccountType,
  BalanceType,
  ChartOfAccounts,
} from '../entities/chart-of-accounts.entity';
import { FinancialPeriod, PeriodStatus, PeriodType } from '../entities/financial-period.entity';
import { GeneralLedger, TransactionType } from '../entities/general-ledger.entity';
import { JournalEntry, JournalEntryLine, JournalStatus } from '../entities/journal-entry.entity';
import { LedgerPostingService, PostingLine } from '../posting/ledger-posting.service';
import { PostingAccountsService } from '../posting/posting-accounts.service';
import { PostingKey } from '../posting/posting-keys';
import { round2 } from '../services/financial-statements';
import { FinancialStatementsService, RangeQuery } from '../services/financial-statements.service';
import {
  PROFIT_AND_LOSS,
  TALLY_GROUPS,
  groupForAccount,
  nameKey,
  rootGroup,
  voucherTypeNamed,
} from './tally-groups';
import { TallyLedgerLink } from './tally-ledger-link.entity';
import {
  OWN_KEY,
  TallyFile,
  TallyLedger,
  TallyVoucher,
  isBalanced,
  mastersXml,
  parseTally,
  sourceIdOf,
  vouchersXml,
} from './tally-xml';

const SOURCE = 'Tally';
const OPENING_SOURCE = 'Tally Opening';
/** One request posts this many vouchers at most; the screen asks again until none are left. */
const BATCH = 200;
const BATCH_MS = 40_000;
const MAX_LISTED = 200;
const MAX_EXPORT = 10_000;

type Kind = TallyLedgerLink['kind'];

export interface ImportOptions {
  /** Day the opening balances stand on; the start of the financial year when left out. */
  openingDate?: string;
  /** Tally ledger name to the account chosen for it; without one a new account is made. */
  accounts?: Record<string, string>;
}

export interface LedgerPlan {
  name: string;
  group: string;
  kind: Kind;
  /** linked = known from an earlier file, matched = found by name, new = will be created. */
  action: 'linked' | 'matched' | 'new';
  targetId: string | null;
  targetName: string;
  opening: number;
  /** Why the opening balance will be left out, or null. */
  openingNote: string | null;
}

interface VoucherPlan {
  ready: (TallyVoucher & { as: Exclude<ReturnType<typeof voucherTypeNamed>, null> })[];
  already: number;
  skipped: Map<string, number>;
  problems: { voucher: string; reason: string }[];
}

interface Known {
  links: Map<string, TallyLedgerLink>;
  accounts: ChartOfAccounts[];
  Customer: Map<string, { name: string }>;
  Vendor: Map<string, { name: string }>;
}

const today = () => new Date().toISOString().slice(0, 10);
const voucherName = (v: TallyVoucher) =>
  [v.type || 'Voucher', v.number, v.date && `of ${v.date}`].filter(Boolean).join(' ');

/**
 * Moves ledgers, opening balances and vouchers between Tally and these books as
 * Tally's own XML. A file can be sent again: ledgers are remembered by name and
 * vouchers by Tally's id, so nothing is entered twice.
 */
@Injectable()
export class TallyService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly statements: FinancialStatementsService,
    private readonly posting: LedgerPostingService,
    private readonly postingAccounts: PostingAccountsService,
    private readonly vouchers: VoucherService,
  ) {}

  /** What a file holds and what importing it would do. Writes nothing. */
  async preview(buffer: Buffer, options: ImportOptions) {
    const file = this.read(buffer);
    const known = await this.known();
    const ledgers = this.planLedgers(file, known, options);
    const plan = await this.planVouchers(file, known, ledgers);
    const dates = file.vouchers
      .map((v) => v.date)
      .filter(Boolean)
      .sort();
    const byType = new Map<string, { count: number; amount: number }>();
    for (const v of plan.ready) {
      const t = byType.get(v.as) ?? { count: 0, amount: 0 };
      t.count++;
      t.amount = round2(t.amount + v.lines.reduce((s, l) => s + l.debit, 0));
      byType.set(v.as, t);
    }
    const openings = ledgers.filter((l) => l.opening && !l.openingNote);
    return {
      currency: companyCurrency(),
      openingDate: options.openingDate ?? (await this.defaultOpeningDate(dates[0])),
      from: dates[0] ?? null,
      to: dates[dates.length - 1] ?? null,
      ledgers,
      openingDifference: round2(openings.reduce((s, l) => s + l.opening, 0)),
      vouchers: {
        found: file.vouchers.length,
        ready: plan.ready.length,
        already: plan.already,
        byType: [...byType].map(([voucherType, t]) => ({ voucherType, ...t })),
        skipped: [...plan.skipped].map(([reason, count]) => ({ reason, count })),
        problemCount: plan.problems.length,
        problems: plan.problems.slice(0, MAX_LISTED),
      },
    };
  }

  /**
   * Enters the ledgers, then the opening balances, then up to one batch of
   * vouchers. Call again with the same file while `remaining` is above zero.
   */
  async import(buffer: Buffer, options: ImportOptions) {
    const file = this.read(buffer);
    const dates = file.vouchers
      .map((v) => v.date)
      .filter(Boolean)
      .sort();
    const openingDate = options.openingDate ?? (await this.defaultOpeningDate(dates[0]));
    const masters = await this.dataSource.transaction((m) =>
      this.enterLedgers(m, file, options, openingDate),
    );
    const known = await this.known();
    const plan = await this.planVouchers(file, known, this.planLedgers(file, known, {}));
    const started = Date.now();
    const failed: { voucher: string; reason: string }[] = [];
    let posted = 0;
    let tried = 0;
    for (const v of plan.ready) {
      if (tried >= BATCH || Date.now() - started > BATCH_MS) break;
      tried++;
      try {
        await this.dataSource.transaction((m) => this.postVoucher(m, v, known));
        posted++;
      } catch (e) {
        failed.push({ voucher: voucherName(v), reason: (e as Error).message });
      }
    }
    return {
      ...masters,
      posted,
      failed,
      /** Vouchers not tried yet. Refused ones are not counted, so the caller always gets to zero. */
      remaining: plan.ready.length - tried,
    };
  }

  // -------------------------------------------------------------------------
  // Reading

  private read(buffer: Buffer): TallyFile {
    let file: TallyFile;
    try {
      file = parseTally(buffer);
    } catch (e) {
      throw new BadRequestException(
        `This is not an XML file from Tally: ${(e as Error).message.slice(0, 200)}`,
      );
    }
    if (!file.ledgers.length && !file.vouchers.length) {
      throw new BadRequestException(
        'No ledgers or vouchers in this file. In Tally, export Masters or the Day Book as XML (Data Interchange).',
      );
    }
    return file;
  }

  private async defaultOpeningDate(firstVoucher?: string): Promise<string> {
    return (await this.statements.range({ endDate: firstVoucher ?? today() })).from;
  }

  private async known(manager: EntityManager = this.dataSource.manager): Promise<Known> {
    return {
      links: new Map((await manager.find(TallyLedgerLink)).map((l) => [l.nameKey, l])),
      accounts: await manager.find(ChartOfAccounts, { order: { accountCode: 'ASC' } }),
      Customer: await this.vouchers.parties('Customer'),
      Vendor: await this.vouchers.parties('Vendor'),
    };
  }

  private planLedgers(file: TallyFile, known: Known, options: ImportOptions): LedgerPlan[] {
    const byName = new Map<string, ChartOfAccounts>();
    for (const a of known.accounts) {
      const k = nameKey(a.accountName);
      if (a.allowPosting && a.isActive && !byName.has(k)) byName.set(k, a);
    }
    const byId = new Map(known.accounts.map((a) => [a.id, a]));
    const parties = {
      Customer: new Map([...known.Customer].map(([id, p]) => [nameKey(p.name), id])),
      Vendor: new Map([...known.Vendor].map(([id, p]) => [nameKey(p.name), id])),
    };
    const chosen = new Map(
      Object.entries(options.accounts ?? {}).map(([name, id]) => [nameKey(name), id]),
    );
    const seen = new Set<string>();
    const plans: LedgerPlan[] = [];
    for (const l of file.ledgers) {
      const k = nameKey(l.name);
      if (seen.has(k)) continue;
      seen.add(k);
      const root = rootGroup(l.group, file.groups);
      const party = root ? TALLY_GROUPS[root].party : undefined;
      const link = known.links.get(k);
      let kind: Kind = party ?? 'account';
      let action: LedgerPlan['action'] = 'new';
      let targetId: string | null = null;
      if (link) {
        kind = link.kind;
        action = 'linked';
        targetId = link.targetId;
      } else if (party) {
        targetId = parties[party].get(k) ?? null;
      } else {
        const pick = chosen.get(k);
        if (pick && pick !== 'new') {
          const account = byId.get(pick);
          if (!account?.allowPosting || !account.isActive) {
            throw new BadRequestException(`Choose an account that accepts postings for ${l.name}`);
          }
          targetId = pick;
        } else if (!pick) {
          targetId = (byName.get(k) ?? this.builtIn(k, byName))?.id ?? null;
        }
      }
      if (targetId && !link) action = 'matched';
      const account = kind === 'account' && targetId ? byId.get(targetId) : undefined;
      let openingNote: string | null = null;
      if (l.opening) {
        if (link?.openingEntered) openingNote = 'Entered by an earlier file';
        else if (account && Number(account.openingBalance)) {
          openingNote = 'This account already has an opening balance here';
        }
      }
      plans.push({
        name: l.name,
        group: l.group,
        kind,
        action,
        targetId,
        targetName:
          (kind === 'account'
            ? account && `${account.accountCode} ${account.accountName}`
            : targetId && known[kind].get(targetId)?.name) || l.name,
        opening: l.opening,
        openingNote,
      });
    }
    return plans;
  }

  /** The two ledgers every Tally company is born with. */
  private builtIn(k: string, byName: Map<string, ChartOfAccounts>) {
    if (k === 'cash') return byName.get('cash in hand');
    if (k === nameKey(PROFIT_AND_LOSS)) return byName.get('retained earnings');
    return undefined;
  }

  /** Sorts a file's vouchers into what can be entered, what Tally keeps out of its books, and what is wrong. */
  private async planVouchers(
    file: TallyFile,
    known: Known,
    ledgers: LedgerPlan[],
  ): Promise<VoucherPlan> {
    const plan: VoucherPlan = { ready: [], already: 0, skipped: new Map(), problems: [] };
    const skip = (reason: string) => plan.skipped.set(reason, (plan.skipped.get(reason) ?? 0) + 1);
    const names = new Set([...known.links.keys(), ...ledgers.map((l) => nameKey(l.name))]);
    const posted = await this.postedIds(file.vouchers.map((v) => sourceIdOf(v.key)));
    const periods = await this.dataSource.getRepository(FinancialPeriod).find();
    const now = today();
    const seen = new Set<string>();
    for (const v of file.vouchers) {
      const as = voucherTypeNamed(v.type, file.voucherTypes);
      if (v.cancelled) skip('Cancelled in Tally');
      else if (v.optional) skip('Optional in Tally, so not in its books');
      else if (!as) skip(`${v.type}: not an accounting voucher`);
      else if (v.key.startsWith(OWN_KEY)) skip('Came from these books');
      else if (posted.has(sourceIdOf(v.key)) || seen.has(v.key)) plan.already++;
      else if (v.date > now) skip('Dated after today');
      else {
        const problem = this.problemWith(v, names, periods);
        if (problem) plan.problems.push({ voucher: voucherName(v), reason: problem });
        else plan.ready.push({ ...v, as });
      }
      seen.add(v.key);
    }
    plan.ready.sort((a, b) => a.date.localeCompare(b.date));
    return plan;
  }

  private problemWith(
    v: TallyVoucher,
    names: Set<string>,
    periods: FinancialPeriod[],
  ): string | null {
    if (!v.date) return 'The date cannot be read';
    if (v.lines.length < 2) return 'It has fewer than two ledger lines';
    if (!isBalanced(v.lines)) return 'Its debits and credits are not equal';
    const missing = v.lines.find((l) => !names.has(nameKey(l.ledger)));
    if (missing) {
      return `The ledger "${missing.ledger}" is not known here; import the Masters file first`;
    }
    const covering = periods.filter(
      (p) => dayText(p.startDate) <= v.date && dayText(p.endDate) >= v.date,
    );
    const period = covering.find((p) => p.periodType === PeriodType.MONTH) ?? covering[0];
    if (!period) return `No accounting period covers ${v.date}; set up that financial year first`;
    if (period.status !== PeriodStatus.OPEN) {
      return `Accounting period ${period.periodName} is ${period.status.toLowerCase()}`;
    }
    return null;
  }

  private async postedIds(ids: string[]): Promise<Set<string>> {
    const out = new Set<string>();
    for (let i = 0; i < ids.length; i += 1000) {
      const rows = await this.dataSource.getRepository(JournalEntry).find({
        select: ['id', 'sourceId'],
        where: { sourceType: SOURCE, sourceId: In(ids.slice(i, i + 1000)) },
      });
      for (const r of rows) out.add(r.sourceId as string);
    }
    return out;
  }

  // -------------------------------------------------------------------------
  // Entering

  private async enterLedgers(
    manager: EntityManager,
    file: TallyFile,
    options: ImportOptions,
    openingDate: string,
  ) {
    // Two people sending the same file must not both create its ledgers.
    await advisoryTransactionLock(manager, `tally-import:${TenantContext.companyId() ?? ''}`);
    const known = await this.known(manager);
    const plans = this.planLedgers(file, known, options);
    const source = new Map(file.ledgers.map((l) => [nameKey(l.name), l]));
    const actor = TenantContext.current()?.username ?? 'system';
    const openings: PostingLine[] = [];
    const entered: TallyLedgerLink[] = [];
    let created = 0;
    for (const p of plans) {
      const ledger = source.get(nameKey(p.name))!;
      let targetId = p.targetId;
      if (!targetId) {
        targetId = await this.createTarget(manager, p.kind, ledger, file, known, actor);
        created++;
      }
      const link =
        known.links.get(nameKey(p.name)) ??
        (await manager.save(
          manager.create(TallyLedgerLink, {
            nameKey: nameKey(p.name),
            tallyName: p.name,
            kind: p.kind,
            targetId,
          }),
        ));
      if (p.opening && !p.openingNote) {
        openings.push({
          ...this.target(link, p.targetName),
          debit: p.opening > 0 ? p.opening : 0,
          credit: p.opening < 0 ? -p.opening : 0,
          description: `Opening balance of ${p.name}`,
        });
        entered.push(link);
      }
    }
    if (openings.length) {
      const difference = round2(openings.reduce((s, l) => s + (l.debit ?? 0) - (l.credit ?? 0), 0));
      if (difference) {
        openings.push({
          key: PostingKey.OPENING_BALANCE,
          debit: difference < 0 ? -difference : 0,
          credit: difference > 0 ? difference : 0,
          description: 'Difference in opening balances',
        });
      }
      await this.posting.post(manager, {
        sourceType: OPENING_SOURCE,
        sourceId: entered[0].id,
        reference: 'Opening balances',
        date: new Date(openingDate),
        description: 'Opening balances from Tally',
        transactionType: TransactionType.JOURNAL_ENTRY,
        voucherType: 'Journal',
        lines: openings,
        postedBy: actor,
      });
      await manager.update(
        TallyLedgerLink,
        { id: In(entered.map((l) => l.id)) },
        { openingEntered: true },
      );
    }
    return { ledgers: plans.length, created, openings: entered.length };
  }

  private async createTarget(
    manager: EntityManager,
    kind: Kind,
    ledger: TallyLedger,
    file: TallyFile,
    known: Known,
    actor: string,
  ): Promise<string> {
    if (kind === 'Customer') {
      const c = await manager.save(
        manager.create(CrmCustomer, {
          customerName: ledger.name,
          email: ledger.email,
          phone: ledger.phone,
        }),
      );
      return c.id;
    }
    if (kind === 'Vendor') {
      const v = await manager.save(
        manager.create(Vendor, {
          vendorCode: await nextSequentialNumber(manager, Vendor, 'vendorCode', {
            prefix: 'TLY-',
            width: 5,
          }),
          vendorName: ledger.name,
          status: VendorStatus.ACTIVE,
          currency: companyCurrency(),
          gstNumber: ledger.gstin,
          email: ledger.email,
          phone: ledger.phone,
        }),
      );
      return v.id;
    }
    const root = rootGroup(ledger.group, file.groups);
    // A ledger whose group the file doesn't explain waits in Suspense, like in Tally.
    const target = TALLY_GROUPS[root ?? 'suspense a/c'];
    const parent = known.accounts.find(
      (a) => a.accountCode === target.parentCode && a.accountType === target.type,
    );
    const debit = target.type === AccountType.ASSET || target.type === AccountType.EXPENSE;
    const account = await manager.save(
      manager.create(ChartOfAccounts, {
        accountCode: await nextSequentialNumber(manager, ChartOfAccounts, 'accountCode', {
          prefix: 'TLY-',
          width: 5,
        }),
        accountName: ledger.name,
        accountType: target.type,
        accountSubType: target.subType,
        normalBalance: debit ? BalanceType.DEBIT : BalanceType.CREDIT,
        description: `From Tally, group ${ledger.group || 'not given'}`,
        parentAccountId: parent?.id,
        level: parent ? Number(parent.level) + 1 : 0,
        currency: companyCurrency(),
        createdBy: actor,
      }),
    );
    return account.id;
  }

  /** Where a linked ledger's money goes: its account, or the control account in the party's name. */
  private target(link: TallyLedgerLink, name: string): PostingLine {
    if (link.kind === 'account') return { accountId: link.targetId };
    return {
      key: link.kind === 'Customer' ? PostingKey.ACCOUNTS_RECEIVABLE : PostingKey.ACCOUNTS_PAYABLE,
      partyId: link.targetId,
      partyName: name,
      partyType: link.kind,
    };
  }

  private async postVoucher(manager: EntityManager, v: VoucherPlan['ready'][number], known: Known) {
    const kinds: Partial<Record<typeof v.as, TransactionType>> = {
      Payment: TransactionType.PAYMENT,
      Receipt: TransactionType.RECEIPT,
      Sales: TransactionType.INVOICE,
      Purchase: TransactionType.INVOICE,
      Payroll: TransactionType.PAYROLL,
    };
    await this.posting.post(manager, {
      sourceType: SOURCE,
      sourceId: sourceIdOf(v.key),
      reference: (v.reference || v.number || v.type).slice(0, 100),
      date: new Date(v.date),
      description: v.narration || `${v.type} ${v.number}`.trim(),
      transactionType: kinds[v.as] ?? TransactionType.JOURNAL_ENTRY,
      voucherType: v.as,
      lines: v.lines.map((l) => {
        const link = known.links.get(nameKey(l.ledger))!;
        const name = link.kind === 'account' ? '' : known[link.kind].get(link.targetId)?.name;
        return {
          ...this.target(link, name || link.tallyName),
          debit: l.debit,
          credit: l.credit,
        };
      }),
      postedBy: TenantContext.current()?.username ?? 'system',
    });
  }

  // -------------------------------------------------------------------------
  // Sending to Tally

  /**
   * Ledgers with their balances at the start of the period. Income and expense
   * of earlier periods sit in Tally's Profit & Loss A/c, as they do there after
   * a year is closed.
   */
  async exportMasters(q: RangeQuery): Promise<string> {
    const { from, to } = await this.statements.range(q);
    const names = await this.exportNames(from, to);
    const tb = await this.statements.trialBalance({ startDate: from, endDate: to });
    const ledgers: TallyLedger[] = [];
    let earlierProfit = 0;
    for (const r of tb.data) {
      let opening = r.openingBalance;
      const a = names.account(r.accountId);
      if (a.type === AccountType.INCOME || a.type === AccountType.EXPENSE) {
        earlierProfit = round2(earlierProfit + opening);
        opening = 0;
      }
      if (a.control) {
        // What is owed goes out party by party; only lines without one stay here.
        const own = names.parties.filter((p) => p.accountId === r.accountId);
        opening = round2(opening - own.reduce((s, p) => s + p.opening, 0));
      }
      ledgers.push({ name: a.name, group: a.group, opening });
    }
    for (const p of names.partyLedgers) {
      ledgers.push({
        name: p.name,
        group: p.type === 'Customer' ? 'Sundry Debtors' : 'Sundry Creditors',
        opening: p.opening,
      });
    }
    if (earlierProfit) ledgers.push({ name: PROFIT_AND_LOSS, group: '', opening: earlierProfit });
    return mastersXml(ledgers);
  }

  /** Every voucher in the books between two dates. */
  async exportVouchers(q: RangeQuery): Promise<string> {
    const { from, to } = await this.statements.range(q);
    const journals = await this.dataSource
      .getRepository(JournalEntry)
      .createQueryBuilder('j')
      .where('j.status IN (:...statuses)', {
        statuses: [JournalStatus.POSTED, JournalStatus.REVERSED],
      })
      .andWhere('j.isTemplate IS NOT TRUE')
      .andWhere('j.postingDate >= :from AND j.postingDate <= :to', { from, to })
      .orderBy('j.postingDate', 'ASC')
      .addOrderBy('j.journalNumber', 'ASC')
      .take(MAX_EXPORT + 1)
      .getMany();
    if (journals.length > MAX_EXPORT) {
      throw new BadRequestException(
        `More than ${MAX_EXPORT} vouchers in this period; choose a shorter one`,
      );
    }
    const names = await this.exportNames(from, to);
    const lines = new Map<string, JournalEntryLine[]>();
    for (let i = 0; i < journals.length; i += 1000) {
      const rows = await this.dataSource.getRepository(JournalEntryLine).find({
        where: { journalEntryId: In(journals.slice(i, i + 1000).map((j) => j.id)) },
        order: { lineNumber: 'ASC' },
      });
      for (const l of rows) {
        const own = lines.get(l.journalEntryId);
        if (own) own.push(l);
        else lines.set(l.journalEntryId, [l]);
      }
    }
    return vouchersXml(
      journals.map((j) => {
        const own = (lines.get(j.id) ?? []).map((l) => {
          const account = names.account(l.accountId);
          const party = account.control && l.partyId ? names.party(account.control, l.partyId) : '';
          return {
            ledger: party || account.name,
            isParty: !!party,
            isCash: account.isCash,
            debit: round2(Number(l.debitAmount)),
            credit: round2(Number(l.creditAmount)),
          };
        });
        return {
          key: `${OWN_KEY}${j.id}`,
          type: this.tallyType(voucherTypeOf(j), own),
          number: j.journalNumber,
          date: dayText(j.postingDate),
          narration: j.description,
          reference: j.chequeNumber || j.referenceNumber || '',
          lines: own,
        };
      }),
    );
  }

  /** Tally only takes cash and bank in a contra, payment or receipt, so the type follows the lines. */
  private tallyType(
    type: string,
    lines: { debit: number; credit: number; isCash: boolean }[],
  ): string {
    if (['Sales', 'Purchase', 'Credit Note', 'Debit Note'].includes(type)) return type;
    const fits = (t: EntryVoucherType) => voucherProblem(t, lines) === null;
    if (fits(type as EntryVoucherType) && ENTRY_VOUCHER_TYPES.some((t) => t === type)) return type;
    return ENTRY_VOUCHER_TYPES.find(fits) ?? 'Journal';
  }

  /** One Tally name for every account and party: Tally allows no two ledgers of the same name. */
  private async exportNames(from: string, to: string) {
    const [accounts, links] = await Promise.all([
      this.statements.accounts(),
      this.dataSource.getRepository(TallyLedgerLink).find(),
    ]);
    const cash = await this.statements.cashAccountIds(accounts);
    const receivable = await this.statements.postingAccountIds([PostingKey.ACCOUNTS_RECEIVABLE]);
    const payable = await this.statements.postingAccountIds([PostingKey.ACCOUNTS_PAYABLE]);
    const control = (id: string) =>
      receivable.has(id)
        ? ('Customer' as const)
        : payable.has(id)
          ? ('Vendor' as const)
          : undefined;
    const taken = new Set([nameKey(PROFIT_AND_LOSS)]);
    const unique = (name: string, extra: string) => {
      let out = name.trim() || extra;
      for (let i = 1; taken.has(nameKey(out)); i++) {
        out = `${name} (${i === 1 ? extra : `${extra} ${i}`})`;
      }
      taken.add(nameKey(out));
      return out;
    };
    // A ledger that came from Tally goes back under the name it has there.
    const fromTally = new Map<string, string>();
    for (const l of links) {
      const id = `${l.kind}:${l.targetId}`;
      if (!fromTally.has(id) && l.nameKey !== nameKey(PROFIT_AND_LOSS)) {
        fromTally.set(id, l.tallyName);
      }
    }
    const byId = new Map(
      accounts.map((a) => [
        a.id,
        {
          name: unique(fromTally.get(`account:${a.id}`) ?? a.name, a.code),
          type: a.type,
          control: control(a.id),
          isCash: cash.has(a.id),
          group: groupForAccount({
            name: a.name,
            subType: a.subType as AccountSubType | null,
            isCash: cash.has(a.id),
            control: control(a.id),
          }),
        },
      ]),
    );
    const ids = [...receivable, ...payable];
    const rows = ids.length
      ? await this.dataSource
          .getRepository(GeneralLedger)
          .createQueryBuilder('g')
          .select('g.accountId', 'accountId')
          .addSelect('g.partyId', 'partyId')
          .addSelect('MAX(g.partyName)', 'partyName')
          .addSelect(
            'SUM(CASE WHEN g.postingDate < :from THEN g.debitAmount - g.creditAmount ELSE 0 END)',
            'opening',
          )
          .where('g.accountId IN (:...ids)', { ids })
          .andWhere("COALESCE(g.partyId, '') <> ''")
          .andWhere('g.status IN (:...statuses)', { statuses: COUNTED })
          .andWhere('g.postingDate <= :to')
          .setParameters({ from, to })
          .groupBy('g.accountId')
          .addGroupBy('g.partyId')
          .orderBy('MAX(g.partyName)', 'ASC')
          .getRawMany<{
            accountId: string;
            partyId: string;
            partyName: string | null;
            opening: string;
          }>()
      : [];
    const parties = rows.map((r) => ({ ...r, opening: round2(Number(r.opening)) }));
    const partyLedgers = new Map<
      string,
      { name: string; type: 'Customer' | 'Vendor'; opening: number }
    >();
    for (const p of parties) {
      const type = control(p.accountId)!;
      const id = `${type}:${p.partyId}`;
      const own = partyLedgers.get(id);
      if (own) own.opening = round2(own.opening + p.opening);
      else {
        partyLedgers.set(id, {
          name: unique(
            fromTally.get(id) ?? p.partyName ?? p.partyId,
            type === 'Customer' ? 'Customer' : 'Supplier',
          ),
          type,
          opening: p.opening,
        });
      }
    }
    return {
      account: (id: string) => byId.get(id)!,
      party: (type: 'Customer' | 'Vendor', id: string) =>
        partyLedgers.get(`${type}:${id}`)?.name ?? '',
      parties,
      partyLedgers: [...partyLedgers.values()],
    };
  }
}
