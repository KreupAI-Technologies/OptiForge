import { Controller, Get, Req } from '@nestjs/common';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  /**
   * Cross-module aggregate KPI counts for the root and /dashboard landing pages.
   * GET /api/v1/dashboard/overview
   */
  @Get('overview')
  getOverview(@Req() req: { user?: { permissions?: string[] } }) {
    // Only modules the caller may open contribute counts and activity.
    return this.dashboardService.getOverview(new Date(), req.user?.permissions ?? []);
  }
}
