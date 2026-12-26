import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In, Not } from 'typeorm';
import { Company } from '../../core/entities/company.entity';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { AccountType, ChartOfAccounts } from '../entities/chart-of-accounts.entity';
import { BankAccount } from '../entities/bank-account.entity';
import { Budget, BudgetLine } from '../entities/budget.entity';
import { FinancialPeriod } from '../entities/financial-period.entity';
import { EntryStatus, GeneralLedger } from '../entities/general-ledger.entity';
import { PostingAccount } from '../posting/posting-account.entity';
import { DEFAULT_POSTING_ACCOUNT_CODES, PostingKey } from '../posting/posting-keys';
import {
  LedgerAccount,
  NetByAccount,
  buildBalanceSheet,
  buildCashFlow,
  buildProfitLoss,
  buildTrialBalance,
  computeRatios,
  isCashOrBank,
  normalAmount,
  round2,
} from './financial-statements';
import { openingNet } from './ledger-balances';
import { companyCurrency } from '../../../common/tenancy';

const DAY = /^\d{4}-\d{2}-\d{2}/;
/** Reversed originals stay in, next to their reversing journals, so the pair nets to zero. */
const COUNTED = [EntryStatus.POSTED, EntryStatus.REVERSED];
const MAX_LEDGER_LINES = 5000;
/** Ledger lines posted without a cost centre. */
export const NO_COST_CENTER = '(none)';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (day: string, n: number) =>
  iso(new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000));
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;

export interface RangeQuery {
  startDate?: string;
  endDate?: string;
  periodId?: string;
}

/**
 * Profit and loss, balance sheet, trial balance, cash flow, ledger, ratios and
 * budget variance for the signed-in company, read from the posted general
 * ledger. Nothing is estimated or seeded.
 */
@Injectable()
export class FinancialStatementsService {
  constructor(private readonly dataSource: DataSource) {}

  async profitLoss(q: RangeQuery & { compareStartDate?: string; compareEndDate?: string }) {
    const { from, to } = await this.range(q);
    const compare = this.compareRange(from, to, q.compareStartDate, q.compareEndDate);
    const accounts = await this.accounts();
    const [current, previous] = await Promise.all([
      this.netByAccount({ from, to }),
      this.netByAccount(compare),
    ]);
    const pl = buildProfitLoss(accounts, current, previous);
    return {
      reportType: 'Profit & Loss Statement',
      currency: await this.currency(),
      periodStart: from,
      periodEnd: to,
      comparePeriod: { start: compare.from, end: compare.to },
      ...pl,
      // Flat totals, kept for the P&L export and the period close review.
      totalRevenue: pl.sections.revenue.total,
      totalCOGS: pl.sections.costOfGoodsSold.total,
      totalExpenses: round2(
        pl.sections.operatingExpenses.total +
          pl.sections.financialExpenses.total +
          pl.sections.otherExpenses.total -
          pl.sections.otherIncome.total,
      ),
      netProfitLoss: pl.netProfit.current,
      generatedAt: new Date(),
    };
  }

  async balanceSheet(q: { asOfDate?: string; compareAsOfDate?: string }) {
    const asOf = this.day(q.asOfDate, 'asOfDate') ?? iso(new Date());
    const compareAsOf = this.day(q.compareAsOfDate, 'compareAsOfDate') ?? addDays(asOf, -365);
    const accounts = await this.accounts();
    const [closing, previous] = await Promise.all([
      this.netByAccount({ to: asOf }),
      this.netByAccount({ to: compareAsOf }),
    ]);
    return {
      reportType: 'Balance Sheet',
      currency: await this.currency(),
      asOfDate: asOf,
      compareAsOfDate: compareAsOf,
      ...buildBalanceSheet(accounts, closing, previous),
      generatedAt: new Date(),
    };
  }

