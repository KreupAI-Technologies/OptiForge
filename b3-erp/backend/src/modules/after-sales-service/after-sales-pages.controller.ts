import { Body, Controller, Get, NotFoundException, Param, Post, Put, Req } from '@nestjs/common';
import { AfterSalesOverviewService } from './services/after-sales-overview.service';
import { MovementKind, PartsMovementService } from './services/parts-movement.service';
import { ServiceAnalyticsService } from './services/service-analytics.service';
import { ServiceFeedbackService } from './services/service-feedback.service';
import { TroubleshootingService } from './services/troubleshooting.service';

/**
 * Additive controllers backing after-sales-service frontend pages that had
 * no fitting endpoint. Static list routes only; grouped by feature so each
 * maps cleanly to one page. Registered in AfterSalesServiceModule.
 */

@Controller('after-sales/feedback')
export class AfterSalesFeedbackController {
  constructor(private readonly feedback: ServiceFeedbackService) {}

  @Get('complaints')
  complaints() {
    return this.feedback.getComplaints();
  }

  @Get('ratings')
  ratings() {
    return this.feedback.getRatings();
  }

  @Get('nps')
  nps() {
    return this.feedback.getNps();
  }

  @Get('surveys')
  surveys() {
    return this.feedback.getSurveys();
  }
}

@Controller('after-sales/parts')
export class AfterSalesPartsController {
  constructor(private readonly parts: PartsMovementService) {}

  @Get('requisitions')
  requisitions() {
    return this.parts.getRequisitions();
  }

  @Get('consumption')
  consumption() {
    return this.parts.getConsumptions();
  }

  @Get('returns')
  returns() {
    return this.parts.getReturns();
  }

  @Get(':kind/:id')
  one(@Param('kind') kind: string, @Param('id') id: string) {
    return this.parts.get(toKind(kind), id);
  }

  @Post(':kind')
  create(@Param('kind') kind: string, @Body() body: Record<string, any>, @Req() req: any) {
    return this.parts.create(toKind(kind), body ?? {}, req.user?.username ?? req.user?.id);
  }

  @Put(':kind/:id')
  update(
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Body() body: Record<string, any>,
    @Req() req: any,
  ) {
    return this.parts.update(toKind(kind), id, body ?? {}, req.user?.username ?? req.user?.id);
  }
}

/** URL segment (as the pages use it) to record kind. */
function toKind(segment: string): MovementKind {
  const kinds: Record<string, MovementKind> = {
    requisitions: 'requisition',
    consumption: 'consumption',
    returns: 'return',
  };
  const kind = kinds[segment];
  if (!kind) {
    throw new NotFoundException(`Unknown parts record type ${segment}`);
  }
  return kind;
}

@Controller('after-sales/analytics')
export class AfterSalesAnalyticsController {
  constructor(private readonly analytics: ServiceAnalyticsService) {}

  @Get('technicians')
  technicians() {
    return this.analytics.getTechnicians();
  }

  @Get('ftf')
  ftf() {
    return this.analytics.getFtfRecords();
  }

  @Get('reports')
  reports() {
    return this.analytics.getScheduledReports();
  }
}

@Controller('after-sales/troubleshooting')
export class AfterSalesTroubleshootingController {
  constructor(private readonly troubleshooting: TroubleshootingService) {}

  @Get()
  guides() {
    return this.troubleshooting.getGuides();
  }
}

@Controller('after-sales/overview')
export class AfterSalesOverviewController {
  constructor(private readonly overview: AfterSalesOverviewService) {}

  @Get()
  getOverview() {
    return this.overview.getOverview();
  }

  @Get('sla-live')
  getSlaLive() {
    return this.overview.getSlaLive();
  }
}
