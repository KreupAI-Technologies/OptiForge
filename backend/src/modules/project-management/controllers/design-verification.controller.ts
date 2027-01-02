import { Controller, Get, Post, Patch, Body, Param, Query } from '@nestjs/common';
import { ClientApprovalService } from '../services/client-approval.service';
import { RequestClientApprovalDto } from '../dto/pm-execution.dto';
import { DesignVerificationService, DrawingLine } from '../services/design-verification.service';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { DiscrepancyLog } from '../../project/entities/discrepancy-log.entity';
import { SiteSurvey } from '../../project/entities/site-survey.entity';
import { SessionActor } from '../../../common/decorators/session-actor.decorator';

@Controller('api/design-verification')
export class DesignVerificationController {
  constructor(
    private readonly service: DesignVerificationService,
    private readonly clientApprovals: ClientApprovalService,
  ) {}

  @Get('discrepancies/:projectId')
  getDiscrepancies(@Param('projectId') projectId: string) {
    return this.service.getDiscrepancies(projectId);
  }

  @Post('discrepancies')
  createDiscrepancy(@Body(new EntityBodyPipe(DiscrepancyLog)) data: any) {
    return this.service.createDiscrepancy(data);
  }

  /** The project's latest drawings (design assets) with verification status. */
  @Get('drawings/:projectId')
  getDrawings(@Param('projectId') projectId: string) {
    return this.service.getProjectDrawings(projectId);
  }

  @Patch('drawings/:id/verify')
  verifyDrawing(@Param('id') id: string, @Body() data: any) {
    return this.service.verifyDrawing(id, data);
  }

  @Patch('discrepancies/:id/resolve')
  resolveDiscrepancy(
    @Param('id') id: string,
    @SessionActor('resolvedBy') resolvedBy: string,
    @Body('notes') notes: string,
  ) {
    return this.service.resolveDiscrepancy(id, resolvedBy, notes);
  }

  @Get('surveys/:projectId')
  getSurveys(@Param('projectId') projectId: string) {
    return this.service.getSurveys(projectId);
  }

  @Post('surveys')
  createSurvey(@Body(new EntityBodyPipe(SiteSurvey)) data: any) {
    return this.service.createSurvey(data);
  }

  @Patch('surveys/:id')
  updateSurvey(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(SiteSurvey, { deny: ['status', 'projectId'] })) data: any,
  ) {
    return this.service.updateSurvey(id, data);
  }

  @Post('surveys/:id/submit')
  submitSurvey(@Param('id') id: string) {
    return this.service.submitSurvey(id);
  }

  /** Mails the client a link to approve a drawing; answers with the link and whether the mail went out. */
  @Post('approvals/request')
  requestClientApproval(@Body() data: RequestClientApprovalDto) {
    return this.clientApprovals.request(data.projectId, data.attachmentId, data.clientEmail);
  }

  /** What was sent to the client of a project, and the answers. */
  @Get('approvals/project/:projectId')
  listClientApprovals(@Param('projectId') projectId: string) {
    return this.clientApprovals.listForProject(projectId);
  }

  @Post('detect/:projectId')
  detect(
    @Param('projectId') projectId: string,
    @Body() body: { drawingRef?: string; lines?: DrawingLine[] },
  ) {
    return this.service.detectDiscrepancies(projectId, body ?? {});
  }
}
