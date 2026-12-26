import { AccountSubType, AccountType } from '../entities/chart-of-accounts.entity';

/**
 * Financial statements built from posted ledger balances. Everything here is
 * pure: the service loads per-account net debits (debit - credit) for the
 * ranges it needs and these functions lay them out.
 *
 * Signs: assets and expenses read as net debit; liabilities, equity and income
 * as net credit, so every normal balance is positive.
 */

export interface LedgerAccount {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  subType: AccountSubType | null;
  /** Heading the account is under, where it was read. */
  groupName?: string;
}

/** Cash or bank by its own name or its heading's: "HDFC 1234" under Bank Accounts is a bank. */
export const isCashOrBank = (
  a: Pick<LedgerAccount, 'type' | 'subType' | 'name' | 'groupName'>,
): boolean =>
  a.type === AccountType.ASSET &&
  a.subType === AccountSubType.CURRENT_ASSET &&
  [a.name, a.groupName ?? ''].some((n) => /\b(cash|bank)\b/i.test(n));

/** Net debit (debit - credit) per account id. */
export type NetByAccount = Map<string, number>;

export interface StatementLine {
  accountId: string;
  accountCode: string;
  accountName: string;
  amount: number;
  previousAmount: number;
  variance: number;
  variancePercent: number | null;
}

export interface StatementSection {
  key: string;
  name: string;
  items: StatementLine[];
  total: number;
  previousTotal: number;
  variance: number;
  variancePercent: number | null;
}

export interface Pair {
  current: number;
  previous: number;
}

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const changePct = (current: number, previous: number) =>
  previous ? round2(((current - previous) / Math.abs(previous)) * 100) : null;
const pctOf = (part: number, whole: number) => (whole ? round2((part / whole) * 100) : null);
const ratio = (a: number, b: number) => (b ? round2(a / b) : null);
const EPS = 0.005;

const creditNormal = (type: AccountType) =>
  type === AccountType.LIABILITY || type === AccountType.EQUITY || type === AccountType.INCOME;

/** Balance of an account in its normal direction. */
export function normalAmount(account: LedgerAccount, netDebit: number): number {
  return creditNormal(account.type) ? -netDebit : netDebit;
}

function section(
  key: string,
  name: string,
  accounts: LedgerAccount[],
  current: NetByAccount,
  previous: NetByAccount,
  extra: StatementLine[] = [],
): StatementSection {
  const items: StatementLine[] = [];
  for (const a of [...accounts].sort((x, y) => x.code.localeCompare(y.code))) {
    const amount = round2(normalAmount(a, current.get(a.id) ?? 0));
    const previousAmount = round2(normalAmount(a, previous.get(a.id) ?? 0));
    if (Math.abs(amount) < EPS && Math.abs(previousAmount) < EPS) continue;
    items.push({
      accountId: a.id,
      accountCode: a.code,
      accountName: a.name,
      amount,
      previousAmount,
      variance: round2(amount - previousAmount),
      variancePercent: changePct(amount, previousAmount),
    });
  }
  items.push(
    ...extra.filter((l) => Math.abs(l.amount) >= EPS || Math.abs(l.previousAmount) >= EPS),
  );
  const total = round2(items.reduce((s, l) => s + l.amount, 0));
  const previousTotal = round2(items.reduce((s, l) => s + l.previousAmount, 0));
  return {
    key,
    name,
    items,
    total,
    previousTotal,
    variance: round2(total - previousTotal),
    variancePercent: changePct(total, previousTotal),
  };
}

const pair = (current: number, previous: number): Pair => ({
  current: round2(current),
  previous: round2(previous),
});
const both = (s: StatementSection): Pair => pair(s.total, s.previousTotal);

/** Which profit and loss heading an income or expense account belongs under. */
export function plHeading(
  a: LedgerAccount,
):
  | 'revenue'
  | 'otherIncome'
  | 'costOfGoodsSold'
  | 'operatingExpenses'
  | 'financialExpenses'
  | 'otherExpenses'
  | null {
  if (a.type === AccountType.INCOME) {
    return a.subType === AccountSubType.NON_OPERATING_INCOME ? 'otherIncome' : 'revenue';
  }
  if (a.type !== AccountType.EXPENSE) return null;
  switch (a.subType) {
    case AccountSubType.COST_OF_GOODS_SOLD:
      return 'costOfGoodsSold';
    case AccountSubType.FINANCIAL_EXPENSE:
      return 'financialExpenses';
    case AccountSubType.OTHER_EXPENSE:
      return 'otherExpenses';
    default:
      return 'operatingExpenses';
  }
}

