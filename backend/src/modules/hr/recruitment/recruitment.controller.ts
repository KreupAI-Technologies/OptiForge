import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { RecruitmentService } from './recruitment.service';
import {
  CreateCandidateDto,
  CreateOfferDto,
  CreateRequisitionDto,
  HireCandidateDto,
  InterviewFeedbackDto,
  InterviewOutcomeDto,
  MoveCandidateDto,
  OptionalReasonDto,
  ReasonDto,
  RescheduleInterviewDto,
  ScheduleInterviewDto,
  UpdateCandidateDto,
  UpdateOfferDto,
  UpdateRequisitionDto,
} from './recruitment.dto';

/** Recruitment: requisitions, candidates, interviews, offers and hire. */
@ApiTags('HR - Recruitment')
@Controller('hr/recruitment')
export class RecruitmentController {
  constructor(private readonly service: RecruitmentService) {}

  @Get('summary')
  summary() {
    return this.service.summary();
  }

  // Requisitions
  @Get('requisitions')
  listRequisitions(@Query('status') status?: string) {
    return this.service.listRequisitions(status);
  }

  @Get('requisitions/:id')
  getRequisition(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getRequisition(id);
  }

  @Post('requisitions')
  createRequisition(@Body() dto: CreateRequisitionDto) {
    return this.service.createRequisition(dto);
  }

  @Put('requisitions/:id')
  updateRequisition(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRequisitionDto) {
    return this.service.updateRequisition(id, dto);
  }

  @Delete('requisitions/:id')
  deleteRequisition(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.deleteRequisition(id);
  }

  @Post('requisitions/:id/submit')
  submitRequisition(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.submitRequisition(id);
  }

  @Post('requisitions/:id/approve')
  approveRequisition(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.approveRequisition(id);
  }

  @Post('requisitions/:id/reject')
  rejectRequisition(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.service.rejectRequisition(id, dto.reason);
  }

  @Post('requisitions/:id/hold')
  holdRequisition(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.holdRequisition(id);
  }

  @Post('requisitions/:id/reopen')
  reopenRequisition(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.reopenRequisition(id);
  }

  @Post('requisitions/:id/cancel')
  cancelRequisition(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.service.cancelRequisition(id, dto.reason);
  }

  // Candidates
  @Get('candidates')
  listCandidates(
    @Query('requisitionId') requisitionId?: string,
    @Query('stage') stage?: string,
    @Query('search') search?: string,
  ) {
    return this.service.listCandidates({ requisitionId, stage, search });
  }

  @Get('candidates/:id')
  getCandidate(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.candidateDetail(id);
  }

  @Post('candidates')
  addCandidate(@Body() dto: CreateCandidateDto) {
    return this.service.addCandidate(dto);
  }

  @Put('candidates/:id')
  updateCandidate(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCandidateDto) {
    return this.service.updateCandidate(id, dto);
  }

  @Post('candidates/:id/move')
  moveCandidate(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MoveCandidateDto) {
    return this.service.moveCandidate(id, dto.stage, dto.notes);
  }

  @Post('candidates/:id/reject')
  rejectCandidate(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.service.rejectCandidate(id, dto.reason);
  }

  @Post('candidates/:id/withdraw')
  withdrawCandidate(@Param('id', ParseUUIDPipe) id: string, @Body() dto: OptionalReasonDto) {
    return this.service.withdrawCandidate(id, dto.reason);
  }

  @Post('candidates/:id/interviews')
  scheduleInterview(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ScheduleInterviewDto) {
    return this.service.scheduleInterview(id, dto);
  }

  @Post('candidates/:id/offers')
  createOffer(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateOfferDto) {
    return this.service.createOffer(id, dto);
  }

  @Post('candidates/:id/hire')
  hire(@Param('id', ParseUUIDPipe) id: string, @Body() dto: HireCandidateDto) {
    return this.service.hire(id, dto);
  }

  // Interviews
  @Get('interviews')
  listInterviews(
    @Query('candidateId') candidateId?: string,
    @Query('status') status?: string,
    @Query('upcoming') upcoming?: string,
  ) {
    return this.service.listInterviews({ candidateId, status, upcoming: upcoming === 'true' });
  }

  @Put('interviews/:id')
  rescheduleInterview(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RescheduleInterviewDto) {
    return this.service.rescheduleInterview(id, dto);
  }

  @Post('interviews/:id/feedback')
  recordFeedback(@Param('id', ParseUUIDPipe) id: string, @Body() dto: InterviewFeedbackDto) {
    return this.service.recordFeedback(id, dto);
  }

  @Post('interviews/:id/close')
  closeInterview(@Param('id', ParseUUIDPipe) id: string, @Body() dto: InterviewOutcomeDto) {
    return this.service.closeInterview(id, dto.status);
  }

  // Offers
  @Get('offers')
  listOffers(@Query('status') status?: string) {
    return this.service.listOffers(status);
  }

  @Put('offers/:id')
  updateOffer(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateOfferDto) {
    return this.service.updateOffer(id, dto);
  }

  /** Releasing an offer commits the company: an approval. */
  @Post('offers/:id/send')
  @Permissions('HR_CONFIDENTIAL_APPROVE')
  sendOffer(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.sendOffer(id);
  }

  @Post('offers/:id/accept')
  acceptOffer(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.acceptOffer(id);
  }

  @Post('offers/:id/decline')
  declineOffer(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.service.declineOffer(id, dto.reason);
  }

  @Post('offers/:id/withdraw')
  withdrawOffer(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.service.withdrawOffer(id, dto.reason);
  }
}