  async trialBalance(q: RangeQuery & { asOfDate?: string; includeZeroBalances?: boolean }) {
    let to = this.day(q.asOfDate, 'asOfDate') ?? this.day(q.endDate, 'endDate');
    let from = this.day(q.startDate, 'startDate');
    if (q.periodId) {
      const p = await this.period(q.periodId);
      from = p.from;
      to = p.to;
    }
    to = to ?? iso(new Date());
    from = from ?? (await this.fiscalYearStart(to));
    if (from > to) throw new BadRequestException('startDate must not be after the as-of date');
    const accounts = await this.accounts();
    const [opening, movement] = await Promise.all([
      this.netByAccount({ to: addDays(from, -1) }),
      this.movement(from, to),
    ]);
    const tb = buildTrialBalance(accounts, opening, movement, q.includeZeroBalances === true);
    const byId = new Map(accounts.map((a) => [a.id, a]));
    const parents = await this.parentCodes();
    return {
      reportType: 'Trial Balance',
      currency: await this.currency(),
      startDate: from,
      asOfDate: to,
      totals: tb.totals,
      difference: tb.difference,
      isBalanced: tb.isBalanced,
      data: tb.rows.map((r) => {
        const opening = round2(r.openingDebit - r.openingCredit);
        const closing = round2(r.closingDebit - r.closingCredit);
        return {
          ...r,
          // Signed net debit forms used by the accounting screens.
          openingBalance: opening,
          closingBalance: closing,
          debitMovement: r.periodDebit,
          creditMovement: r.periodCredit,
          normalBalance: normalAmount(byId.get(r.accountId)!, closing),
          parentCode: parents.get(r.accountId) ?? undefined,
        };
      }),
      generatedAt: new Date(),
    };
  }

  async cashFlow(q: RangeQuery) {
    const { from, to } = await this.range(q);
    const accounts = await this.accounts();
    const cashIds = await this.cashAccountIds(accounts);
    const ids = [...cashIds];
    const sumCash = (m: NetByAccount) => ids.reduce((s, id) => s + (m.get(id) ?? 0), 0);
    const [opening, closing] = await Promise.all([
      this.netByAccount({ to: addDays(from, -1) }),
      this.netByAccount({ to }),
    ]);
    const lines = ids.length ? await this.cashJournalLines(ids, from, to) : [];
    const flow = buildCashFlow(accounts, cashIds, lines, sumCash(opening), sumCash(closing));
    const byId = new Map(accounts.map((a) => [a.id, a]));
    return {
      reportType: 'Cash Flow Statement',
      method: 'direct',
      currency: await this.currency(),
      periodStart: from,
      periodEnd: to,
      cashAccounts: ids
        .map((id) => ({
          accountId: id,
          accountCode: byId.get(id)?.code ?? '',
          accountName: byId.get(id)?.name ?? '',
          opening: round2(opening.get(id) ?? 0),
          closing: round2(closing.get(id) ?? 0),
        }))
        .sort((a, b) => a.accountCode.localeCompare(b.accountCode)),
      ...flow,
      generatedAt: new Date(),
    };
  }

