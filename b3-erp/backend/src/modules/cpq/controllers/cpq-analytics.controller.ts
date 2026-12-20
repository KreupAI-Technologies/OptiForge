import { Controller, Get, Headers, Query } from '@nestjs/common';
import { CPQAnalyticsService } from '../services/cpq-analytics.service';

@Controller('cpq/analytics')
export class CPQAnalyticsController {
  constructor(private readonly cpqAnalyticsService: CPQAnalyticsService) {}

  // Dashboard
  @Get('dashboard')
  getDashboardSummary(
    @Headers('x-company-id') companyId: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ): Promise<{
    quoteMetrics: {
      total: number;
      draft: number;
      pending: number;
      approved: number;
      sent: number;
      won: number;
      lost: number;
    };
    valueMetrics: {
      totalPipelineValue: number;
      wonValue: number;
      avgDealSize: number;
    };
    performanceMetrics: {
      winRate: number;
      avgDiscountPercentage: number;
    };
  }> {
    return this.cpqAnalyticsService.getDashboardSummary(companyId, {
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
    });
  }
}
