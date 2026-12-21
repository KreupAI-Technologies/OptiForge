import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource, In, LessThan } from 'typeorm';
import { AccountSubType, AccountType, ChartOfAccounts } from '../entities/chart-of-accounts.entity';
import { BankAccount } from '../entities/bank-account.entity';
import { EntryStatus, GeneralLedger } from '../entities/general-ledger.entity';
import { FinancialPeriod, PeriodStatus, PeriodType } from '../entities/financial-period.entity';
import { InvoiceType } from '../entities/invoice.entity';
import { JournalEntry, JournalStatus } from '../entities/journal-entry.entity';
import { LedgerOutboxEntry, LedgerOutboxStatus } from '../posting/ledger-outbox.entity';
import { PostingAccount } from '../posting/posting-account.entity';
import { DEFAULT_POSTING_ACCOUNT_CODES, PostingKey } from '../posting/posting-keys';
import { InvoiceService } from './invoice.service';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const pct = (part: number, whole: number) => (whole ? round2((part / whole) * 100) : 0);
const ratio = (a: number, b: number) => (b ? round2(a / b) : null);
const over90 = (r: { buckets: { key: string; amount: number }[] }) =>
  r.buckets.find((b) => b.key === 'over90')?.amount ?? 0;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const COUNTED = [EntryStatus.POSTED, EntryStatus.REVERSED];

interface AccountRow {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  subType: AccountSubType | null;
}

export interface AgingSlice {
  period: string;
  amount: number;
  percentage: number;
}

export interface DashboardAlert {
  id: string;
  type: 'warning' | 'info' | 'error';
  priority: 'high' | 'medium' | 'low';
  title: string;
  message: string;
  href?: string;
}

/**
 * Finance dashboard figures, all read from the posted general ledger and open
 * invoices of the signed-in company. Nothing here is estimated or seeded.
 */