  async generalLedger(q: RangeQuery & { accountId?: string; costCenter?: string }) {
    const { from, to } = await this.range(q);
    const accounts = await this.accounts();
    const byId = new Map(accounts.map((a) => [a.id, a]));
    if (q.accountId && !byId.has(q.accountId)) throw new NotFoundException('Account not found');
    const opening = await this.netByAccount({ to: addDays(from, -1), costCenter: q.costCenter });

    const qb = this.dataSource
      .getRepository(GeneralLedger)
      .createQueryBuilder('g')
      .where('g.status IN (:...statuses)', { statuses: COUNTED })
      .andWhere('g.postingDate >= :from AND g.postingDate <= :to', { from, to })
      .orderBy('g.postingDate', 'ASC')
      .addOrderBy('g.createdAt', 'ASC')
      .addOrderBy('g.lineNumber', 'ASC')
      .take(MAX_LEDGER_LINES + 1);
    if (q.accountId) qb.andWhere('g.accountId = :accountId', { accountId: q.accountId });
    if (q.costCenter) {
      if (q.costCenter === NO_COST_CENTER)
        qb.andWhere("(g.costCenter IS NULL OR g.costCenter = '')");
      else qb.andWhere('g.costCenter = :costCenter', { costCenter: q.costCenter });
    }
    const rows = await qb.getMany();
    const truncated = rows.length > MAX_LEDGER_LINES;
    if (truncated) rows.pop();

    const running = new Map<string, number>();
    const entries = rows.map((g) => {
      const debit = Number(g.debitAmount);
      const credit = Number(g.creditAmount);
      const balance = round2(
        (running.get(g.accountId) ?? opening.get(g.accountId) ?? 0) + debit - credit,
      );
      running.set(g.accountId, balance);
      const a = byId.get(g.accountId);
      return {
        id: g.id,
        date: String(g.postingDate).slice(0, 10),
        accountId: g.accountId,
        accountCode: a?.code ?? '',
        accountName: a?.name ?? '',
        transactionNumber: g.transactionNumber,
        entryNumber: g.referenceNumber ?? g.transactionNumber,
        voucherNumber: g.referenceNumber ?? g.transactionNumber,
        referenceNumber: g.referenceNumber,
        referenceType: g.referenceType,
        transactionType: g.transactionType,
        journalEntryId: g.journalEntryId,
        description: g.description,
        partyName: g.partyName,
        costCenter: g.costCenter,
        department: g.department,
        project: g.project,
        debit: round2(debit),
        credit: round2(credit),
        balance: Math.abs(balance),
        balanceType: balance < 0 ? 'Cr' : 'Dr',
        runningBalance: balance,
        reconciled: g.isReconciled,
      };
    });

    const selected = q.accountId ? [q.accountId] : [...new Set(rows.map((r) => r.accountId))];
    const summary = selected.map((id) => {
      const a = byId.get(id)!;
      const own = entries.filter((e) => e.accountId === id);
      const open = round2(opening.get(id) ?? 0);
      const debit = round2(own.reduce((s, e) => s + e.debit, 0));
      const credit = round2(own.reduce((s, e) => s + e.credit, 0));
      return {
        accountId: id,
        accountCode: a.code,
        accountName: a.name,
        accountType: a.type,
        openingBalance: open,
        totalDebit: debit,
        totalCredit: credit,
        closingBalance: round2(open + debit - credit),
        transactions: own.length,
      };
    });
    return {
      reportType: 'General Ledger',
      currency: await this.currency(),
      periodStart: from,
      periodEnd: to,
      accounts: summary,
      entries,
      truncated,
      generatedAt: new Date(),
    };
  }

  async ratios(q: RangeQuery & { asOfDate?: string }) {
    const asOf = this.day(q.asOfDate, 'asOfDate') ?? this.day(q.endDate, 'endDate');
    const { from, to } = await this.range({
      ...q,
      endDate: asOf,
      startDate:
        q.startDate ??
        (q.periodId ? undefined : await this.fiscalYearStart(asOf ?? iso(new Date()))),
    });
    const accounts = await this.accounts();
    const empty: NetByAccount = new Map();
    const [closing, activity, cashIds, inventoryIds, ar, ap] = await Promise.all([
      this.netByAccount({ to }),
      this.netByAccount({ from, to }),
      this.cashAccountIds(accounts),
      this.postingAccountIds([PostingKey.INVENTORY, PostingKey.WORK_IN_PROGRESS]),
      this.postingAccountIds([PostingKey.ACCOUNTS_RECEIVABLE]),
      this.postingAccountIds([PostingKey.ACCOUNTS_PAYABLE]),
    ]);
    const bs = buildBalanceSheet(accounts, closing, empty);
    const pl = buildProfitLoss(accounts, activity, empty);
    const sum = (ids: Iterable<string>) =>
      [...ids].reduce((s, id) => s + (closing.get(id) ?? 0), 0);
    const ratios = computeRatios({
      currentAssets: bs.sections.currentAssets.total,
      currentLiabilities: bs.sections.currentLiabilities.total,
      inventory: sum(inventoryIds),
      cash: sum(cashIds),
      receivables: sum(ar),
      payables: -sum(ap),
      totalAssets: bs.totalAssets.current,
      totalLiabilities: bs.totalLiabilities.current,
      equity: bs.totalEquity.current,
      revenue: pl.sections.revenue.total,
      cogs: pl.sections.costOfGoodsSold.total,
      grossProfit: pl.grossProfit.current,
      operatingProfit: pl.operatingProfit.current,
      netProfit: pl.netProfit.current,
      financeCosts: pl.sections.financialExpenses.total,
      days: daysBetween(from, to),
    });
    return {
      reportType: 'Financial Ratios',
      periodStart: from,
      asOfDate: to,
      ...ratios,
      basis: {
        revenue: pl.sections.revenue.total,
        netProfit: pl.netProfit.current,
        totalAssets: bs.totalAssets.current,
        totalLiabilities: bs.totalLiabilities.current,
        equity: bs.totalEquity.current,
      },
      generatedAt: new Date(),
    };
  }

