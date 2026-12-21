import {
  AccountSubType,
  AccountType,
} from '../../../src/modules/finance/entities/chart-of-accounts.entity';
import {
  EARNINGS_LINE_ID,
  LedgerAccount,
  buildBalanceSheet,
  buildCashFlow,
  buildProfitLoss,
  buildTrialBalance,
  cashActivityOf,
  computeRatios,
} from '../../../src/modules/finance/services/financial-statements';
import {
  balanceSheetDocument,
  profitLossDocument,
} from '../../../src/modules/finance/services/statement-export';

const acct = (
  id: string,
  code: string,
  type: AccountType,
  subType: AccountSubType | null,
  name = id,
): LedgerAccount => ({
  id,
  code,
  name,
  type,
  subType,
});

const BANK = acct('bank', '1021', AccountType.ASSET, AccountSubType.CURRENT_ASSET, 'Bank');
const AR = acct('ar', '1110', AccountType.ASSET, AccountSubType.CURRENT_ASSET, 'Receivables');
const INV = acct('inv', '1210', AccountType.ASSET, AccountSubType.CURRENT_ASSET, 'Raw Materials');
const PLANT = acct('plant', '1530', AccountType.ASSET, AccountSubType.FIXED_ASSET, 'Plant');
const AP = acct('ap', '2011', AccountType.LIABILITY, AccountSubType.CURRENT_LIABILITY, 'Payables');
const LOAN = acct(
  'loan',
  '2510',
  AccountType.LIABILITY,
  AccountSubType.LONG_TERM_LIABILITY,
  'Term Loan',
);
const CAPITAL = acct(
  'cap',
  '3011',
  AccountType.EQUITY,
  AccountSubType.SHARE_CAPITAL,
  'Share Capital',
);
const SALES = acct('sales', '4011', AccountType.INCOME, AccountSubType.OPERATING_INCOME, 'Sales');
const INTEREST_IN = acct(
  'intin',
  '7010',
  AccountType.INCOME,
  AccountSubType.NON_OPERATING_INCOME,
  'Interest Income',
);
const COGS = acct('cogs', '5012', AccountType.EXPENSE, AccountSubType.COST_OF_GOODS_SOLD, 'COGS');
const RENT = acct('rent', '6010', AccountType.EXPENSE, AccountSubType.OPERATING_EXPENSE, 'Rent');
const INTEREST = acct(
  'int',
  '6810',
  AccountType.EXPENSE,
  AccountSubType.FINANCIAL_EXPENSE,
  'Interest',
);
const TAX = acct('tax', '8010', AccountType.EXPENSE, AccountSubType.OTHER_EXPENSE, 'Income Tax');
const ALL = [
  BANK,
  AR,
  INV,
  PLANT,
  AP,
  LOAN,
  CAPITAL,
  SALES,
  INTEREST_IN,
  COGS,
  RENT,
  INTEREST,
  TAX,
];

const net = (o: Record<string, number>) => new Map(Object.entries(o));

describe('profit and loss', () => {
  const current = net({ sales: -1000, intin: -50, cogs: 400, rent: 100, int: 30, tax: 20 });
  const previous = net({ sales: -800, cogs: 300, rent: 100 });
  const pl = buildProfitLoss(ALL, current, previous);

  it('puts each account under its heading with income as a positive amount', () => {
    expect(
      pl.sections.revenue.items.map((i) => [i.accountName, i.amount, i.previousAmount]),
    ).toEqual([['Sales', 1000, 800]]);
    expect(pl.sections.costOfGoodsSold.total).toBe(400);
    expect(pl.sections.operatingExpenses.total).toBe(100);
    expect(pl.sections.otherIncome.total).toBe(50);
    expect(pl.sections.financialExpenses.total).toBe(30);
    expect(pl.sections.otherExpenses.total).toBe(20);
  });

  it('works out gross, operating and net profit for both periods', () => {
    expect(pl.grossProfit).toEqual({ current: 600, previous: 500 });
    expect(pl.operatingProfit).toEqual({ current: 500, previous: 400 });
    expect(pl.netProfit).toEqual({ current: 500, previous: 400 });
    expect(pl.margins.gross.current).toBe(60);
    expect(pl.sections.revenue.variancePercent).toBe(25);
  });

  it('leaves out accounts with nothing in either period', () => {
    expect(pl.sections.revenue.items).toHaveLength(1);
    expect(buildProfitLoss(ALL, new Map(), new Map()).sections.revenue.items).toEqual([]);
  });

  it('exports every section line and the profit lines', () => {
    const doc = profitLossDocument(
      {
        ...pl,
        reportType: 'Profit & Loss Statement',
        currency: 'INR',
        periodStart: '2026-04-01',
        periodEnd: '2026-06-30',
        comparePeriod: { start: '2026-01-01', end: '2026-03-31' },
        totalRevenue: 1000,
        totalCOGS: 400,
        totalExpenses: 100,
        netProfitLoss: 500,
        generatedAt: new Date(),
      } as any,
      'Acme',
    );
    const net = doc.rows.find((r) => r.line === 'Net Profit / (Loss)');
    expect(net).toEqual({ line: 'Net Profit / (Loss)', amount: 500, previous: 400 });
    expect(doc.rows.some((r) => String(r.line).includes('4011 Sales'))).toBe(true);
    expect(doc.companyLabel).toBe('Acme');
  });
});

