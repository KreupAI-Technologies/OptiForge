import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  AssignDto,
  CompleteAuditDto,
  CompleteRegisterDto,
  CompleteRenewalDto,
  FileGrievanceDto,
  FileReturnDto,
  LicenseRenewalDto,
  ResolveDto,
  ViolationActionDto,
} from './compliance-workflow.dto';
import { ComplianceWorkflowService } from './compliance-workflow.service';

@ApiTags('HR - Compliance Workflow')
@Controller('hr/compliance')
export class ComplianceWorkflowController {
  constructor(private readonly service: ComplianceWorkflowService) {}

  @Get('alerts')
  alerts() {
    return this.service.alerts();
  }

  @Post('returns/:id/file')
  fileReturn(@Param('id') id: string, @Body() body: FileReturnDto) {
    return this.service.fileReturn(id, body);
  }

  @Post('licenses/:id/renewal')
  startRenewal(@Param('id') id: string, @Body() body: LicenseRenewalDto) {
    return this.service.startRenewal(id, body);
  }

  @Post('licenses/:id/renewed')
  completeRenewal(@Param('id') id: string, @Body() body: CompleteRenewalDto) {
    return this.service.completeRenewal(id, body);
  }

  @Post('violations/:id/action')
  violationAction(@Param('id') id: string, @Body() body: ViolationActionDto) {
    return this.service.violationAction(id, body);
  }

  @Post('violations/:id/dismiss')
  dismissViolation(@Param('id') id: string, @Body() body: ResolveDto) {
    return this.service.dismissViolation(id, body.resolutionDetails);
  }

  @Post('grievances')
  fileGrievance(@Body() body: FileGrievanceDto) {
    return this.service.fileGrievance(body);
  }

  @Post('grievances/:id/acknowledge')
  acknowledgeGrievance(@Param('id') id: string, @Body() body: AssignDto) {
    return this.service.acknowledgeGrievance(id, body.assignedTo);
  }

  @Post('grievances/:id/resolve')
  resolveGrievance(@Param('id') id: string, @Body() body: ResolveDto) {
    return this.service.resolveGrievance(id, body.resolutionDetails);
  }

  @Post('registers/:id/complete')
  completeRegister(@Param('id') id: string, @Body() body: CompleteRegisterDto) {
    return this.service.completeRegister(id, body.completedOn);
  }

  @Post('audits/:id/complete')
  completeAudit(@Param('id') id: string, @Body() body: CompleteAuditDto) {
    return this.service.completeAudit(id, body);
  }
}
