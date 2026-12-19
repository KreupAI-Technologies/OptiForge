import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { PmAnalyticsService } from '../services/pm-analytics.service';
import { PmAnalyticsConfigService } from '../services/pm-analytics-config.service';
import { SaveAnalyticsConfigDto, ShareAnalyticsDto } from '../dto/pm-analytics-config.dto';

@Controller('project-management/analytics')
export class PmAnalyticsController {
  constructor(
    private readonly analyticsService: PmAnalyticsService,
    private readonly configs: PmAnalyticsConfigService,
  ) {}

  @Get('summary')
  getSummary() {
    return this.analyticsService.getSummary();
  }

  /** Per-project SPI/CPI, milestones, quality, issues and health with portfolio trends. */
  @Get('performance')
  getPerformance() {
    return this.analyticsService.getPerformance();
  }

  /** Saved dashboards, KPI targets, alert thresholds and schedules. kind filters. */
  @Get('configs')
  listConfigs(@Query('kind') kind?: string) {
    return this.configs.list(kind);
  }

  @Post('configs')
  createConfig(@Body() body: SaveAnalyticsConfigDto) {
    return this.configs.save(body);
  }

  @Put('configs/:id')
  updateConfig(@Param('id') id: string, @Body() body: SaveAnalyticsConfigDto) {
    return this.configs.save(body, id);
  }

  @Delete('configs/:id')
  removeConfig(@Param('id') id: string) {
    return this.configs.remove(id);
  }

  /** Emails a scheduled report now. */
  @Post('configs/:id/run')
  runConfig(@Param('id') id: string) {
    return this.configs.runNow(id);
  }

  /** Emails the current analytics summary to the recipients. */
  @Post('share')
  share(@Body() body: ShareAnalyticsDto) {
    return this.configs.share(body);
  }
}
