import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  AddMyDocumentDto,
  ApplyMyLeaveDto,
  MyCertificateRequestDto,
  MyEnrolDto,
  MyNoteDto,
  UpdateMyContactDto,
} from './employee-self-service.dto';
import { EmployeeSelfServiceService } from './employee-self-service.service';

/**
 * Employee self-service (hr/me): open to every signed-in user, and every
 * route works only on the employee record linked to that user.
 */
@ApiTags('HR - Employee Self-Service')
@Controller('hr/me')
export class EmployeeSelfServiceController {
  constructor(private readonly service: EmployeeSelfServiceService) {}

  @Get()
  profile(@Req() req: any) {
    return this.service.getProfile(req.user ?? {});
  }

  @Put('contact')
  updateContact(@Req() req: any, @Body() body: UpdateMyContactDto) {
    return this.service.updateContact(req.user ?? {}, body);
  }

  @Get('leave')
  leave(@Req() req: any) {
    return this.service.getLeave(req.user ?? {});
  }

  @Post('leave')
  applyLeave(@Req() req: any, @Body() body: ApplyMyLeaveDto) {
    return this.service.applyLeave(req.user ?? {}, body);
  }

  @Post('leave/:id/submit')
  submitLeave(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.submitLeave(req.user ?? {}, id);
  }

  @Post('leave/:id/cancel')
  cancelLeave(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: MyNoteDto) {
    return this.service.cancelLeave(req.user ?? {}, id, body?.reason);
  }

  @Get('payslips')
  payslips(@Req() req: any) {
    return this.service.getPayslips(req.user ?? {});
  }

  @Get('payslips/:id')
  payslip(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getPayslip(req.user ?? {}, id);
  }

  @Get('attendance')
  attendance(@Req() req: any, @Query('month') month?: string) {
    return this.service.getAttendance(req.user ?? {}, month);
  }

  @Get('documents')
  documents(@Req() req: any) {
    return this.service.getDocuments(req.user ?? {});
  }

  @Post('documents')
  addDocument(@Req() req: any, @Body() body: AddMyDocumentDto) {
    return this.service.addDocument(req.user ?? {}, body);
  }

  @Get('requests')
  requests(@Req() req: any) {
    return this.service.getRequests(req.user ?? {});
  }

  @Post('requests')
  addRequest(@Req() req: any, @Body() body: MyCertificateRequestDto) {
    return this.service.addRequest(req.user ?? {}, body);
  }

  @Get('training')
  training(@Req() req: any) {
    return this.service.getTraining(req.user ?? {});
  }

  @Post('training/:programId/enrol')
  enrol(@Req() req: any, @Param('programId', ParseUUIDPipe) programId: string, @Body() body: MyEnrolDto) {
    return this.service.enrol(req.user ?? {}, programId, body?.scheduleId);
  }
}
