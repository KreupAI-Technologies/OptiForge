import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SupportAutomationEngineService } from '../services/support-automation-engine.service';
import {
  AssignmentSettingsDto,
  AutomationTicketDto,
  SendReplyDto,
  SuggestReplyDto,
  TemplateFeedbackDto,
} from '../dto/support-automation.dto';

/** Testing and running support automation against tickets; assignment settings. */
@ApiTags('Support Automation')
@Controller('support/automation/engine')
export class SupportAutomationEngineController {
  constructor(private readonly engine: SupportAutomationEngineService) {}

  @Get('assignment-settings')
  settings() {
    return this.engine.getSettings();
  }

  @Put('assignment-settings')
  saveSettings(@Body() dto: AssignmentSettingsDto) {
    return this.engine.saveSettings(dto);
  }

  /** Dry run of an automation rule against a ticket. */
  @Post('rules/:id/test')
  testRule(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AutomationTicketDto) {
    return this.engine.testRule(id, dto.ticketId);
  }

  /** Applies an automation rule's actions to a ticket when its conditions hold. */
  @Post('rules/:id/run')
  runRule(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AutomationTicketDto) {
    return this.engine.runRule(id, dto.ticketId);
  }

  /** Which agent an assignment rule would pick for a ticket. */
  @Post('assignment-rules/:id/test')
  testAssignment(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AutomationTicketDto) {
    return this.engine.testAssignmentRule(id, dto.ticketId);
  }

  /** Runs auto-assignment on one ticket now. */
  @Post('tickets/:ticketId/auto-assign')
  autoAssign(@Param('ticketId', ParseUUIDPipe) ticketId: string) {
    return this.engine.autoAssign(ticketId);
  }

  /** A reply drafted from response templates and knowledge articles. */
  @Post('suggest-reply')
  suggest(@Body() dto: SuggestReplyDto) {
    return this.engine.suggestReply(dto.ticketId, dto.tone);
  }

  /** Posts the reply on the ticket (customer-visible) and counts the template use. */
  @Post('send-reply')
  send(@Body() dto: SendReplyDto) {
    return this.engine.sendReply(dto.ticketId, dto.content, dto.templateId);
  }

  @Post('templates/:id/feedback')
  feedback(@Param('id', ParseUUIDPipe) id: string, @Body() dto: TemplateFeedbackDto) {
    return this.engine.templateFeedback(id, dto.helpful);
  }
}
