import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  AcknowledgeDto,
  FinalizeReviewDto,
  GoalProgressDto,
  LaunchCycleDto,
  ManagerReviewDto,
  PeerFeedbackDto,
  ReasonDto,
  SelfAssessmentDto,
} from './performance-workflow.dto';
import { PerformanceWorkflowService } from './performance-workflow.service';

@ApiTags('HR - Performance Workflow')
@Controller('hr/performance')
export class PerformanceWorkflowController {
  constructor(private readonly service: PerformanceWorkflowService) {}

  @Get('my-reviews')
  myReviews() {
    return this.service.myReviews();
  }

  @Get('manager-queue')
  managerQueue() {
    return this.service.managerQueue();
  }

  @Get('peer-requests')
  peerRequests() {
    return this.service.peerRequests();
  }

  @Get('reviews/:id/peer-feedback')
  reviewPeerFeedback(@Param('id') id: string) {
    return this.service.reviewPeerFeedback(id);
  }

  @Post('reviews/:id/peer-feedback')
  peerFeedback(@Param('id') id: string, @Body() body: PeerFeedbackDto) {
    return this.service.peerFeedback(id, body);
  }

  @Get('cycles/:id/reviews')
  cycleReviews(@Param('id') id: string) {
    return this.service.cycleReviews(id);
  }

  @Post('cycles/:id/launch')
  launch(@Param('id') id: string, @Body() body: LaunchCycleDto) {
    return this.service.launch(id, body);
  }

  @Post('cycles/:id/close')
  close(@Param('id') id: string) {
    return this.service.close(id);
  }

  @Post('reviews/:id/self-assessment')
  selfAssessment(@Param('id') id: string, @Body() body: SelfAssessmentDto) {
    return this.service.selfAssessment(id, body);
  }

  @Post('reviews/:id/manager-review')
  managerReview(@Param('id') id: string, @Body() body: ManagerReviewDto) {
    return this.service.managerReview(id, body);
  }

  @Post('reviews/:id/finalize')
  finalize(@Param('id') id: string, @Body() body: FinalizeReviewDto) {
    return this.service.finalize(id, body);
  }

  @Post('reviews/:id/acknowledge')
  acknowledge(@Param('id') id: string, @Body() body: AcknowledgeDto) {
    return this.service.acknowledge(id, body?.remarks);
  }

  @Post('reviews/:id/cancel')
  cancel(@Param('id') id: string, @Body() body: ReasonDto) {
    return this.service.cancel(id, body.reason);
  }

  @Post('goals/:id/progress')
  goalProgress(@Param('id') id: string, @Body() body: GoalProgressDto) {
    return this.service.goalProgress(id, body);
  }
}