describe('balance sheet', () => {
  // Capital 1000 in, loan 500, bought plant 600, stock 200 on credit, sold for 300 (cost 0 for simplicity).
  const closing = net({
    bank: 1200,
    plant: 600,
    inv: 200,
    ar: 0,
    ap: -200,
    loan: -500,
    cap: -1000,
    sales: -300,
  });
  const bs = buildBalanceSheet(ALL, closing, new Map());

  it('groups accounts and balances with unclosed earnings in equity', () => {
    expect(bs.sections.currentAssets.total).toBe(1400);
    expect(bs.sections.nonCurrentAssets.total).toBe(600);
    expect(bs.sections.currentLiabilities.total).toBe(200);
    expect(bs.sections.nonCurrentLiabilities.total).toBe(500);
    const earnings = bs.sections.equity.items.find((i) => i.accountId === EARNINGS_LINE_ID);
    expect(earnings?.amount).toBe(300);
    expect(bs.totalEquity.current).toBe(1300);
    expect(bs.totalAssets.current).toBe(2000);
    expect(bs.totalLiabilitiesAndEquity.current).toBe(2000);
    expect(bs.isBalanced).toBe(true);
  });

  it('reports the difference when the ledger does not balance', () => {
    const off = buildBalanceSheet(ALL, net({ bank: 100, cap: -90 }), new Map());
    expect(off.isBalanced).toBe(false);
    expect(off.difference).toBe(10);
  });

  it('exports the totals line', () => {
    const doc = balanceSheetDocument(
      {
        ...bs,
        reportType: 'Balance Sheet',
        currency: 'INR',
        asOfDate: '2026-06-30',
        compareAsOfDate: '2025-06-30',
        generatedAt: new Date(),
      } as any,
      'Acme',
    );
    expect(doc.rows.find((r) => r.line === 'Total Assets')).toEqual({
      line: 'Total Assets',
      amount: 2000,
      previous: 0,
    });
    expect(doc.summary?.Balanced).toBe('Yes');
  });
});

describe('trial balance', () => {
  it('shows opening, period movement and closing on the right side and totals them', () => {
    const tb = buildTrialBalance(
      ALL,
      net({ bank: 500, cap: -500 }),
      new Map([
        ['bank', { debit: 300, credit: 100 }],
        ['sales', { debit: 0, credit: 300 }],
        ['rent', { debit: 100, credit: 0 }],
      ]),
      false,
    );
    const bank = tb.rows.find((r) => r.accountId === 'bank')!;
    expect(bank).toMatchObject({
      openingDebit: 500,
      periodDebit: 300,
      periodCredit: 100,
      closingDebit: 700,
      closingCredit: 0,
    });
    const sales = tb.rows.find((r) => r.accountId === 'sales')!;
    expect(sales).toMatchObject({ closingDebit: 0, closingCredit: 300 });
    expect(tb.rows.map((r) => r.accountId)).toEqual(['bank', 'cap', 'sales', 'rent']);
    expect(tb.totals.closingDebit).toBe(800);
    expect(tb.totals.closingCredit).toBe(800);
    expect(tb.isBalanced).toBe(true);
  });

  it('lists untouched accounts only when asked', () => {
    expect(buildTrialBalance(ALL, new Map(), new Map(), true).rows).toHaveLength(ALL.length);
    expect(buildTrialBalance(ALL, new Map(), new Map(), false).rows).toHaveLength(0);
  });
});

