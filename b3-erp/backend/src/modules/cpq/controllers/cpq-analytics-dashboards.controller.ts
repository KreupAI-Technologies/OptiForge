import { Controller, Get, Headers, Query } from '@nestjs/common';
import { CPQAnalyticsDashboardsService } from '../services/cpq-analytics-dashboards.service';

/**
 * Read-only dashboard endpoints that aggregate the existing cpq_quotes /
 * cpq_quote_items tables into the exact shapes the analytics pages render.
 * No new tables are created for these routes. `range` (last-7-days,
 * last-30-days, last-90-days, last-6-months, last-year) limits the window
 * to quotes created inside it; omitted = all time.
 */
@Controller('cpq/analytics/dashboards')
export class CPQAnalyticsDashboardsController {
  constructor(
    private readonly service: CPQAnalyticsDashboardsService,
  ) {}

  @Get('win-rate')
  getWinRate(
    @Headers('x-company-id') companyId: string,
    @Query('range') range?: string,
  ) {
    return this.service.getWinRateDashboard(companyId, range);
  }

  @Get('quotes')
  getQuotes(
    @Headers('x-company-id') companyId: string,
    @Query('range') range?: string,
  ) {
    return this.service.getQuotesDashboard(companyId, range);
  }

  @Get('discounts')
  getDiscounts(
    @Headers('x-company-id') companyId: string,
    @Query('range') range?: string,
  ) {
    return this.service.getDiscountsDashboard(companyId, range);
  }

  @Get('sales-cycle')
  getSalesCycle(
    @Headers('x-company-id') companyId: string,
    @Query('range') range?: string,
  ) {
    return this.service.getSalesCycleDashboard(companyId, range);
  }

  @Get('pricing')
  getPricing(
    @Headers('x-company-id') companyId: string,
    @Query('range') range?: string,
  ) {
    return this.service.getPricingDashboard(companyId, range);
  }

  @Get('products')
  getProducts(
    @Headers('x-company-id') companyId: string,
    @Query('range') range?: string,
  ) {
    return this.service.getProductsDashboard(companyId, range);
  }
}
