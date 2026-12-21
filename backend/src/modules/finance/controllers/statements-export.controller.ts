import { Controller, Get, Param, Query, Res, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  ReportDefinition,
  contentTypeFor,
  fileExtensionFor,
  normalizeFormat,
  renderReport,
  safeFileName,
} from '../../../common/utils/report-render.util';
import { FinancialStatementsService } from '../services/financial-statements.service';
import {
  balanceSheetDocument,
  cashFlowDocument,
  profitLossDocument,
  trialBalanceDocument,
} from '../services/statement-export';

/**
 * PDF, Excel or CSV copies of the ledger statements, with the same figures as
 * GET finance/reports/*. `format` is pdf, excel or csv (query or path).
 */
@ApiTags('Finance - Reports Export')
@Controller('finance')
export class StatementsExportController {
  constructor(private readonly statements: FinancialStatementsService) {}

  @Get(['profit-loss/export', 'profit-loss/export/:format'])
  @ApiOperation({ summary: 'Export the profit and loss statement' })
  @ApiParam({ name: 'format', required: false, enum: ['pdf', 'excel', 'csv'] })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'periodId', required: false })
  async profitLoss(
    @Res({ passthrough: true }) res: Response,
    @Param('format') pathFormat?: string,
    @Query('format') format?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('periodId') periodId?: string,
  ) {
    const pl = await this.statements.profitLoss({ startDate, endDate, periodId });
    return this.send(
      res,
      pathFormat ?? format,
      profitLossDocument(pl, await this.statements.companyName()),
    );
  }

  @Get(['balance-sheet/export', 'balance-sheet/export/:format'])
  @ApiOperation({ summary: 'Export the balance sheet' })
  @ApiParam({ name: 'format', required: false, enum: ['pdf', 'excel', 'csv'] })
  @ApiQuery({ name: 'asOfDate', required: false })
  @ApiQuery({ name: 'endDate', required: false, description: 'Same as asOfDate' })
  async balanceSheet(
    @Res({ passthrough: true }) res: Response,
    @Param('format') pathFormat?: string,
    @Query('format') format?: string,
    @Query('asOfDate') asOfDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const bs = await this.statements.balanceSheet({ asOfDate: asOfDate || endDate });
    return this.send(
      res,
      pathFormat ?? format,
      balanceSheetDocument(bs, await this.statements.companyName()),
    );
  }

  @Get(['trial-balance/export', 'trial-balance/export/:format'])
  @ApiOperation({ summary: 'Export the trial balance' })
  @ApiParam({ name: 'format', required: false, enum: ['pdf', 'excel', 'csv'] })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'periodId', required: false })
  async trialBalance(
    @Res({ passthrough: true }) res: Response,
    @Param('format') pathFormat?: string,
    @Query('format') format?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('periodId') periodId?: string,
  ) {
    const tb = await this.statements.trialBalance({ startDate, asOfDate: endDate, periodId });
    return this.send(
      res,
      pathFormat ?? format,
      trialBalanceDocument(tb, await this.statements.companyName()),
    );
  }

  @Get(['cash-flow/export', 'cash-flow/export/:format'])
  @ApiOperation({ summary: 'Export the cash flow statement' })
  @ApiParam({ name: 'format', required: false, enum: ['pdf', 'excel', 'csv'] })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'periodId', required: false })
  async cashFlow(
    @Res({ passthrough: true }) res: Response,
    @Param('format') pathFormat?: string,
    @Query('format') format?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('periodId') periodId?: string,
  ) {
    const cf = await this.statements.cashFlow({ startDate, endDate, periodId });
    return this.send(
      res,
      pathFormat ?? format,
      cashFlowDocument(cf, await this.statements.companyName()),
    );
  }

  private async send(res: Response, rawFormat: string | undefined, def: ReportDefinition) {
    const format = normalizeFormat(rawFormat);
    const buffer = await renderReport(def, format);
    res.set({
      'Content-Type': contentTypeFor(format),
      'Content-Disposition': `attachment; filename="${safeFileName(def.title)}.${fileExtensionFor(format)}"`,
    });
    return new StreamableFile(buffer);
  }
}
