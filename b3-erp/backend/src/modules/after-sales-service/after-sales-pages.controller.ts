import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { KnowledgeVoteDto, TroubleshootingGuideDto } from './dto/knowledge.dto';
import { KnowledgeVoteService } from './knowledge/knowledge-vote.service';
import {
  AssignComplaintDto,
  ComplaintNoteDto,
  CreateComplaintDto,
  CreateNpsDto,
  CreateRatingDto,
  CreateSurveyDto,
  OptionalNoteDto,
  SurveyResponseDto,
  UpdateSurveyDto,
} from './dto/feedback.dto';
import { AfterSalesOverviewService } from './services/after-sales-overview.service';
import { MovementKind, PartsMovementService } from './services/parts-movement.service';
import { PartsRequisitionService } from './services/parts-requisition.service';
import {
  IssueRequisitionDto,
  RaiseRequisitionDto,
  RequisitionDecisionDto,
} from './dto/parts-requisition.dto';
import { ServiceAnalyticsService } from './services/service-analytics.service';
import { ServiceReportsService } from './services/service-reports.service';
import { CreateReportScheduleDto, UpdateReportScheduleDto } from './dto/report-schedule.dto';
import {
  ReportFormat,
  contentTypeFor,
  fileExtensionFor,
  safeFileName,
} from '../../common/utils/report-render.util';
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

  @Get('summary')
  summary() {
    return this.feedback.summary();
  }

  @Get('complaints')
  complaints() {
    return this.feedback.getComplaints();
  }

  @Post('complaints')
  createComplaint(@Body() body: CreateComplaintDto) {
    return this.feedback.createComplaint(body);
  }

  @Post('complaints/:id/acknowledge')
  acknowledge(@Param('id') id: string) {
    return this.feedback.acknowledge(id);
  }

  @Post('complaints/:id/assign')
  assign(@Param('id') id: string, @Body() body: AssignComplaintDto) {
    return this.feedback.assignComplaint(id, body.assignedTo);
  }

  @Post('complaints/:id/start')
  start(@Param('id') id: string) {
    return this.feedback.startComplaint(id);
  }

  @Post('complaints/:id/resolve')
  resolve(@Param('id') id: string, @Body() body: ComplaintNoteDto) {
    return this.feedback.resolveComplaint(id, body.text);
  }

  @Post('complaints/:id/close')
  close(@Param('id') id: string, @Body() body: OptionalNoteDto) {
    return this.feedback.closeComplaint(id, body.text);
  }

  @Post('complaints/:id/reopen')
  reopen(@Param('id') id: string, @Body() body: ComplaintNoteDto) {
    return this.feedback.reopenComplaint(id, body.text);
  }

  @Get('ratings')
  ratings() {
    return this.feedback.getRatings();
  }

  @Post('ratings')
  createRating(@Body() body: CreateRatingDto) {
    return this.feedback.createRating(body);
  }

  @Get('nps')
  nps() {
    return this.feedback.getNps();
  }

  @Post('nps')
  createNps(@Body() body: CreateNpsDto) {
    return this.feedback.createNps(body);
  }

  @Get('surveys')
  surveys() {
    return this.feedback.getSurveys();
  }

  @Post('surveys')
  createSurvey(@Body() body: CreateSurveyDto) {
    return this.feedback.createSurvey(body);
  }

  @Get('surveys/:id')
  survey(@Param('id') id: string) {
    return this.feedback.getSurvey(id);
  }

  @Put('surveys/:id')
  updateSurvey(@Param('id') id: string, @Body() body: UpdateSurveyDto) {
    return this.feedback.updateSurvey(id, body);
  }

  @Post('surveys/:id/activate')
  activateSurvey(@Param('id') id: string) {
    return this.feedback.activateSurvey(id);
  }

  @Post('surveys/:id/close')
  closeSurvey(@Param('id') id: string) {
    return this.feedback.closeSurvey(id);
  }

  @Post('surveys/:id/responses')
  respond(@Param('id') id: string, @Body() body: SurveyResponseDto) {
    return this.feedback.recordSurveyResponse(id, body);
  }
}

@Controller('after-sales/parts')
export class AfterSalesPartsController {
  constructor(
    private readonly parts: PartsMovementService,
    private readonly requisitions_: PartsRequisitionService,
  ) {}

  @Get('requisitions')
  requisitions() {
    return this.parts.getRequisitions();
  }

  /** Raise a requisition from catalog parts (priced and stock-checked from the catalog). */
  @Post('requisitions/raise')
  raise(@Body() body: RaiseRequisitionDto, @Req() req: any) {
    return this.requisitions_.raise(body, req.user?.username ?? req.user?.id);
  }