  /** Budget lines against what the ledger shows on the same accounts over the budget's dates. */
  async budgetVariance(q: { budgetId?: string; periodId?: string }) {
    if (!q.budgetId) throw new BadRequestException('budgetId is required');
    const budget = await this.dataSource
      .getRepository(Budget)
      .findOne({ where: { id: q.budgetId } });
    if (!budget) throw new NotFoundException('Budget not found');
    const lines = await this.dataSource
      .getRepository(BudgetLine)
      .find({ where: { budgetId: budget.id } });
    let from = String(budget.startDate).slice(0, 10);
    let to = String(budget.endDate).slice(0, 10);
    let periodName: string | null = null;
    if (q.periodId) {
      const p = await this.period(q.periodId);
      from = p.from;
      to = p.to;
      periodName = p.name;
    }
    const accounts = await this.accounts();
    const byId = new Map(accounts.map((a) => [a.id, a]));
    const actual = await this.netByAccount({ from, to });
    const rows = lines.map((l) => {
      const a = byId.get(l.accountId);
      const planned = q.periodId
        ? Number(
            (l.periodWiseBudget ?? []).find((p) => p.periodId === q.periodId)?.budgetedAmount ?? 0,
          )
        : Number(l.annualBudgetedAmount ?? 0);
      const spent = a ? round2(normalAmount(a, actual.get(a.id) ?? 0)) : 0;
      // For income lines more than budget is good; for the rest, less is.
      const favourable = a?.type === AccountType.INCOME ? spent >= planned : spent <= planned;
      return {
        accountId: l.accountId,
        accountCode: a?.code ?? l.accountCode,
        accountName: a?.name ?? l.accountName,
        accountType: a?.type ?? null,
        budgeted: round2(planned),
        actual: spent,
        variance: round2(planned - spent),
        variancePercent: planned ? round2(((spent - planned) / Math.abs(planned)) * 100) : null,
        utilization: planned ? round2((spent / planned) * 100) : null,
        favourable,
      };
    });
    const budgeted = round2(rows.reduce((s, r) => s + r.budgeted, 0));
    const spent = round2(rows.reduce((s, r) => s + r.actual, 0));
    return {
      reportType: 'Budget Variance',
      budget: {
        id: budget.id,
        code: budget.budgetCode,
        name: budget.budgetName,
        status: budget.status,
      },
      periodStart: from,
      periodEnd: to,
      periodName,
      data: rows,
      totals: {
        budgeted,
        actual: spent,
        variance: round2(budgeted - spent),
        utilization: budgeted ? round2((spent / budgeted) * 100) : null,
      },
      generatedAt: new Date(),
    };
  }

  /** Cash and bank balance today, from the ledger. */
  async cashBalance(asOf: string = iso(new Date())): Promise<number> {
    const accounts = await this.accounts();
    const ids = await this.cashAccountIds(accounts);
    const closing = await this.netByAccount({ to: asOf });
    return round2([...ids].reduce((s, id) => s + (closing.get(id) ?? 0), 0));
  }

  /**
   * Operating cash paid out over the last `days` days that was not against
   * supplier payables: salaries, rent, utilities and the like. Per day.
   */
  async otherPaymentsPerDay(days = 90): Promise<{ perDay: number; from: string; to: string }> {
    const to = iso(new Date());
    const from = addDays(to, -(days - 1));
    const [flow, ap] = await Promise.all([
      this.cashFlow({ startDate: from, endDate: to }),
      this.postingAccountIds([PostingKey.ACCOUNTS_PAYABLE, PostingKey.GRNI]),
    ]);
    const paid = flow.activities.operating.items
      .filter((i) => !i.accountId || !ap.has(i.accountId))
      .reduce((s, i) => s + i.outflow, 0);
    return { perDay: round2(paid / days), from, to };
  }

  // ---------------------------------------------------------------------------

  public day(v: string | undefined, name: string): string | undefined {
    if (v === undefined || v === null || v === '') return undefined;
    if (!DAY.test(v) || Number.isNaN(Date.parse(v.slice(0, 10)))) {
      throw new BadRequestException(`${name} must be a date (YYYY-MM-DD)`);
    }
    return v.slice(0, 10);
  }