@Injectable()
export class FinanceDashboardService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly invoices: InvoiceService,
  ) {}

  async stats(opts: { from?: string; to?: string } = {}) {
    const to = opts.to || new Date().toISOString().slice(0, 10);
    const from = opts.from || `${to.slice(0, 7)}-01`;
    if (!DAY.test(from) || !DAY.test(to) || from > to) {
      throw new BadRequestException('Give the period as from <= to, both YYYY-MM-DD');
    }
    const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
    const dayBefore = new Date(Date.parse(from) - 86_400_000).toISOString().slice(0, 10);

    const accounts = await this.accounts();
    const byId = new Map(accounts.map((a) => [a.id, a]));
    const cashIds = await this.cashAccountIds(accounts);
    const inventoryId = await this.postingAccountId(PostingKey.INVENTORY);

    const closing = await this.balances({ to });
    const opening = await this.balances({ to: dayBefore });
    const activity = await this.balances({ from, to });

    // Balance sheet as of `to`. Debit-normal accounts are positive as net debit.
    let currentAssets = 0;
    let totalAssets = 0;
    let currentLiabilities = 0;
    let totalLiabilities = 0;
    let equityAccounts = 0;
    let earningsToDate = 0;
    let inventory = 0;
    for (const [id, net] of closing) {
      const a = byId.get(id);
      if (!a) continue;
      if (a.type === AccountType.ASSET) {
        totalAssets += net;
        if (a.subType === AccountSubType.CURRENT_ASSET || cashIds.has(id)) currentAssets += net;
        if (id === inventoryId) inventory += net;
      } else if (a.type === AccountType.LIABILITY) {
        totalLiabilities -= net;
        if (a.subType !== AccountSubType.LONG_TERM_LIABILITY) currentLiabilities -= net;
      } else if (a.type === AccountType.EQUITY) {
        equityAccounts -= net;
      } else {
        earningsToDate -= net; // income is credit (negative net), expense debit
      }
    }
    const equity = equityAccounts + earningsToDate;

    // Profit and loss for the period.
    const revenueBy = new Map<string, number>();
    const expenseBy = new Map<string, number>();
    let revenue = 0;
    let operatingRevenue = 0;
    let expenses = 0;
    let cogs = 0;
    let operatingExpenses = 0;
    let financialExpenses = 0;
    for (const [id, net] of activity) {
      const a = byId.get(id);
      if (!a) continue;
      if (a.type === AccountType.INCOME) {
        revenue -= net;
        if (a.subType !== AccountSubType.NON_OPERATING_INCOME) operatingRevenue -= net;
        revenueBy.set(a.name, (revenueBy.get(a.name) ?? 0) - net);
      } else if (a.type === AccountType.EXPENSE) {
        expenses += net;
        if (a.subType === AccountSubType.COST_OF_GOODS_SOLD) cogs += net;
        else if (a.subType === AccountSubType.FINANCIAL_EXPENSE) financialExpenses += net;
        else if (a.subType !== AccountSubType.OTHER_EXPENSE) operatingExpenses += net;
        const label = a.subType ?? a.name;
        expenseBy.set(label, (expenseBy.get(label) ?? 0) + net);
      }
    }
    const netProfit = revenue - expenses;
    const grossProfit = operatingRevenue - cogs;
    const operatingProfit = grossProfit - operatingExpenses;

    const sumCash = (m: Map<string, number>) =>
      [...cashIds].reduce((s, id) => s + (m.get(id) ?? 0), 0);
    const totalCash = sumCash(closing);
    const openingCash = sumCash(opening);

    const [ar, ap] = await Promise.all([
      this.invoices.getAgingReport(InvoiceType.SALES_INVOICE, to),
      this.invoices.getAgingReport(InvoiceType.PURCHASE_INVOICE, to),
    ]);

    const months = this.lastMonths(to, 12);
    const monthly = await this.monthlyByType(months[0].start, to, cashIds);
    const cashFlow = await this.cashFlow(from, to, cashIds, byId);

    return {
      from,
      to,
      lastUpdated: new Date().toISOString(),
      overview: {
        totalRevenue: round2(revenue),
        totalExpenses: round2(expenses),
        netProfit: round2(netProfit),
        profitMargin: pct(netProfit, revenue),
        totalAssets: round2(totalAssets),
        totalLiabilities: round2(totalLiabilities),
        equity: round2(equity),
        workingCapital: round2(currentAssets - currentLiabilities),
        currentRatio: ratio(currentAssets, currentLiabilities),
        quickRatio: ratio(currentAssets - inventory, currentLiabilities),
        debtToEquity: ratio(totalLiabilities, equity),
        returnOnAssets: totalAssets ? pct(netProfit, totalAssets) : null,
        returnOnEquity: equity ? pct(netProfit, equity) : null,
      },
      cashPosition: {
        totalCash: round2(totalCash),
        openingCash: round2(openingCash),
        change: openingCash ? pct(totalCash - openingCash, Math.abs(openingCash)) : null,
        accounts: [...cashIds]
          .map((id) => ({
            id,
            code: byId.get(id)?.code ?? '',
            name: byId.get(id)?.name ?? '',
            balance: round2(closing.get(id) ?? 0),
          }))
          .filter((a) => a.code),
      },
      accountsReceivable: this.agingSummary(ar, revenue, days),
      accountsPayable: this.agingSummary(ap, cogs + operatingExpenses, days),
      profitability: {
        grossProfit: round2(grossProfit),
        grossMargin: pct(grossProfit, operatingRevenue),
        operatingProfit: round2(operatingProfit),
        operatingMargin: pct(operatingProfit, operatingRevenue),
        netProfit: round2(netProfit),
        netMargin: pct(netProfit, revenue),
        financialExpenses: round2(financialExpenses),
      },
      cashFlowData: cashFlow,
      revenueByCategory: this.topSlices(revenueBy),
      expenseByCategory: this.topSlices(expenseBy),
      kpiTrends: months.map((m) => {
        const row = monthly.get(m.key) ?? { revenue: 0, expense: 0, cash: 0 };
        const profit = row.revenue - row.expense;
        return {
          month: m.label,
          revenue: round2(row.revenue),
          profit: round2(profit),
          margin: pct(profit, row.revenue),
          cashFlow: round2(row.cash),
        };
      }),
      alerts: await this.alerts(ar, ap, to),
      recentJournals: await this.recentJournals(),
    };
  }

  /** The latest posted journals, newest first. */
  private async recentJournals(take = 10) {
    const rows = await this.dataSource.getRepository(JournalEntry).find({
      where: { status: JournalStatus.POSTED },
      order: { postingDate: 'DESC', createdAt: 'DESC' } as any,
      take,
    });
    return rows.map((j) => ({
      id: j.id,
      journalNumber: j.journalNumber,
      date: String(j.postingDate).slice(0, 10),
      description: j.description,
      source: j.sourceType ?? 'Journal Entry',
      reference: j.referenceNumber,
      amount: round2(Number(j.totalDebit)),
    }));
  }

  private async accounts(): Promise<AccountRow[]> {
    const rows = await this.dataSource.getRepository(ChartOfAccounts).find({
      select: ['id', 'accountCode', 'accountName', 'accountType', 'accountSubType'],
    });
    return rows.map((r) => ({
      id: r.id,
      code: r.accountCode,
      name: r.accountName,
      type: r.accountType,
      subType: r.accountSubType ?? null,
    }));
  }

  /** The mapped (or default) account for a posting key, without creating one. */
  private async postingAccountId(key: PostingKey): Promise<string | null> {
    const manager = this.dataSource.manager;
    const mapped = await manager.findOne(PostingAccount, { where: { postingKey: key } });
    if (mapped) return mapped.accountId;
    const acct = await manager.findOne(ChartOfAccounts, {
      where: { accountCode: DEFAULT_POSTING_ACCOUNT_CODES[key] },
    });
    return acct?.id ?? null;
  }

  /** Bank and cash ledger accounts: the BANK posting account, every bank account's GL account, and current assets named cash or bank. */
  private async cashAccountIds(accounts: AccountRow[]): Promise<Set<string>> {
    const ids = new Set<string>();
    const bank = await this.postingAccountId(PostingKey.BANK);
    if (bank) ids.add(bank);
    const banks = await this.dataSource
      .getRepository(BankAccount)
      .find({ select: ['id', 'glAccountId'] });
    for (const b of banks) if (b.glAccountId) ids.add(b.glAccountId);
    for (const a of accounts) {
      if (
        a.type === AccountType.ASSET &&
        a.subType === AccountSubType.CURRENT_ASSET &&
        /\b(cash|bank)\b/i.test(a.name)
      ) {
        ids.add(a.id);
      }
    }
    const known = new Set(accounts.map((a) => a.id));
    return new Set([...ids].filter((id) => known.has(id)));
  }

  /** Net debit (debit - credit) per account, for postings in the range. */
  private async balances(range: { from?: string; to: string }): Promise<Map<string, number>> {
    const qb = this.dataSource
      .getRepository(GeneralLedger)
      .createQueryBuilder('g')
      .select('g.accountId', 'accountId')
      .addSelect('COALESCE(SUM(g.debitAmount - g.creditAmount), 0)', 'net')
      .where('g.status IN (:...statuses)', { statuses: COUNTED })
      .andWhere('g.postingDate <= :to', { to: range.to });
    if (range.from) qb.andWhere('g.postingDate >= :from', { from: range.from });
    const rows = await qb.groupBy('g.accountId').getRawMany<{ accountId: string; net: string }>();
    return new Map(rows.map((r) => [r.accountId, Number(r.net)]));
  }

  private lastMonths(to: string, count: number) {
    const end = new Date(`${to.slice(0, 7)}-01T00:00:00Z`);
    const out: { key: string; label: string; start: string }[] = [];
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - i, 1));
      const key = d.toISOString().slice(0, 7);
      out.push({
        key,
        label: `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`,
        start: `${key}-01`,
      });
    }
    return out;
  }

  private async monthlyByType(from: string, to: string, cashIds: Set<string>) {
    const rows = await this.dataSource
      .getRepository(GeneralLedger)
      .createQueryBuilder('g')
      .innerJoin(ChartOfAccounts, 'a', 'a.id = g.accountId')
      .select(`to_char(g.postingDate, 'YYYY-MM')`, 'month')
      .addSelect('g.accountId', 'accountId')
      .addSelect('a.accountType', 'type')
      .addSelect('COALESCE(SUM(g.debitAmount - g.creditAmount), 0)', 'net')
      .where('g.status IN (:...statuses)', { statuses: COUNTED })
      .andWhere('g.postingDate >= :from AND g.postingDate <= :to', { from, to })
      .groupBy('month')
      .addGroupBy('g.accountId')
      .addGroupBy('a.accountType')
      .getRawMany<{ month: string; accountId: string; type: AccountType; net: string }>();
    const out = new Map<string, { revenue: number; expense: number; cash: number }>();
    for (const r of rows) {
      const m = out.get(r.month) ?? { revenue: 0, expense: 0, cash: 0 };
      const net = Number(r.net);
      if (r.type === AccountType.INCOME) m.revenue -= net;
      else if (r.type === AccountType.EXPENSE) m.expense += net;
      if (cashIds.has(r.accountId)) m.cash += net;
      out.set(r.month, m);
    }
    return out;
  }

  /**
   * Monthly cash movement split the direct way: each journal's net cash change
   * is classed by what it was posted against (fixed assets = investing; equity
   * and long-term liabilities = financing; anything else = operating).
   */
  private async cashFlow(
    from: string,
    to: string,
    cashIds: Set<string>,
    byId: Map<string, AccountRow>,
  ) {
    if (!cashIds.size) return [];
    const ids = [...cashIds];
    const repo = this.dataSource.getRepository(GeneralLedger);
    const touched = await repo
      .createQueryBuilder('g')
      .select('DISTINCT g.journalEntryId', 'journalEntryId')
      .where('g.accountId IN (:...ids)', { ids })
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
    const journals = new Map<string, GeneralLedger[]>();
    for (const l of lines) {
      const list = journals.get(l.journalEntryId as any) ?? [];
      list.push(l);
      journals.set(l.journalEntryId as any, list);
    }
    const byMonth = new Map<string, { operating: number; investing: number; financing: number }>();
    for (const list of journals.values()) {
      let cash = 0;
      const weight = { operating: 0, investing: 0, financing: 0 };
      for (const l of list) {
        const amt = Number(l.debitAmount) - Number(l.creditAmount);
        if (cashIds.has(l.accountId)) {
          cash += amt;
          continue;
        }
        const a = byId.get(l.accountId);
        const kind =
          a?.subType === AccountSubType.FIXED_ASSET ||
          a?.subType === AccountSubType.INTANGIBLE_ASSET
            ? 'investing'
            : a?.type === AccountType.EQUITY || a?.subType === AccountSubType.LONG_TERM_LIABILITY
              ? 'financing'
              : 'operating';
        weight[kind] += Math.abs(amt);
      }
      if (!cash) continue;
      const kind = (Object.keys(weight) as (keyof typeof weight)[]).reduce(
        (best, k) => (weight[k] > weight[best] ? k : best),
        'operating',
      );
      const month = String(list[0].postingDate).slice(0, 7);
      const m = byMonth.get(month) ?? { operating: 0, investing: 0, financing: 0 };
      m[kind] += cash;
      byMonth.set(month, m);
    }
    return [...byMonth.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, m]) => ({
        month: `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(2, 4)}`,
        operating: round2(m.operating),
        investing: round2(m.investing),
        financing: round2(m.financing),
        net: round2(m.operating + m.investing + m.financing),
      }));
  }

  private agingSummary(
    report: Awaited<ReturnType<InvoiceService['getAgingReport']>>,
    flow: number,
    days: number,
  ) {
    const total = report.totalOutstanding;
    const slices: [string, number][] = report.buckets.map((b) => [
      b.key === 'current' ? 'Current' : b.label,
      b.amount,
    ]);
    return {
      total: round2(total),
      overdue: round2(report.totalOverdue),
      overduePercentage: pct(report.totalOverdue, total),
      // Days outstanding = balance / period flow x days in period.
      averageDays: flow > 0 ? Math.round((total / flow) * days) : null,
      parties: report.byParty.length,
      aging: slices.map(
        ([period, amount]) =>
          ({ period, amount: round2(amount), percentage: pct(amount, total) }) as AgingSlice,
      ),
    };
  }

  private topSlices(values: Map<string, number>, keep = 5) {
    const entries = [...values.entries()]
      .filter(([, v]) => Math.abs(v) >= 0.005)
      .sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((s, [, v]) => s + v, 0);
    const head = entries.slice(0, keep);
    const rest = entries.slice(keep).reduce((s, [, v]) => s + v, 0);
    if (rest) head.push(['Other', rest]);
    return head.map(([name, value]) => ({
      name,
      value: round2(value),
      percentage: pct(value, total),
    }));
  }

  private async alerts(
    ar: Awaited<ReturnType<InvoiceService['getAgingReport']>>,
    ap: Awaited<ReturnType<InvoiceService['getAgingReport']>>,
    to: string,
  ): Promise<DashboardAlert[]> {
    const out: DashboardAlert[] = [];
    if (ar.totalOverdue > 0) {
      out.push({
        id: 'ar-overdue',
        type: 'warning',
        priority: over90(ar) > 0 ? 'high' : 'medium',
        title: 'Overdue receivables',
        message: `${round2(ar.totalOverdue).toFixed(2)} is overdue (${pct(ar.totalOverdue, ar.totalOutstanding)}% of receivables), ${round2(over90(ar)).toFixed(2)} of it over 90 days.`,
        href: '/finance/receivables/aging',
      });
    }
    if (ap.totalOverdue > 0) {
      out.push({
        id: 'ap-overdue',
        type: 'warning',
        priority: over90(ap) > 0 ? 'high' : 'medium',
        title: 'Overdue payables',
        message: `${round2(ap.totalOverdue).toFixed(2)} owed to vendors is past due.`,
        href: '/finance/accounts-payable',
      });
    }
    const failed = await this.dataSource
      .getRepository(LedgerOutboxEntry)
      .count({ where: { status: LedgerOutboxStatus.FAILED } });
    if (failed > 0) {
      out.push({
        id: 'ledger-outbox',
        type: 'error',
        priority: 'high',
        title: 'Stock postings failed',
        message: `${failed} stock movement${failed === 1 ? '' : 's'} could not post to the ledger. Fix the cause and retry them.`,
      });
    }
    const stale = await this.dataSource.getRepository(FinancialPeriod).find({
      where: {
        status: PeriodStatus.OPEN,
        periodType: PeriodType.MONTH,
        endDate: LessThan(to as any),
      },
      order: { endDate: 'ASC' },
      take: 3,
    });
    if (stale.length) {
      out.push({
        id: 'periods-open',
        type: 'info',
        priority: 'medium',
        title: 'Periods still open',
        message: `${stale.map((p) => p.periodName).join(', ')} ended but ${stale.length === 1 ? 'is' : 'are'} still open for posting.`,
        href: '/finance/period-operations/close',
      });
    }
    return out;
  }
}