export function buildProfitLoss(
  accounts: LedgerAccount[],
  current: NetByAccount,
  previous: NetByAccount,
) {
  const group = (h: ReturnType<typeof plHeading>) => accounts.filter((a) => plHeading(a) === h);
  const revenue = section('revenue', 'Revenue', group('revenue'), current, previous);
  const costOfGoodsSold = section(
    'costOfGoodsSold',
    'Cost of Goods Sold',
    group('costOfGoodsSold'),
    current,
    previous,
  );
  const operatingExpenses = section(
    'operatingExpenses',
    'Operating Expenses',
    group('operatingExpenses'),
    current,
    previous,
  );
  const otherIncome = section(
    'otherIncome',
    'Other Income',
    group('otherIncome'),
    current,
    previous,
  );
  const financialExpenses = section(
    'financialExpenses',
    'Finance Costs',
    group('financialExpenses'),
    current,
    previous,
  );
  const otherExpenses = section(
    'otherExpenses',
    'Other Expenses and Tax',
    group('otherExpenses'),
    current,
    previous,
  );

  const r = both(revenue);
  const grossProfit = pair(
    r.current - costOfGoodsSold.total,
    r.previous - costOfGoodsSold.previousTotal,
  );
  const operatingProfit = pair(
    grossProfit.current - operatingExpenses.total,
    grossProfit.previous - operatingExpenses.previousTotal,
  );
  const netProfit = pair(
    operatingProfit.current + otherIncome.total - financialExpenses.total - otherExpenses.total,
    operatingProfit.previous +
      otherIncome.previousTotal -
      financialExpenses.previousTotal -
      otherExpenses.previousTotal,
  );
  const totalExpenses = pair(
    costOfGoodsSold.total + operatingExpenses.total + financialExpenses.total + otherExpenses.total,
    costOfGoodsSold.previousTotal +
      operatingExpenses.previousTotal +
      financialExpenses.previousTotal +
      otherExpenses.previousTotal,
  );
  return {
    sections: {
      revenue,
      costOfGoodsSold,
      operatingExpenses,
      otherIncome,
      financialExpenses,
      otherExpenses,
    },
    grossProfit,
    operatingProfit,
    netProfit,
    totalIncome: pair(r.current + otherIncome.total, r.previous + otherIncome.previousTotal),
    totalExpenses,
    margins: {
      gross: {
        current: pctOf(grossProfit.current, r.current),
        previous: pctOf(grossProfit.previous, r.previous),
      },
      operating: {
        current: pctOf(operatingProfit.current, r.current),
        previous: pctOf(operatingProfit.previous, r.previous),
      },
      net: {
        current: pctOf(netProfit.current, r.current),
        previous: pctOf(netProfit.previous, r.previous),
      },
    },
  };
}

/** Income less expenses (net credit) over all income and expense accounts. */
export function earnings(accounts: LedgerAccount[], net: NetByAccount): number {
  let total = 0;
  for (const a of accounts) {
    if (a.type === AccountType.INCOME || a.type === AccountType.EXPENSE)
      total -= net.get(a.id) ?? 0;
  }
  return total;
}

export const EARNINGS_LINE_ID = 'current-earnings';

/**
 * Balance sheet as at a date. Income and expense balances not yet closed to
 * reserves appear as one equity line, so the sheet balances whenever the
 * ledger does.
 */
export function buildBalanceSheet(
  accounts: LedgerAccount[],
  closing: NetByAccount,
  previousClosing: NetByAccount,
) {
  const isCurrentAsset = (a: LedgerAccount) =>
    a.type === AccountType.ASSET && (a.subType === AccountSubType.CURRENT_ASSET || !a.subType);
  const currentAssets = section(
    'currentAssets',
    'Current Assets',
    accounts.filter(isCurrentAsset),
    closing,
    previousClosing,
  );
  const nonCurrentAssets = section(
    'nonCurrentAssets',
    'Non-current Assets',
    accounts.filter((a) => a.type === AccountType.ASSET && !isCurrentAsset(a)),
    closing,
    previousClosing,
  );
  const currentLiabilities = section(
    'currentLiabilities',
    'Current Liabilities',
    accounts.filter(
      (a) => a.type === AccountType.LIABILITY && a.subType !== AccountSubType.LONG_TERM_LIABILITY,
    ),
    closing,
    previousClosing,
  );
  const nonCurrentLiabilities = section(
    'nonCurrentLiabilities',
    'Non-current Liabilities',
    accounts.filter(
      (a) => a.type === AccountType.LIABILITY && a.subType === AccountSubType.LONG_TERM_LIABILITY,
    ),
    closing,
    previousClosing,
  );
  const earned = round2(earnings(accounts, closing));
  const earnedBefore = round2(earnings(accounts, previousClosing));
  const equity = section(
    'equity',
    'Equity',
    accounts.filter((a) => a.type === AccountType.EQUITY),
    closing,
    previousClosing,
    [
      {
        accountId: EARNINGS_LINE_ID,
        accountCode: '',
        accountName: 'Profit and loss not yet closed to reserves',
        amount: earned,
        previousAmount: earnedBefore,
        variance: round2(earned - earnedBefore),
        variancePercent: changePct(earned, earnedBefore),
      },
    ],
  );
  const totalAssets = pair(
    currentAssets.total + nonCurrentAssets.total,
    currentAssets.previousTotal + nonCurrentAssets.previousTotal,
  );
  const totalLiabilities = pair(
    currentLiabilities.total + nonCurrentLiabilities.total,
    currentLiabilities.previousTotal + nonCurrentLiabilities.previousTotal,
  );
  const totalLiabilitiesAndEquity = pair(
    totalLiabilities.current + equity.total,
    totalLiabilities.previous + equity.previousTotal,
  );
  const difference = round2(totalAssets.current - totalLiabilitiesAndEquity.current);
  return {
    sections: {
      currentAssets,
      nonCurrentAssets,
      currentLiabilities,
      nonCurrentLiabilities,
      equity,
    },
    totalAssets,
    totalLiabilities,
    totalEquity: both(equity),
    totalLiabilitiesAndEquity,
    difference,
    isBalanced: Math.abs(difference) < 0.01,
  };
}