  @Post('requisitions/:id/approve')
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RequisitionDecisionDto,
    @Req() req: any,
  ) {
    return this.requisitions_.approve(id, req.user?.username ?? req.user?.id, body.note);
  }

  @Post('requisitions/:id/reject')
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RequisitionDecisionDto,
    @Req() req: any,
  ) {
    return this.requisitions_.reject(id, req.user?.username ?? req.user?.id, body.note);
  }

  /**
   * Issue approved quantities from inventory (a posted Material Issue stock
   * entry in the requisition's warehouse); records the consumption against the job.
   */
  @Post('requisitions/:id/issue')
  issue(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: IssueRequisitionDto,
    @Req() req: any,
  ) {
    return this.requisitions_.issue(
      id,
      req.user?.username ?? req.user?.id,
      body.note,
      body.warehouseId,
    );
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
  constructor(
    private readonly analytics: ServiceAnalyticsService,
    private readonly reports_: ServiceReportsService,
  ) {}

  @Get('technicians')
  technicians() {
    return this.analytics.getTechnicians();
  }

  @Get('ftf')
  ftf() {
    return this.analytics.getFtfRecords();
  }

  /** Dashboard over the last `months` calendar months (1-24, default 6). */
  @Get('dashboard')
  dashboard(@Query('months') months?: string) {
    return this.analytics.getDashboard(months ? Number(months) : 6);
  }

  @Get('report-templates')
  reportTemplates() {
    return this.reports_.templates();
  }

  /** Preview a template's dataset for a period. */
  @Get('reports/data')
  async reportData(
    @Query('template') template: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const p = this.reports_.period(from, to);
    return this.reports_.build(template, p.from, p.to);
  }

  /** Download a template for a period as PDF, Excel or CSV. */
  @Get('reports/download')
  async reportDownload(
    @Query('template') template: string,
    @Query('format') format: string,
    @Res({ passthrough: true }) res: Response,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const p = this.reports_.period(from, to);
    const out = await this.reports_.render(template, p.from, p.to, format);
    return this.file(res, out.def.title, out.format, out.buffer);
  }

  @Get('reports')
  reports() {
    return this.reports_.list();
  }

  @Post('reports')
  createReport(@Body() body: CreateReportScheduleDto, @Req() req: any) {
    return this.reports_.create(body, req.user?.username ?? req.user?.id ?? null);
  }

  @Get('reports/:id')
  report(@Param('id', ParseUUIDPipe) id: string) {
    return this.reports_.get(id);
  }

  @Put('reports/:id')
  updateReport(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateReportScheduleDto) {
    return this.reports_.update(id, body);
  }

  @Delete('reports/:id')
  deleteReport(@Param('id', ParseUUIDPipe) id: string) {
    return this.reports_.remove(id);
  }

  @Post('reports/:id/duplicate')
  duplicateReport(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.reports_.duplicate(id, req.user?.username ?? req.user?.id ?? null);
  }

  /** Run a saved report now and email it to its recipients. */
  @Post('reports/:id/run')
  runReport(@Param('id', ParseUUIDPipe) id: string) {
    return this.reports_.run(id);
  }

  @Get('reports/:id/download')
  async downloadReport(
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const out = await this.reports_.download(id);
    return this.file(res, out.schedule.name, out.format, out.buffer);
  }

  private file(res: Response, title: string, format: ReportFormat, buffer: Buffer) {
    res.set({
      'Content-Type': contentTypeFor(format),
      'Content-Disposition': `attachment; filename="${safeFileName(title)}.${fileExtensionFor(format)}"`,
    });
    return new StreamableFile(buffer);
  }
}

@Controller('after-sales/troubleshooting')
export class AfterSalesTroubleshootingController {
  constructor(
    private readonly troubleshooting: TroubleshootingService,
    private readonly votes: KnowledgeVoteService,
  ) {}

  @Get()
  guides(
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('search') search?: string,
  ) {
    return this.troubleshooting.getGuides({ status, category, search });
  }

  /** itemId -> helpful for the signed-in user's votes on guides. */
  @Get('my-votes')
  myVotes(@Req() req: any) {
    return this.votes.myVotes('guide', req.user?.id);
  }

  @Get(':id')
  guide(@Param('id', ParseUUIDPipe) id: string) {
    return this.troubleshooting.get(id);
  }

  @Post()
  create(@Body() body: TroubleshootingGuideDto) {
    return this.troubleshooting.create(body);
  }

  @Put(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: TroubleshootingGuideDto) {
    return this.troubleshooting.update(id, body);
  }

  @Delete(':id')
  archive(@Param('id', ParseUUIDPipe) id: string) {
    return this.troubleshooting.archive(id);
  }

  @Post(':id/view')
  @Permissions('SERVICE_VIEW')
  view(@Param('id', ParseUUIDPipe) id: string) {
    return this.troubleshooting.view(id);
  }

  @Post(':id/vote')
  @Permissions('SERVICE_VIEW')
  async vote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: KnowledgeVoteDto,
    @Req() req: any,
  ) {
    const result = await this.votes.vote('guide', id, req.user, body.helpful);
    const guide = await this.troubleshooting.refreshSuccessRate(id);
    return { ...result, successRate: Number(guide.successRate) };
  }
}

@Controller('after-sales/overview')
export class AfterSalesOverviewController {
  constructor(private readonly overview: AfterSalesOverviewService) {}

  @Get()
  getOverview() {
    return this.overview.getOverview();
  }

  @Get('dashboard')
  getDashboard() {
    return this.overview.getDashboard();
  }

  @Get('sla-live')
  getSlaLive() {
    return this.overview.getSlaLive();
  }
}
