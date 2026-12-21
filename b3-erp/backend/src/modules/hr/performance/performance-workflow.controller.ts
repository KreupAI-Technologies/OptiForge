import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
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
import { GoalScope } from './goal-view';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { AUTHENTICATED, hasPermission } from '../../../common/access/access-policy';

type Caller = { user?: { isSystemAdmin?: boolean; permissions?: string[] } };

/** HR officers (confidential HR access) see and act on every review. */
function hrOfficer(req: Caller): boolean {
  const u = req?.user;
  return !!u && (!!u.isSystemAdmin || hasPermission(u.permissions, 'HR_CONFIDENTIAL_VIEW'));
}

/**
 * Review cycles and reviews are confidential HR records (HR_CONFIDENTIAL_*, see
 * access-policy). The employee's and the reviewer's own steps are open to every
 * signed-in user and checked against the review in the service.
 */
@ApiTags('HR - Performance Workflow')
@Controller('hr/performance')
export class PerformanceWorkflowController {
  constructor(private readonly service: PerformanceWorkflowService) {}

  @Get('my-reviews')
  @Permissions(AUTHENTICATED)
  myReviews() {
    return this.service.myReviews();
  }

  @Get('manager-queue')
  @Permissions(AUTHENTICATED)
  managerQueue(@Req() req: Caller) {
    return this.service.managerQueue(hrOfficer(req));
  }

  @Get('peer-requests')
  @Permissions(AUTHENTICATED)
  peerRequests() {
    return this.service.peerRequests();
  }

  @Get('reviews/:id/peer-feedback')
  @Permissions(AUTHENTICATED)
  reviewPeerFeedback(@Param('id') id: string, @Req() req: Caller) {
    return this.service.reviewPeerFeedback(id, hrOfficer(req));
  }

  @Post('reviews/:id/peer-feedback')
  @Permissions(AUTHENTICATED)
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
  @Permissions(AUTHENTICATED)
  selfAssessment(@Param('id') id: string, @Body() body: SelfAssessmentDto, @Req() req: Caller) {
    return this.service.selfAssessment(id, body, hrOfficer(req));
  }

  @Post('reviews/:id/manager-review')
  @Permissions(AUTHENTICATED)
  managerReview(@Param('id') id: string, @Body() body: ManagerReviewDto, @Req() req: Caller) {
    return this.service.managerReview(id, body, hrOfficer(req));
  }

  @Post('reviews/:id/finalize')
  finalize(@Param('id') id: string, @Body() body: FinalizeReviewDto) {
    return this.service.finalize(id, body);
  }

  @Post('reviews/:id/acknowledge')
  @Permissions(AUTHENTICATED)
  acknowledge(@Param('id') id: string, @Body() body: AcknowledgeDto, @Req() req: Caller) {
    return this.service.acknowledge(id, body?.remarks, hrOfficer(req));
  }

  @Post('reviews/:id/cancel')
  cancel(@Param('id') id: string, @Body() body: ReasonDto) {
    return this.service.cancel(id, body.reason);
  }

  // Goals stay at the ordinary HR level they had before.
  @Get('goals')
  @Permissions('HR_VIEW')
  goals(@Query('scope') scope?: string) {
    const allowed: GoalScope[] = ['mine', 'team', 'department', 'all'];
    if (scope && !allowed.includes(scope as GoalScope))
      throw new BadRequestException(`scope must be one of ${allowed.join(', ')}`);
    return this.service.goalList((scope as GoalScope) || 'all');
  }

  @Post('goals/:id/progress')
  @Permissions('HR_CREATE')
  goalProgress(@Param('id') id: string, @Body() body: GoalProgressDto) {
    return this.service.goalProgress(id, body);
  }
}