export interface TrialBalanceRow {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: AccountType;
  accountSubType: AccountSubType | null;
  openingDebit: number;
  openingCredit: number;
  periodDebit: number;
  periodCredit: number;
  closingDebit: number;
  closingCredit: number;
}

const split = (net: number) =>
  net >= 0 ? { dr: round2(net), cr: 0 } : { dr: 0, cr: round2(-net) };

/**
 * Trial balance: opening balance, debits and credits posted in the range, and
 * the closing balance, each account on its debit or credit side.
 */
export function buildTrialBalance(
  accounts: LedgerAccount[],
  opening: NetByAccount,
  movement: Map<string, { debit: number; credit: number }>,
  includeZero: boolean,
) {
  const rows: TrialBalanceRow[] = [];
  for (const a of [...accounts].sort((x, y) => x.code.localeCompare(y.code))) {
    const open = opening.get(a.id) ?? 0;
    const mv = movement.get(a.id) ?? { debit: 0, credit: 0 };
    const close = open + mv.debit - mv.credit;
    const touched = Math.abs(open) >= EPS || mv.debit >= EPS || mv.credit >= EPS;
    if (!touched && !includeZero) continue;
    const o = split(open);
    const c = split(close);
    rows.push({
      accountId: a.id,
      accountCode: a.code,
      accountName: a.name,
      accountType: a.type,
      accountSubType: a.subType,
      openingDebit: o.dr,
      openingCredit: o.cr,
      periodDebit: round2(mv.debit),
      periodCredit: round2(mv.credit),
      closingDebit: c.dr,
      closingCredit: c.cr,
    });
  }
  const sum = (k: keyof TrialBalanceRow) => round2(rows.reduce((s, r) => s + Number(r[k]), 0));
  const totals = {
    openingDebit: sum('openingDebit'),
    openingCredit: sum('openingCredit'),
    periodDebit: sum('periodDebit'),
    periodCredit: sum('periodCredit'),
    closingDebit: sum('closingDebit'),
    closingCredit: sum('closingCredit'),
  };
  const difference = round2(totals.closingDebit - totals.closingCredit);
  return { rows, totals, difference, isBalanced: Math.abs(difference) < 0.01 };
}

export type CashActivity = 'operating' | 'investing' | 'financing';

/** Investing: fixed, intangible and long-term assets. Financing: equity and long-term debt. */
export function cashActivityOf(a: LedgerAccount | undefined): CashActivity {
  if (!a) return 'operating';
  if (
    a.type === AccountType.ASSET &&
    (a.subType === AccountSubType.FIXED_ASSET ||
      a.subType === AccountSubType.INTANGIBLE_ASSET ||
      a.subType === AccountSubType.OTHER_ASSET)
  ) {
    return 'investing';
  }
  if (a.type === AccountType.EQUITY || a.subType === AccountSubType.LONG_TERM_LIABILITY)
    return 'financing';
  return 'operating';
}

export interface JournalLine {
  journalEntryId: string;
  accountId: string;
  debit: number;
  credit: number;
}

/**
 * Direct-method cash flow. Each journal's net cash movement is split over the
 * accounts it was posted against, in proportion to their amounts, and each
 * of those accounts says whether it is operating, investing or financing.
 * Journals that only move money between cash accounts are left out.
 */
