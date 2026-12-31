import { Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AssignSupportTicketDto,
  CreateSupportTicketDto,
  EscalateSupportTicketDto,
  RateSupportTicketDto,
  ResolveSupportTicketDto,
  SupportTicketCommentDto,
  SupportTicketOptionalReasonDto,
  SupportTicketReasonDto,
  UpdateSupportTicketDto,
} from '../dto/support-ticket.dto';
import { SupportDeskService } from '../services/support-desk.service';
import { SupportAutomationEngineService } from '../services/support-automation-engine.service';

/** Support desk tickets and their SLA clock. Company comes from the session. */
@ApiTags('Support')
@ApiBearerAuth()
@Controller('support')
export class SupportTicketsController {
  constructor(
    private readonly desk: SupportDeskService,
    private readonly automation: SupportAutomationEngineService,
  ) {}

  /**
   * status, priority, sla: one or several, comma separated. Every match comes
   * back; with page (1-based) and pageSize, one page as { items, total, page, pageSize }.
   */
  @Get('tickets')
  list(
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('channel') channel?: string,
    @Query('assignedAgentId') assignedAgentId?: string,
    @Query('customerId') customerId?: string,
    @Query('sla') sla?: string,
    @Query('escalated') escalated?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    const filters = {
      status,
      priority,
      channel,
      assignedAgentId,
      customerId,
      sla,
      escalated: escalated === 'true',
      search,
    };
    return page
      ? this.desk.listPage(filters, Number(page), Number(pageSize) || undefined)
      : this.desk.list(filters);
  }

  @Get('sla/dashboard')
  slaDashboard() {
    return this.desk.slaDashboard();
  }

  /** Flag breaches and escalate by the SLA settings' escalation steps. */
  @Post('sla/run-checks')
  runSlaChecks() {
    return this.desk.runSlaChecks();
  }

  /** Agents with their live ticket load and results. */
  @Get('agent-stats')
  agentStats() {
    return this.desk.agentStats();
  }

  /** Categories with their routing and live ticket figures. */
  @Get('ticket-category-stats')
  categoryStats() {
    return this.desk.categoryStats();
  }

  @Get('tickets/:id')
  get(@Param('id') id: string) {
    return this.desk.get(id);
  }

  @Post('tickets')
  async create(@Body() body: CreateSupportTicketDto) {
    const created = await this.desk.create(body);
    // Auto-assignment and "Ticket Created" automation rules; failures are logged, not raised.
    await this.automation.onTicketCreated(created.id);
    return this.desk.get(created.id);
  }

  /** Makes a person's change, then runs the rules that wait for one. */
  private async changed<T>(id: string, change: () => Promise<T>) {
    const before = await this.automation.statusOf(id);
    const result = await change();
    return (await this.automation.onTicketChanged(id, before)) ? this.desk.get(id) : result;
  }

  @Put('tickets/:id')
  update(@Param('id') id: string, @Body() body: UpdateSupportTicketDto) {
    return this.changed(id, () => this.desk.update(id, body));
  }

  @Post('tickets/:id/assign-to-me')
  assignToMe(@Param('id') id: string) {
    return this.changed(id, () => this.desk.assignToMe(id));
  }

  @Patch('tickets/:id/assign')
  assign(@Param('id') id: string, @Body() body: AssignSupportTicketDto) {
    return this.changed(id, () => this.desk.assign(id, body.agentId, body.team));
  }

  @Post('tickets/:id/start')
  start(@Param('id') id: string) {
    return this.changed(id, () => this.desk.start(id));
  }

  @Post('tickets/:id/pending')
  pend(@Param('id') id: string, @Body() body: SupportTicketReasonDto) {
    return this.changed(id, () => this.desk.pend(id, body.reason));
  }

  @Post('tickets/:id/comments')
  comment(@Param('id') id: string, @Body() body: SupportTicketCommentDto) {
    return this.changed(id, () => this.desk.comment(id, body.content, !!body.internal));
  }

  @Post('tickets/:id/resolve')
  resolve(@Param('id') id: string, @Body() body: ResolveSupportTicketDto) {
    return this.changed(id, () => this.desk.resolve(id, body.resolution, body.notes));
  }

  @Post('tickets/:id/close')
  close(@Param('id') id: string, @Body() body: SupportTicketOptionalReasonDto) {
    return this.changed(id, () => this.desk.close(id, body.reason));
  }

  @Post('tickets/:id/reopen')
  reopen(@Param('id') id: string, @Body() body: SupportTicketReasonDto) {
    return this.changed(id, () => this.desk.reopen(id, body.reason));
  }

  @Post('tickets/:id/cancel')
  cancel(@Param('id') id: string, @Body() body: SupportTicketReasonDto) {
    return this.changed(id, () => this.desk.cancel(id, body.reason));
  }

  @Post('tickets/:id/escalate')
  escalate(@Param('id') id: string, @Body() body: EscalateSupportTicketDto) {
    return this.changed(id, () => this.desk.escalate(id, body.reason, body.escalateTo));
  }

  @Post('tickets/:id/csat')
  rate(@Param('id') id: string, @Body() body: RateSupportTicketDto) {
    return this.changed(id, () => this.desk.rate(id, body.score, body.feedback));
  }
}
