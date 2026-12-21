import { Controller, Get, ParseIntPipe, DefaultValuePipe, Query } from '@nestjs/common';
import { CrmAnalyticsService } from './services/crm-analytics.service';
import { periodDays } from './engines/crm-analytics-period';

@Controller('crm/analytics')
export class CrmAnalyticsController {
  constructor(private readonly service: CrmAnalyticsService) {}

  @Get('conversion')
  getConversion(@Query('days', new DefaultValuePipe(30), ParseIntPipe) days: number) {
    return this.service.getConversion(days);
  }

  @Get('lead-scoring')
  getLeadScoring() {
    return this.service.getLeadScoring();
  }

  @Get('forecast')
  getForecast() {
    return this.service.getForecast();
  }

  @Get('interaction-analysis')
  getInteractionAnalysis(@Query('period') period?: string) {
    return this.service.getInteractionAnalysis(periodDays(period));
  }

  @Get('customers')
  getCustomerAnalytics() {
    return this.service.getCustomerAnalytics();
  }

  @Get('revenue')
  getRevenueAnalytics() {
    return this.service.getRevenueAnalytics();
  }

  @Get('team')
  getTeamAnalytics(@Query('period') period?: string) {
    return this.service.getTeamAnalytics(periodDays(period));
  }

  @Get('overview')
  getOverview(@Query('period') period?: string) {
    return this.service.getOverview(periodDays(period));
  }

  @Get('pipeline-forecast')
  getPipelineForecast() {
    return this.service.getPipelineForecast();
  }
}