  /** The requested range: a financial period, explicit dates, or the financial year to date. */
  public async range(q: RangeQuery): Promise<{ from: string; to: string }> {
    if (q.periodId) {
      const p = await this.period(q.periodId);
      return { from: p.from, to: p.to };
    }
    const to = this.day(q.endDate, 'endDate') ?? iso(new Date());
    const from = this.day(q.startDate, 'startDate') ?? (await this.fiscalYearStart(to));
    if (from > to) throw new BadRequestException('startDate must not be after endDate');
    return { from, to };
  }

  /** The comparison range: as given, else the same number of days just before. */
  private compareRange(from: string, to: string, cFrom?: string, cTo?: string) {
    const f = this.day(cFrom, 'compareStartDate');
    const t = this.day(cTo, 'compareEndDate');
    if (f && t) {
      if (f > t) throw new BadRequestException('compareStartDate must not be after compareEndDate');
      return { from: f, to: t };
    }
    const end = addDays(from, -1);
    return { from: addDays(end, -(daysBetween(from, to) - 1)), to: end };
  }

  private async period(id: string) {
    const p = await this.dataSource.getRepository(FinancialPeriod).findOne({ where: { id } });
    if (!p) throw new NotFoundException('Financial period not found');
    return {
      from: String(p.startDate).slice(0, 10),
      to: String(p.endDate).slice(0, 10),
      name: p.periodName ?? p.periodCode ?? null,
    };
  }

  /** First day of the financial year holding `day` (company fiscalYearStart month, April otherwise). */
  private async fiscalYearStart(day: string): Promise<string> {
    const companyId = TenantContext.companyId();
    const company = companyId
      ? await this.dataSource.getRepository(Company).findOne({ where: { id: companyId } })
      : null;
    const month = company?.fiscalYearStart ? new Date(company.fiscalYearStart).getUTCMonth() : 3;
    const y = Number(day.slice(0, 4));
    const m = Number(day.slice(5, 7)) - 1;
    const year = m >= month ? y : y - 1;
    return `${year}-${String(month + 1).padStart(2, '0')}-01`;
  }

  /** The signed-in company's name, for document headers. */
  async companyName(): Promise<string> {
    const companyId = TenantContext.companyId();
    const company = companyId
      ? await this.dataSource.getRepository(Company).findOne({ where: { id: companyId } })
      : null;
    return company?.name ?? 'ManufacturingOS';
  }

  private async currency(): Promise<string> {
    return companyCurrency();
  }

  public async accounts(): Promise<LedgerAccount[]> {
    const rows = await this.dataSource.getRepository(ChartOfAccounts).find({
      select: [
        'id',
        'accountCode',
        'accountName',
        'accountType',
        'accountSubType',
        'parentAccountId',
      ],
    });
    const names = new Map(rows.map((r) => [r.id, r.accountName]));
    return rows.map((r) => ({
      id: r.id,
      code: r.accountCode,
      name: r.accountName,
      type: r.accountType,
      subType: r.accountSubType ?? null,
      groupName: names.get(r.parentAccountId),
    }));
  }

  private async parentCodes(): Promise<Map<string, string>> {
    const rows = await this.dataSource.getRepository(ChartOfAccounts).find({
      select: ['id', 'accountCode', 'parentAccountId'],
    });
    const code = new Map(rows.map((r) => [r.id, r.accountCode]));
    const out = new Map<string, string>();
    for (const r of rows)
      if (r.parentAccountId && code.has(r.parentAccountId))
        out.set(r.id, code.get(r.parentAccountId)!);
    return out;
  }

  public async postingAccountIds(keys: PostingKey[]): Promise<Set<string>> {
    const manager = this.dataSource.manager;
    const ids = new Set<string>();
    for (const key of keys) {
      const mapped = await manager.findOne(PostingAccount, { where: { postingKey: key } });
      if (mapped) {
        ids.add(mapped.accountId);
        continue;
      }
      const acct = await manager.findOne(ChartOfAccounts, {
        where: { accountCode: DEFAULT_POSTING_ACCOUNT_CODES[key] },
      });
      if (acct) ids.add(acct.id);
    }
    return ids;
  }