describe('cash flow', () => {
  const cashIds = new Set(['bank']);
  const lines = [
    // Customer receipt
    { journalEntryId: 'j1', accountId: 'bank', debit: 1000, credit: 0 },
    { journalEntryId: 'j1', accountId: 'ar', debit: 0, credit: 1000 },
    // Supplier payment
    { journalEntryId: 'j2', accountId: 'ap', debit: 400, credit: 0 },
    { journalEntryId: 'j2', accountId: 'bank', debit: 0, credit: 400 },
    // Plant bought for cash
    { journalEntryId: 'j3', accountId: 'plant', debit: 600, credit: 0 },
    { journalEntryId: 'j3', accountId: 'bank', debit: 0, credit: 600 },
    // Loan drawn
    { journalEntryId: 'j4', accountId: 'bank', debit: 500, credit: 0 },
    { journalEntryId: 'j4', accountId: 'loan', debit: 0, credit: 500 },
    // Loan repayment with interest: split by amount
    { journalEntryId: 'j5', accountId: 'loan', debit: 90, credit: 0 },
    { journalEntryId: 'j5', accountId: 'int', debit: 10, credit: 0 },
    { journalEntryId: 'j5', accountId: 'bank', debit: 0, credit: 100 },
  ];
  const cf = buildCashFlow(ALL, cashIds, lines, 200, 600);

  it('classes each journal by what it was posted against', () => {
    expect(cf.activities.operating.net).toBe(590); // 1000 - 400 - 10 interest
    expect(cf.activities.investing.net).toBe(-600);
    expect(cf.activities.financing.net).toBe(410); // 500 - 90
    expect(cf.activities.operating.items.find((i) => i.accountId === 'ar')).toMatchObject({
      inflow: 1000,
      outflow: 0,
    });
    expect(cf.netChange).toBe(400);
    expect(cf.reconciles).toBe(true);
  });

  it('ignores transfers between cash accounts', () => {
    const transfer = buildCashFlow(
      ALL,
      new Set(['bank', 'ar']),
      [
        { journalEntryId: 't', accountId: 'bank', debit: 50, credit: 0 },
        { journalEntryId: 't', accountId: 'ar', debit: 0, credit: 50 },
      ],
      0,
      0,
    );
    expect(transfer.netChange).toBe(0);
    expect(transfer.activities.operating.items).toEqual([]);
  });

  it('knows investing and financing accounts', () => {
    expect(cashActivityOf(PLANT)).toBe('investing');
    expect(cashActivityOf(LOAN)).toBe('financing');
    expect(cashActivityOf(CAPITAL)).toBe('financing');
    expect(cashActivityOf(AP)).toBe('operating');
  });
});

describe('ratios', () => {
  it('computes the standard ratios and leaves zero denominators null', () => {
    const r = computeRatios({
      currentAssets: 2000,
      currentLiabilities: 1000,
      inventory: 500,
      cash: 300,
      receivables: 600,
      payables: 400,
      totalAssets: 5000,
      totalLiabilities: 2000,
      equity: 3000,
      revenue: 3650,
      cogs: 1825,
      grossProfit: 1825,
      operatingProfit: 500,
      netProfit: 300,
      financeCosts: 100,
      days: 365,
    });
    expect(r.liquidity).toEqual({
      currentRatio: 2,
      quickRatio: 1.5,
      cashRatio: 0.3,
      workingCapital: 1000,
    });
    expect(r.profitability.grossMargin).toBe(50);
    expect(r.profitability.returnOnEquity).toBe(10);
    expect(r.leverage.debtToEquity).toBe(0.67);
    expect(r.leverage.interestCover).toBe(5);
    expect(r.efficiency.daysSalesOutstanding).toBe(60);
    expect(r.efficiency.daysInventory).toBe(100);
    expect(r.efficiency.daysPayableOutstanding).toBe(80);

    const none = computeRatios({
      currentAssets: 0,
      currentLiabilities: 0,
      inventory: 0,
      cash: 0,
      receivables: 0,
      payables: 0,
      totalAssets: 0,
      totalLiabilities: 0,
      equity: 0,
      revenue: 0,
      cogs: 0,
      grossProfit: 0,
      operatingProfit: 0,
      netProfit: 0,
      financeCosts: 0,
      days: 30,
    });
    expect(none.liquidity.currentRatio).toBeNull();
    expect(none.profitability.netMargin).toBeNull();
    expect(none.efficiency.daysSalesOutstanding).toBeNull();
  });
});
