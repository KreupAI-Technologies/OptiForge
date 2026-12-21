import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { SalesAnalyticsService } from './services/sales-analytics.service';
import { SalesRange } from './engines/sales-dashboard';

const RANGES: SalesRange[] = ['week', 'month', 'quarter', 'year'];

@Controller('crm/analytics/sales')
export class SalesAnalyticsController {
  constructor(private readonly analyticsService: SalesAnalyticsService) {}

  @Get('summary')
  getSummary() {
    return this.analyticsService.getSummary();
  }

  @Get('dashboard')
  getDashboard(@Query('range') range?: string) {
    const r = (range || 'month') as SalesRange;
    if (!RANGES.includes(r))
      throw new BadRequestException(`range must be one of ${RANGES.join(', ')}`);
    return this.analyticsService.getDashboard(r);
  }
}