  /** Bank and cash ledger accounts: the BANK posting account, every bank account's GL account, and current assets named cash or bank. */
  public async cashAccountIds(accounts: LedgerAccount[]): Promise<Set<string>> {
    const ids = await this.postingAccountIds([PostingKey.BANK]);
    const banks = await this.dataSource
      .getRepository(BankAccount)
      .find({ select: ['id', 'glAccountId'] });
    for (const b of banks) if (b.glAccountId) ids.add(b.glAccountId);
    for (const a of accounts) {
      if (isCashOrBank(a)) ids.add(a.id);
    }
    const known = new Set(accounts.map((a) => a.id));
    return new Set([...ids].filter((id) => known.has(id)));
  }

  /** Net debit per account for postings in the range (no `from` = since the beginning). */
  private async netByAccount(range: {
    from?: string;
    to: string;
    costCenter?: string;
  }): Promise<NetByAccount> {
    const qb = this.dataSource
      .getRepository(GeneralLedger)
      .createQueryBuilder('g')
      .select('g.accountId', 'accountId')
      .addSelect('COALESCE(SUM(g.debitAmount - g.creditAmount), 0)', 'net')
      .where('g.status IN (:...statuses)', { statuses: COUNTED })
      .andWhere('g.postingDate <= :to', { to: range.to });
    if (range.from) qb.andWhere('g.postingDate >= :from', { from: range.from });
    if (range.costCenter) {
      if (range.costCenter === NO_COST_CENTER)
        qb.andWhere("(g.costCenter IS NULL OR g.costCenter = '')");
      else qb.andWhere('g.costCenter = :costCenter', { costCenter: range.costCenter });
    }
    const rows = await qb.groupBy('g.accountId').getRawMany<{ accountId: string; net: string }>();
    const net: NetByAccount = new Map(rows.map((r) => [r.accountId, Number(r.net)]));
    if (!range.from && !range.costCenter) {
      // A balance starts from the account's opening balance; opening balances
      // that don't agree show as the difference in the trial balance.
      const opened = await this.dataSource.getRepository(ChartOfAccounts).find({
        where: { openingBalance: Not(0) },
        select: ['id', 'normalBalance', 'openingBalance'],
      });
      for (const a of opened) net.set(a.id, (net.get(a.id) ?? 0) + openingNet(a));
    }
    return net;
  }

  private async movement(
    from: string,
    to: string,
  ): Promise<Map<string, { debit: number; credit: number }>> {
    const rows = await this.dataSource
      .getRepository(GeneralLedger)
      .createQueryBuilder('g')
      .select('g.accountId', 'accountId')
      .addSelect('COALESCE(SUM(g.debitAmount), 0)', 'debit')
      .addSelect('COALESCE(SUM(g.creditAmount), 0)', 'credit')
      .where('g.status IN (:...statuses)', { statuses: COUNTED })
      .andWhere('g.postingDate >= :from AND g.postingDate <= :to', { from, to })
      .groupBy('g.accountId')
      .getRawMany<{ accountId: string; debit: string; credit: string }>();
    return new Map(
      rows.map((r) => [r.accountId, { debit: Number(r.debit), credit: Number(r.credit) }]),
    );
  }

  /** Every line of the journals that touched a cash account in the range. */
  private async cashJournalLines(cashIds: string[], from: string, to: string) {
    const repo = this.dataSource.getRepository(GeneralLedger);
    const touched = await repo
      .createQueryBuilder('g')
      .select('DISTINCT g.journalEntryId', 'journalEntryId')
      .where('g.accountId IN (:...ids)', { ids: cashIds })
      .andWhere('g.status IN (:...statuses)', { statuses: COUNTED })
      .andWhere('g.postingDate >= :from AND g.postingDate <= :to', { from, to })
      .andWhere('g.journalEntryId IS NOT NULL')
      .getRawMany<{ journalEntryId: string }>();
    if (!touched.length) return [];
    const lines = await repo.find({
      where: {
        journalEntryId: In(touched.map((t) => t.journalEntryId)) as any,
        status: In(COUNTED) as any,
      },
      select: ['journalEntryId', 'accountId', 'debitAmount', 'creditAmount', 'postingDate'],
    });
    return lines
      .filter((l) => {
        const d = String(l.postingDate).slice(0, 10);
        return d >= from && d <= to;
      })
      .map((l) => ({
        journalEntryId: l.journalEntryId as string,
        accountId: l.accountId,
        debit: Number(l.debitAmount),
        credit: Number(l.creditAmount),
      }));
  }
}
