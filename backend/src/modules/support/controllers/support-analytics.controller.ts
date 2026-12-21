import { Controller, Get, Header, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SupportAnalyticsService } from '../services/support-analytics.service';
import { SupportAnalyticsQueryDto } from '../dto/support-analytics.dto';

/** Support analytics from ticket data, and the tickets behind them as CSV. */
@ApiTags('Support Analytics')
@Controller('support/analytics')
export class SupportAnalyticsController {
  constructor(private readonly analytics: SupportAnalyticsService) {}

  @Get()
  get(@Query() q: SupportAnalyticsQueryDto) {
    return this.analytics.analytics(q);
  }

  @Get('export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="support-tickets.csv"')
  export(@Query() q: SupportAnalyticsQueryDto) {
    return this.analytics.exportCsv(q);
  }

  /** A report template's data for the range (preview). */
  @Get('reports/:templateId')
  preview(@Param('templateId', ParseUUIDPipe) id: string, @Query() q: SupportAnalyticsQueryDto) {
    return this.analytics.previewReport(id, q);
  }

  /** Generates a report template as CSV and stamps when it was generated. */
  @Post('reports/:templateId/generate')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="support-report.csv"')
  generate(@Param('templateId', ParseUUIDPipe) id: string, @Query() q: SupportAnalyticsQueryDto) {
    return this.analytics.generateReport(id, q);
  }
}
