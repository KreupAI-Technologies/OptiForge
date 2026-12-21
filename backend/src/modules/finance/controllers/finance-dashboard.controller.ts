import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { FinanceDashboardService } from '../services/finance-dashboard.service';

@ApiTags('Finance - Dashboard')
@Controller('finance')
export class FinanceDashboardController {
  constructor(private readonly dashboard: FinanceDashboardService) {}

  @Get('dashboard-stats')
  @ApiOperation({
    summary:
      'Finance dashboard from the posted ledger: P&L, balance sheet ratios, cash, AR/AP ageing, trends, alerts',
  })
  @ApiQuery({
    name: 'from',
    required: false,
    description: 'YYYY-MM-DD, default first of the month of `to`',
  })
  @ApiQuery({ name: 'to', required: false, description: 'YYYY-MM-DD, default today' })
  stats(@Query('from') from?: string, @Query('to') to?: string) {
    return this.dashboard.stats({ from, to });
  }
}
