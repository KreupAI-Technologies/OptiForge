import { Controller, Get, Param, Query, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { FinancialReportsService } from '../services/financial-reports.service';
import { FinancialStatementsService } from '../services/financial-statements.service';
import { FinancialAnalysisService } from '../services/financial-analysis.service';

/**
 * Financial statements read from the posted general ledger of the signed-in
 * company. Dates are YYYY-MM-DD; without them a range defaults to the
 * financial year to date.
 */
@ApiTags('Finance - Financial Reports')
@Controller('finance/reports')
export class FinancialReportsController {
  constructor(
    private readonly financialReportsService: FinancialReportsService,
    private readonly statements: FinancialStatementsService,
    private readonly analysis: FinancialAnalysisService,
  ) {}

  @Get('profit-loss')
  @ApiOperation({ summary: 'Profit and loss by account, with a comparison period' })
  @ApiQuery({ name: 'periodId', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({
    name: 'compareStartDate',
    required: false,
    description: 'Default: the same number of days just before',
  })
  @ApiQuery({ name: 'compareEndDate', required: false })
  @ApiResponse({ status: HttpStatus.OK, description: 'Profit & Loss Statement' })
  getProfitLossStatement(
    @Query('periodId') periodId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('compareStartDate') compareStartDate?: string,
    @Query('compareEndDate') compareEndDate?: string,
  ) {
    return this.statements.profitLoss({
      periodId,
      startDate,
      endDate,
      compareStartDate,
      compareEndDate,
    });
  }

  @Get('balance-sheet')
  @ApiOperation({ summary: 'Balance sheet as at a date, with a comparison date' })
  @ApiQuery({ name: 'asOfDate', required: false, description: 'Default: today' })
  @ApiQuery({ name: 'endDate', required: false, description: 'Same as asOfDate' })
  @ApiQuery({ name: 'compareAsOfDate', required: false, description: 'Default: one year earlier' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Balance Sheet' })
  getBalanceSheet(
    @Query('asOfDate') asOfDate?: string,
    @Query('endDate') endDate?: string,
    @Query('compareAsOfDate') compareAsOfDate?: string,
  ) {
    return this.statements.balanceSheet({ asOfDate: asOfDate || endDate, compareAsOfDate });
  }

  @Get('cash-flow')
  @ApiOperation({
    summary: 'Cash flow statement (direct method) from postings to cash and bank accounts',
  })
  @ApiQuery({ name: 'periodId', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiResponse({ status: HttpStatus.OK, description: 'Cash Flow Statement' })
  getCashFlowStatement(
    @Query('periodId') periodId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.statements.cashFlow({ periodId, startDate, endDate });
  }

  @Get('trial-balance')
  @ApiOperation({
    summary: 'Trial balance: opening, period debits and credits, closing per account',
  })
  @ApiQuery({ name: 'periodId', required: false })
  @ApiQuery({
    name: 'startDate',
    required: false,
    description: 'Default: start of the financial year',
  })
  @ApiQuery({ name: 'asOfDate', required: false, description: 'Default: today' })
  @ApiQuery({ name: 'includeZeroBalances', required: false })
  @ApiResponse({ status: HttpStatus.OK, description: 'Trial Balance' })
  getTrialBalance(
    @Query('periodId') periodId?: string,
    @Query('startDate') startDate?: string,
    @Query('asOfDate') asOfDate?: string,
    @Query('endDate') endDate?: string,
    @Query('includeZeroBalances') includeZeroBalances?: string,
  ) {
    return this.statements.trialBalance({
      periodId,
      startDate,
      asOfDate: asOfDate || endDate,
      includeZeroBalances: includeZeroBalances === 'true',
    });
  }

  @Get('general-ledger-report')
  @ApiOperation({ summary: 'Ledger lines with running balances (one account, or all)' })
  @ApiQuery({ name: 'accountId', required: false })
  @ApiQuery({
    name: 'costCenter',
    required: false,
    description: "Cost centre code; '(none)' for postings without one",
  })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'periodId', required: false })
  @ApiResponse({ status: HttpStatus.OK, description: 'General Ledger Report' })
  getGeneralLedgerReport(
    @Query('accountId') accountId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('periodId') periodId?: string,
    @Query('costCenter') costCenter?: string,
  ) {
    return this.statements.generalLedger({ accountId, startDate, endDate, periodId, costCenter });
  }

  @Get('receivables-aging')
  @ApiOperation({ summary: 'Generate Accounts Receivable Aging Report' })
  @ApiQuery({ name: 'asOfDate', required: false, description: 'Aging as of date (YYYY-MM-DD)' })
  @ApiQuery({ name: 'partyId', required: false, description: 'Filter by customer' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Receivables Aging Report',
  })
  async getReceivablesAging(
    @Query('asOfDate') asOfDate?: string,
    @Query('partyId') partyId?: string,
  ): Promise<any> {
    return this.financialReportsService.getReceivablesAging({
      asOfDate,
      partyId,
    });
  }

  @Get('payables-aging')
  @ApiOperation({ summary: 'Generate Accounts Payable Aging Report' })
  @ApiQuery({ name: 'asOfDate', required: false, description: 'Aging as of date (YYYY-MM-DD)' })
  @ApiQuery({ name: 'partyId', required: false, description: 'Filter by vendor' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payables Aging Report',
  })
  async getPayablesAging(
    @Query('asOfDate') asOfDate?: string,
    @Query('partyId') partyId?: string,
  ): Promise<any> {
    return this.financialReportsService.getPayablesAging({
      asOfDate,
      partyId,
    });
  }

  @Get('budget-variance')
  @ApiOperation({ summary: 'Budget lines against ledger actuals on the same accounts' })
  @ApiQuery({ name: 'budgetId', required: true })
  @ApiQuery({ name: 'periodId', required: false, description: 'One period of the budget' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Budget Variance Report' })
  getBudgetVarianceReport(
    @Query('budgetId') budgetId: string,
    @Query('periodId') periodId?: string,
  ) {
    return this.statements.budgetVariance({ budgetId, periodId });
  }

  @Get('financial-ratios')
  @ApiOperation({ summary: 'Liquidity, profitability, leverage and efficiency ratios' })
  @ApiQuery({ name: 'periodId', required: false })
  @ApiQuery({
    name: 'startDate',
    required: false,
    description: 'Start of the profit period; default financial year start',
  })
  @ApiQuery({ name: 'asOfDate', required: false })
  @ApiResponse({ status: HttpStatus.OK, description: 'Financial Ratios' })
  getFinancialRatios(
    @Query('periodId') periodId?: string,
    @Query('startDate') startDate?: string,
    @Query('asOfDate') asOfDate?: string,
  ) {
    return this.statements.ratios({ periodId, startDate, asOfDate });
  }

  @Get('revenue-by-customer')
  @ApiOperation({
    summary:
      'Revenue before tax per customer (posted sales invoices less credit notes), with the previous period',
  })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  revenueByCustomer(@Query('startDate') startDate?: string, @Query('endDate') endDate?: string) {
    return this.analysis.revenueByCustomer({ startDate, endDate });
  }

  @Get('revenue-by-customer/:partyId')
  @ApiOperation({ summary: "One customer's posted sales invoices and credit notes in the period" })
  customerDocuments(
    @Param('partyId') partyId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.analysis.customerDocuments(partyId, { startDate, endDate });
  }

  @Get('monthly-trend')
  @ApiOperation({ summary: 'Income or expense per account per month' })
  @ApiQuery({ name: 'type', required: false, enum: ['Income', 'Expense'] })
  @ApiQuery({ name: 'months', required: false, description: '1-36, default 12' })
  @ApiQuery({ name: 'endDate', required: false })
  monthlyTrend(
    @Query('type') type?: string,
    @Query('months') months?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.analysis.monthlyTrend({ type, months, endDate });
  }

  @Get('cost-centers')
  @ApiOperation({ summary: 'Income and expense per cost centre against the budget for the period' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  costCenters(@Query('startDate') startDate?: string, @Query('endDate') endDate?: string) {
    return this.analysis.costCenters({ startDate, endDate });
  }

  @Get('tax-summary')
  @ApiOperation({ summary: 'GST and TDS ledger accounts for the period and the net GST payable' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  taxSummary(@Query('startDate') startDate?: string, @Query('endDate') endDate?: string) {
    return this.analysis.taxSummary({ startDate, endDate });
  }
}
