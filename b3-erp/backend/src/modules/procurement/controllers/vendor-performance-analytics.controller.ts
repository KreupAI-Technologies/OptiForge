import {
  Controller,
  Get,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { VendorPerformanceAnalyticsService } from '../services/vendor-performance-analytics.service';

@Controller('procurement/vendor-performance')
export class VendorPerformanceAnalyticsController {
  constructor(
    private readonly service: VendorPerformanceAnalyticsService,
  ) {}

  /** ?period=month|quarter|year (default quarter), ?category= vendor category. */
  @Get('overview')
  @HttpCode(HttpStatus.OK)
  async overview(@Query('period') period?: string, @Query('category') category?: string) {
    return this.service.overview(period || 'quarter', category);
  }
}
