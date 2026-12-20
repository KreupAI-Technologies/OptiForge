import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  RiskAnalysis,
  WinLossRecord,
} from '../entities/estimate-analytics.entity';
import { EstimateAnalyticsService } from '../services/estimate-analytics.service';
import { OutcomeInput } from '../services/estimate-outcome';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
@Controller('estimation/analytics')
export class EstimateAnalyticsController {
  constructor(
    private readonly estimateAnalyticsService: EstimateAnalyticsService,
  ) {}

  // Win/Loss: the customer's decision on an approved estimate
  @Get('outcomes/:estimateId')
  findOutcome(@Param('estimateId') estimateId: string): Promise<WinLossRecord | null> {
    return this.estimateAnalyticsService.findOutcome(estimateId);
  }

  @Post('outcomes/:estimateId')
  recordOutcome(
    @Param('estimateId') estimateId: string,
    @Body() input: OutcomeInput,
  ): Promise<WinLossRecord> {
    return this.estimateAnalyticsService.recordOutcome(estimateId, input);
  }

  @Get('win-loss/analysis')
  getWinLossAnalysis(
    @Headers('x-company-id') companyId: string,
    @Query('fromDate') fromDate: string,
    @Query('toDate') toDate: string,
  ) {
    return this.estimateAnalyticsService.getWinLossAnalysis(
      companyId,
      fromDate,
      toDate,
    );
  }

  // Accuracy: estimates against completed projects' actual cost
  @Get('accuracy/analysis')
  getAccuracyAnalysis(
    @Headers('x-company-id') companyId: string,
    @Query('fromDate') fromDate: string,
    @Query('toDate') toDate: string,
  ) {
    return this.estimateAnalyticsService.getAccuracyAnalysis(
      companyId,
      fromDate,
      toDate,
    );
  }

  // Risk Analysis
  @Post('risk')
  createRiskAnalysis(
    @Headers('x-company-id') companyId: string,
    @Body(new EntityBodyPipe(RiskAnalysis)) data: Partial<RiskAnalysis>,
  ): Promise<RiskAnalysis> {
    return this.estimateAnalyticsService.createRiskAnalysis(companyId, data);
  }

  @Get('risk/by-estimate/:estimateId')
  findRiskAnalysisByEstimate(
    @Headers('x-company-id') companyId: string,
    @Param('estimateId') estimateId: string,
  ): Promise<RiskAnalysis | null> {
    return this.estimateAnalyticsService.findRiskAnalysisByEstimate(
      companyId,
      estimateId,
    );
  }

  @Patch('risk/:id')
  updateRiskAnalysis(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body(new EntityBodyPipe(RiskAnalysis)) data: Partial<RiskAnalysis>,
  ): Promise<RiskAnalysis> {
    return this.estimateAnalyticsService.updateRiskAnalysis(
      companyId,
      id,
      data,
    );
  }

  // Estimator performance (year, or one month of it)
  @Get('performance/all')
  getAllEstimatorsPerformance(
    @Headers('x-company-id') companyId: string,
    @Query('year') year: string,
    @Query('month') month?: string,
  ) {
    return this.estimateAnalyticsService.getAllEstimatorsPerformance(
      companyId,
      parseInt(year),
      month ? parseInt(month) : null,
    );
  }

  // Category Performance — real aggregation of estimates by category
  @Get('category-performance')
  getCategoryPerformance(@Headers('x-company-id') companyId: string) {
    return this.estimateAnalyticsService.getCategoryPerformance(companyId);
  }
}
