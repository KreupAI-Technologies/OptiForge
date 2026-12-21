import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  AttendanceDto,
  CompleteDto,
  DecisionDto,
  EnrolDto,
  RejectDto,
} from './training-workflow.dto';
import { TrainingWorkflowService } from './training-workflow.service';

@ApiTags('HR - Training Workflow')
@Controller('hr/training')
export class TrainingWorkflowController {
  constructor(private readonly service: TrainingWorkflowService) {}

  @Post('programs/:id/publish')
  publish(@Param('id') id: string) {
    return this.service.publish(id);
  }

  @Post('programs/:id/close')
  close(@Param('id') id: string) {
    return this.service.close(id);
  }

  @Post('programs/:id/enrol')
  enrol(@Param('id') id: string, @Body() body: EnrolDto) {
    return this.service.enrol(id, body);
  }

  @Post('enrollments/:id/approve')
  approve(@Param('id') id: string, @Body() body: DecisionDto) {
    return this.service.approve(id, body?.note);
  }

  @Post('enrollments/:id/reject')
  reject(@Param('id') id: string, @Body() body: RejectDto) {
    return this.service.reject(id, body.reason);
  }

  @Post('enrollments/:id/cancel')
  cancel(@Param('id') id: string, @Body() body: DecisionDto) {
    return this.service.cancel(id, body?.note);
  }

  @Get('enrollments/:id/attendance')
  attendanceFor(@Param('id') id: string) {
    return this.service.attendanceFor(id);
  }

  @Post('enrollments/:id/attendance')
  markAttendance(@Param('id') id: string, @Body() body: AttendanceDto) {
    return this.service.markAttendance(id, body);
  }

  @Post('enrollments/:id/complete')
  complete(@Param('id') id: string, @Body() body: CompleteDto) {
    return this.service.complete(id, body);
  }
}
