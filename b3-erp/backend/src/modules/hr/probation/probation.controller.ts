import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  ApproveConfirmationDto,
  CompleteReviewDto,
  RecommendDto,
  RejectConfirmationDto,
  RequestFeedbackDto,
  RescheduleReviewDto,
  ScheduleReviewDto,
  SubmitFeedbackDto,
} from './probation.dto';
import { ProbationService } from './probation.service';

@ApiTags('HR - Probation')
@Controller('hr/probation')
export class ProbationController {
  constructor(private readonly service: ProbationService) {}

  /** Employees on probation with end date, reviews, feedback and status. */
  @Get('probationers')
  probationers() {
    return this.service.probationers();
  }

  @Get('reviews')
  reviews() {
    return this.service.reviews();
  }

  @Post('employees/:employeeId/reviews')
  scheduleReview(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body() body: ScheduleReviewDto,
  ) {
    return this.service.scheduleReview(employeeId, body);
  }

  @Post('employees/:employeeId/reviews/standard')
  scheduleStandard(@Param('employeeId', ParseUUIDPipe) employeeId: string) {
    return this.service.scheduleStandard(employeeId);
  }

  @Post('reviews/:id/reschedule')
  reschedule(@Param('id', ParseUUIDPipe) id: string, @Body() body: RescheduleReviewDto) {
    return this.service.rescheduleReview(id, body);
  }

  @Post('reviews/:id/complete')
  complete(@Param('id', ParseUUIDPipe) id: string, @Body() body: CompleteReviewDto) {
    return this.service.completeReview(id, body);
  }

  @Get('feedback')
  feedback() {
    return this.service.feedback();
  }

  @Post('feedback')
  requestFeedback(@Body() body: RequestFeedbackDto) {
    return this.service.requestFeedback(body);
  }

  @Post('feedback/:id/submit')
  submitFeedback(@Param('id', ParseUUIDPipe) id: string, @Body() body: SubmitFeedbackDto) {
    return this.service.submitFeedback(id, body);
  }

  @Get('confirmations')
  confirmations() {
    return this.service.confirmations();
  }

  @Post('employees/:employeeId/recommendation')
  recommend(@Param('employeeId', ParseUUIDPipe) employeeId: string, @Body() body: RecommendDto) {
    return this.service.recommend(employeeId, body);
  }

  @Post('confirmations/:id/approve')
  approve(@Param('id', ParseUUIDPipe) id: string, @Body() body: ApproveConfirmationDto) {
    return this.service.approveConfirmation(id, body);
  }

  @Post('confirmations/:id/reject')
  reject(@Param('id', ParseUUIDPipe) id: string, @Body() body: RejectConfirmationDto) {
    return this.service.rejectConfirmation(id, body);
  }
}
