import { ReportDefinition } from '../../../common/utils/report-render.util';
import { StatementSection } from './financial-statements';
import type { FinancialStatementsService } from './financial-statements.service';

type PL = Awaited<ReturnType<FinancialStatementsService['profitLoss']>>;
type BS = Awaited<ReturnType<FinancialStatementsService['balanceSheet']>>;
type TB = Awaited<ReturnType<FinancialStatementsService['trialBalance']>>;
type CF = Awaited<ReturnType<FinancialStatementsService['cashFlow']>>;

const twoColumns = (current: string, previous: string) => [
  { key: 'line', header: 'Particulars', width: 4 },
  { key: 'amount', header: current, width: 1.5, numeric: true },
  { key: 'previous', header: previous, width: 1.5, numeric: true },
];

function sectionRows(s: StatementSection) {
  return [
    { line: s.name, amount: null, previous: null },
    ...s.items.map((i) => ({
      line: `    ${i.accountCode ? `${i.accountCode} ` : ''}${i.accountName}`,
      amount: i.amount,
      previous: i.previousAmount,
    })),
    { line: `Total ${s.name}`, amount: s.total, previous: s.previousTotal },
  ];
}

export function profitLossDocument(pl: PL, company: string): ReportDefinition {
  const s = pl.sections;
  return {
    title: 'Profit & Loss Statement',
    subtitle: `${pl.periodStart} to ${pl.periodEnd} (compared with ${pl.comparePeriod.start} to ${pl.comparePeriod.end})`,
    companyLabel: company,
    generatedAt: new Date(),
    columns: twoColumns('This period', 'Previous period'),
    rows: [
      ...sectionRows(s.revenue),
      ...sectionRows(s.costOfGoodsSold),
      { line: 'Gross Profit', amount: pl.grossProfit.current, previous: pl.grossProfit.previous },
      ...sectionRows(s.operatingExpenses),
      {
        line: 'Operating Profit',
        amount: pl.operatingProfit.current,
        previous: pl.operatingProfit.previous,
      },
      ...sectionRows(s.otherIncome),
      ...sectionRows(s.financialExpenses),
      ...sectionRows(s.otherExpenses),
      {
        line: 'Net Profit / (Loss)',
        amount: pl.netProfit.current,
        previous: pl.netProfit.previous,
      },
    ],
    summary: {
      Revenue: s.revenue.total,
      'Gross Profit': pl.grossProfit.current,
      'Net Profit / (Loss)': pl.netProfit.current,
      Currency: pl.currency,
    },
  };
}

export function balanceSheetDocument(bs: BS, company: string): ReportDefinition {
  const s = bs.sections;
  return {
    title: 'Balance Sheet',
    subtitle: `As at ${bs.asOfDate} (compared with ${bs.compareAsOfDate})`,
    companyLabel: company,
    generatedAt: new Date(),
    columns: twoColumns(bs.asOfDate, bs.compareAsOfDate),
    rows: [
      ...sectionRows(s.currentAssets),
      ...sectionRows(s.nonCurrentAssets),
      { line: 'Total Assets', amount: bs.totalAssets.current, previous: bs.totalAssets.previous },
      ...sectionRows(s.currentLiabilities),
      ...sectionRows(s.nonCurrentLiabilities),
      ...sectionRows(s.equity),
      {
        line: 'Total Liabilities and Equity',
        amount: bs.totalLiabilitiesAndEquity.current,
        previous: bs.totalLiabilitiesAndEquity.previous,
      },
    ],
    summary: {
      'Total Assets': bs.totalAssets.current,
      'Total Liabilities and Equity': bs.totalLiabilitiesAndEquity.current,
      Balanced: bs.isBalanced ? 'Yes' : `No (difference ${bs.difference})`,
      Currency: bs.currency,
    },
  };
}

export function trialBalanceDocument(tb: TB, company: string): ReportDefinition {
  return {
    title: 'Trial Balance',
    subtitle: `${tb.startDate} to ${tb.asOfDate}`,
    companyLabel: company,
    generatedAt: new Date(),
    columns: [
      { key: 'code', header: 'Code', width: 1 },
      { key: 'name', header: 'Account', width: 3 },
      { key: 'periodDebit', header: 'Period Debit', width: 1.4, numeric: true },
      { key: 'periodCredit', header: 'Period Credit', width: 1.4, numeric: true },
      { key: 'closingDebit', header: 'Closing Debit', width: 1.4, numeric: true },
      { key: 'closingCredit', header: 'Closing Credit', width: 1.4, numeric: true },
    ],
    rows: [
      ...tb.data.map((r) => ({
        code: r.accountCode,
        name: r.accountName,
        periodDebit: r.periodDebit,
        periodCredit: r.periodCredit,
        closingDebit: r.closingDebit,
        closingCredit: r.closingCredit,
      })),
      {
        code: '',
        name: 'Total',
        periodDebit: tb.totals.periodDebit,
        periodCredit: tb.totals.periodCredit,
        closingDebit: tb.totals.closingDebit,
        closingCredit: tb.totals.closingCredit,
      },
    ],
    summary: {
      Balanced: tb.isBalanced ? 'Yes' : `No (difference ${tb.difference})`,
      Currency: tb.currency,
    },
  };
}

export function cashFlowDocument(cf: CF, company: string): ReportDefinition {
  const rows: Record<string, unknown>[] = [
    { line: 'Opening cash and bank', inflow: null, outflow: null, net: cf.openingCash },
  ];
  for (const a of [cf.activities.operating, cf.activities.investing, cf.activities.financing]) {
    rows.push({ line: a.name, inflow: null, outflow: null, net: null });
    for (const i of a.items) {
      rows.push({
        line: `    ${i.accountCode ? `${i.accountCode} ` : ''}${i.accountName}`,
        inflow: i.inflow,
        outflow: i.outflow,
        net: i.net,
      });
    }
    rows.push({
      line: `Net cash from ${a.name.toLowerCase()}`,
      inflow: a.inflow,
      outflow: a.outflow,
      net: a.net,
    });
  }
  rows.push({ line: 'Net change in cash', inflow: null, outflow: null, net: cf.netChange });
  rows.push({ line: 'Closing cash and bank', inflow: null, outflow: null, net: cf.closingCash });
  return {
    title: 'Cash Flow Statement',
    subtitle: `${cf.periodStart} to ${cf.periodEnd} (direct method)`,
    companyLabel: company,
    generatedAt: new Date(),
    columns: [
      { key: 'line', header: 'Particulars', width: 4 },
      { key: 'inflow', header: 'Inflow', width: 1.4, numeric: true },
      { key: 'outflow', header: 'Outflow', width: 1.4, numeric: true },
      { key: 'net', header: 'Net', width: 1.4, numeric: true },
    ],
    rows,
    summary: {
      'Opening cash': cf.openingCash,
      'Net change': cf.netChange,
      'Closing cash': cf.closingCash,
      Currency: cf.currency,
    },
  };
}