export function buildCashFlow(
  accounts: LedgerAccount[],
  cashIds: Set<string>,
  lines: JournalLine[],
  openingCash: number,
  closingCash: number,
) {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const journals = new Map<string, JournalLine[]>();
  for (const l of lines) {
    const list = journals.get(l.journalEntryId) ?? [];
    list.push(l);
    journals.set(l.journalEntryId, list);
  }
  const flows = new Map<string, { inflow: number; outflow: number }>();
  for (const list of journals.values()) {
    let cash = 0;
    const others: { accountId: string; weight: number }[] = [];
    for (const l of list) {
      const net = l.debit - l.credit;
      if (cashIds.has(l.accountId)) cash += net;
      else others.push({ accountId: l.accountId, weight: Math.abs(net) });
    }
    if (Math.abs(cash) < EPS) continue;
    const totalWeight = others.reduce((s, o) => s + o.weight, 0);
    const parts = totalWeight
      ? others.map((o) => ({ ...o, share: (cash * o.weight) / totalWeight }))
      : [{ accountId: '', weight: 1, share: cash }];
    for (const p of parts) {
      if (!p.share) continue;
      const f = flows.get(p.accountId) ?? { inflow: 0, outflow: 0 };
      if (p.share > 0) f.inflow += p.share;
      else f.outflow -= p.share;
      flows.set(p.accountId, f);
    }
  }
  const activities = (['operating', 'investing', 'financing'] as CashActivity[]).map((kind) => {
    const items = [...flows.entries()]
      .filter(([id]) => cashActivityOf(byId.get(id)) === kind)
      .map(([id, f]) => {
        const a = byId.get(id);
        return {
          accountId: id || null,
          accountCode: a?.code ?? '',
          accountName: a?.name ?? 'Unbalanced cash postings',
          inflow: round2(f.inflow),
          outflow: round2(f.outflow),
          net: round2(f.inflow - f.outflow),
        };
      })
      .sort((x, y) => Math.abs(y.net) - Math.abs(x.net));
    return {
      key: kind,
      name:
        kind === 'operating'
          ? 'Operating Activities'
          : kind === 'investing'
            ? 'Investing Activities'
            : 'Financing Activities',
      items,
      inflow: round2(items.reduce((s, i) => s + i.inflow, 0)),
      outflow: round2(items.reduce((s, i) => s + i.outflow, 0)),
      net: round2(items.reduce((s, i) => s + i.net, 0)),
    };
  });
  const netChange = round2(activities.reduce((s, a) => s + a.net, 0));
  return {
    openingCash: round2(openingCash),
    closingCash: round2(closingCash),
    netChange,
    activities: {
      operating: activities[0],
      investing: activities[1],
      financing: activities[2],
    },
    // Opening + net change = closing whenever every cash posting is in the range.
    reconciles: Math.abs(round2(openingCash + netChange) - round2(closingCash)) < 0.01,
  };
}

export interface RatioInputs {
  currentAssets: number;
  currentLiabilities: number;
  inventory: number;
  cash: number;
  receivables: number;
  payables: number;
  totalAssets: number;
  totalLiabilities: number;
  equity: number;
  revenue: number;
  cogs: number;
  grossProfit: number;
  operatingProfit: number;
  netProfit: number;
  financeCosts: number;
  days: number;
}

/** Standard ratios; null where the denominator is zero. */
export function computeRatios(i: RatioInputs) {
  const perDay = (flow: number) => (flow > 0 && i.days > 0 ? flow / i.days : 0);
  const daysOf = (balance: number, flow: number) => {
    const d = perDay(flow);
    return d ? Math.round(balance / d) : null;
  };
  return {
    liquidity: {
      currentRatio: ratio(i.currentAssets, i.currentLiabilities),
      quickRatio: ratio(i.currentAssets - i.inventory, i.currentLiabilities),
      cashRatio: ratio(i.cash, i.currentLiabilities),
      workingCapital: round2(i.currentAssets - i.currentLiabilities),
    },
    profitability: {
      grossMargin: pctOf(i.grossProfit, i.revenue),
      operatingMargin: pctOf(i.operatingProfit, i.revenue),
      netMargin: pctOf(i.netProfit, i.revenue),
      returnOnAssets: pctOf(i.netProfit, i.totalAssets),
      returnOnEquity: i.equity > 0 ? pctOf(i.netProfit, i.equity) : null,
    },
    leverage: {
      debtToEquity: i.equity > 0 ? ratio(i.totalLiabilities, i.equity) : null,
      debtRatio: ratio(i.totalLiabilities, i.totalAssets),
      equityRatio: ratio(i.equity, i.totalAssets),
      interestCover: i.financeCosts > 0 ? ratio(i.operatingProfit, i.financeCosts) : null,
    },
    efficiency: {
      assetTurnover: ratio(i.revenue, i.totalAssets),
      inventoryTurnover: i.inventory > 0 && i.cogs > 0 ? ratio(i.cogs, i.inventory) : null,
      daysInventory: daysOf(i.inventory, i.cogs),
      daysSalesOutstanding: daysOf(i.receivables, i.revenue),
      daysPayableOutstanding: daysOf(i.payables, i.cogs),
    },
  };
}
