import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Not, Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Employee, EmployeeStatus } from '../entities/employee.entity';
import { PerformanceGoal } from '../entities/performance-goal.entity';
import { sessionEmployee } from '../services/session-employee';
import { GOAL_LEVELS, GOAL_RECORD_TYPES, GoalScope, GoalView, goalsInScope } from './goal-view';
import {
  OverallRating,
  PerformanceReview,
  ReviewCycle as ReviewFrequency,
  ReviewStatus,
  ReviewType,
} from '../entities/performance-review.entity';
import { ReviewCycle } from '../entities/review-cycle.entity';
import {
  FinalizeReviewDto,
  GoalProgressDto,
  LaunchCycleDto,
  ManagerReviewDto,
  PeerFeedbackDto,
  SelfAssessmentDto,
} from './performance-workflow.dto';

/** performance-goals recordType holding colleagues' feedback on a review. */
export const PEER_FEEDBACK = 'peer-feedback';
const actor = () => TenantContext.current()?.username ?? 'system';
const norm = (s?: string | null) =>
  String(s ?? '')
    .trim()
    .toLowerCase();
const isoDate = (d: unknown) => (d ? new Date(d as any).toISOString().slice(0, 10) : null);

/** Employees in these states are reviewed when a cycle is launched for everyone. */
const REVIEWABLE: EmployeeStatus[] = [
  EmployeeStatus.ACTIVE,
  EmployeeStatus.ON_PROBATION,
  EmployeeStatus.ON_LEAVE,
];

export function ratingLabel(r: number): OverallRating {
  if (r >= 4.5) return OverallRating.OUTSTANDING;
  if (r >= 3.5) return OverallRating.EXCEEDS_EXPECTATIONS;
  if (r >= 2.5) return OverallRating.MEETS_EXPECTATIONS;
  if (r >= 1.5) return OverallRating.NEEDS_IMPROVEMENT;
  return OverallRating.UNSATISFACTORY;
}

function frequency(cycleType?: string | null): ReviewFrequency {
  const t = norm(cycleType);
  if (t.startsWith('month')) return ReviewFrequency.MONTHLY;
  if (t.startsWith('quarter')) return ReviewFrequency.QUARTERLY;
  if (t.startsWith('half')) return ReviewFrequency.HALF_YEARLY;
  return ReviewFrequency.ANNUAL;
}

/**
 * A review cycle is launched (draft -> active), which opens one review per
 * employee at the self-assessment stage. The employee rates themselves (1-5),
 * the manager then rates and comments, HR finalises: the final rating is the
 * calibrated one or the self/manager ratings weighted by the cycle, and maps
 * to an overall rating band. The employee acknowledges the result. A cycle
 * closes only once every review in it is completed or cancelled. Every stage
 * change is a conditional update on the current stage.
 */
/** What a colleague sees of an open review when asked for feedback. */
export type PeerRequest = Pick<
  PerformanceReview,
  | 'id'
  | 'reviewNumber'
  | 'employeeName'
  | 'employeeCode'
  | 'department'
  | 'status'
  | 'reviewPeriodFrom'
  | 'reviewPeriodTo'
  | 'scheduledDate'
> & { feedbackGiven: boolean };

@Injectable()
export class PerformanceWorkflowService {
  constructor(
    @InjectRepository(ReviewCycle) private readonly cycles: Repository<ReviewCycle>,
    @InjectRepository(PerformanceReview) private readonly reviews: Repository<PerformanceReview>,
    @InjectRepository(PerformanceGoal) private readonly goals: Repository<PerformanceGoal>,
    private readonly dataSource: DataSource,
  ) {}

  private async cycle(id: string): Promise<ReviewCycle> {
    const c = await this.cycles.findOne({ where: { id } });
    if (!c) throw new NotFoundException('Review cycle not found');
    return c;
  }

  private async review(id: string): Promise<PerformanceReview> {
    const r = await this.reviews.findOne({ where: { id } });
    if (!r) throw new NotFoundException('Performance review not found');
    return r;
  }

  /**
   * The self-assessment and the acknowledgement are the employee's own steps:
   * a signed-in user linked to an employee may only take them on their own
   * review. A login with no employee link may act only as an HR officer.
   */
  private async assertOwnReview(
    r: PerformanceReview,
    step: string,
    hrOfficer = false,
  ): Promise<void> {
    const mine = await this.myEmployeeId();
    if (!mine) {
      if (!hrOfficer)
        throw new ForbiddenException('Your login is not linked to an employee record');
      return;
    }
    if (r.employeeId && mine !== r.employeeId) {
      throw new ForbiddenException(`Only ${r.employeeName || 'the employee'} can submit ${step}`);
    }
  }

  /** Someone who is not an HR officer may act on a review only as its assigned reviewer. */
  private async assertReviewer(r: PerformanceReview): Promise<void> {
    const mine = await this.myEmployeeId();
    if (!mine || !r.reviewerId || r.reviewerId !== mine) {
      throw new ForbiddenException(
        `Only the reviewer of ${r.employeeName || 'this employee'} can do this`,
      );
    }
  }

  /**
   * Open reviews of colleagues the signed-in user can give feedback on (not
   * their own), each with whether they already gave it.
   */
  async peerRequests(): Promise<PeerRequest[]> {
    const ctx = TenantContext.current();
    const open = await this.reviews.find({
      where: {
        status: In([
          ReviewStatus.SCHEDULED,
          ReviewStatus.SELF_ASSESSMENT,
          ReviewStatus.MANAGER_REVIEW,
        ]),
      },
      order: { scheduledDate: 'ASC' },
    });
    const me = await this.myEmployeeId();
    const given = await this.goals.find({ where: { recordType: PEER_FEEDBACK } });
    const mineGiven = new Set(
      given.filter((g) => g.data?.fromUserId === ctx?.userId).map((g) => g.data?.reviewId),
    );
    // Colleagues see who is under review, never the ratings or comments.
    return open
      .filter((r) => !me || r.employeeId !== me)
      .map((r) => ({
        id: r.id,
        reviewNumber: r.reviewNumber,
        employeeName: r.employeeName,
        employeeCode: r.employeeCode,
        department: r.department,
        status: r.status,
        reviewPeriodFrom: r.reviewPeriodFrom,
        reviewPeriodTo: r.reviewPeriodTo,
        scheduledDate: r.scheduledDate,
        feedbackGiven: mineGiven.has(r.id),
      }));
  }

  /** Record a colleague's feedback on an open review; once per person per review, never on one's own. */
  async peerFeedback(id: string, dto: PeerFeedbackDto): Promise<PerformanceGoal> {
    const ctx = TenantContext.current();
    const r = await this.review(id);
    if (
      ![ReviewStatus.SCHEDULED, ReviewStatus.SELF_ASSESSMENT, ReviewStatus.MANAGER_REVIEW].includes(
        r.status,
      )
    ) {
      throw new BadRequestException(`The review is ${r.status}; feedback is closed`);
    }
    const me = await this.myEmployeeId();
    if (me && me === r.employeeId)
      throw new BadRequestException('You cannot give feedback on your own review');
    if (!dto.comments?.trim()) throw new BadRequestException('Add a comment');
    const existing = await this.goals.find({ where: { recordType: PEER_FEEDBACK } });
    if (existing.some((g) => g.data?.reviewId === id && g.data?.fromUserId === ctx?.userId)) {
      throw new ConflictException('You already gave feedback on this review');
    }
    return this.goals.save(
      this.goals.create({
        recordType: PEER_FEEDBACK,
        title: `Peer feedback for ${r.employeeName ?? r.employeeCode ?? 'employee'}`,
        status: 'submitted',
        data: {
          reviewId: id,
          employeeId: r.employeeId,
          fromUserId: ctx?.userId ?? null,
          fromEmployeeId: me,
          fromName: actor(),
          teamwork: dto.teamwork,
          technical: dto.technical,
          communication: dto.communication,
          reliability: dto.reliability,
          comments: dto.comments.trim(),
          submittedAt: new Date().toISOString(),
        },
      } as Partial<PerformanceGoal>),
    );
  }

  /** Feedback colleagues gave on a review (for its reviewer and HR). */
  async reviewPeerFeedback(id: string, hrOfficer = false): Promise<PerformanceGoal[]> {
    const r = await this.review(id);
    if (!hrOfficer) await this.assertReviewer(r);
    const rows = await this.goals.find({
      where: { recordType: PEER_FEEDBACK },
      order: { createdAt: 'ASC' },
    });
    return rows.filter((g) => g.data?.reviewId === id);
  }

  /**
   * The signed-in user's employee id. Logins may carry the employee's id or
   * its employee code (it_users.employeeId), so a code is looked up.
   */
  private async myEmployeeId(): Promise<string | null> {
    if (!TenantContext.current()?.employeeId) return null;
    return (await sessionEmployee(this.dataSource))?.id ?? null;
  }

  /** The signed-in employee's own reviews, newest first. */
  async myReviews(): Promise<PerformanceReview[]> {
    const mine = await this.myEmployeeId();
    if (!mine) return [];
    return this.reviews.find({ where: { employeeId: mine }, order: { createdAt: 'DESC' } });
  }

  /**
   * Reviews waiting for the signed-in manager: at Manager Review and assigned
   * to them (reviewer = their employee record). HR officers with no employee
   * link see every review at that stage. Never their own review.
   */
  async managerQueue(hrOfficer = false): Promise<PerformanceReview[]> {
    const mine = await this.myEmployeeId();
    if (!mine && !hrOfficer) return [];
    const rows = await this.reviews.find({
      where: { status: ReviewStatus.MANAGER_REVIEW },
      order: { scheduledDate: 'ASC' },
    });
    if (!mine) return rows;
    return rows.filter((r) => r.employeeId !== mine && r.reviewerId === mine);
  }

  // ------------------------------------------------------------------ cycles

  async cycleReviews(id: string): Promise<PerformanceReview[]> {
    await this.cycle(id);
    return this.reviews.find({ where: { reviewCycleId: id }, order: { createdAt: 'ASC' } });
  }

  async launch(
    id: string,
    dto: LaunchCycleDto,
  ): Promise<{ cycle: ReviewCycle; created: number; skipped: number }> {
    const c = await this.cycle(id);
    if (!['draft', 'active'].includes(norm(c.status)))
      throw new BadRequestException(
        `${c.cycleName} is ${c.status}; only a draft or active cycle can be launched`,
      );
    if (!c.startDate || !c.endDate)
      throw new BadRequestException('Set the cycle start and end dates first');
    if (isoDate(c.endDate)! < isoDate(c.startDate)!)
      throw new BadRequestException('The cycle ends before it starts');

    return this.dataSource.transaction(async (m) => {
      // Lock the cycle so concurrent launches serialize: the second one sees the
      // reviews the first created and skips those employees.
      await m
        .getRepository(ReviewCycle)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      const emps = m.getRepository(Employee);
      const people = dto.employeeIds?.length
        ? await emps.find({ where: { id: In(dto.employeeIds) }, relations: ['department'] })
        : await emps.find({ where: { status: In(REVIEWABLE) }, relations: ['department'] });
      if (dto.employeeIds?.length && people.length !== new Set(dto.employeeIds).size)
        throw new BadRequestException('Some of the chosen employees were not found');
      if (!people.length) throw new BadRequestException('There is nobody to review');
      const repo = m.getRepository(PerformanceReview);
      const existing = new Set(
        (await repo.find({ where: { reviewCycleId: id }, select: ['id', 'employeeId'] })).map(
          (r) => r.employeeId,
        ),
      );
      let created = 0;
      for (const e of people) {
        if (existing.has(e.id)) continue;
        const reviewNumber = await nextDocumentNumber(repo, 'reviewNumber', {
          prefix: `PR-${new Date().getFullYear()}-`,
          width: 5,
        });
        await repo.save(
          repo.create({
            companyId: c.companyId,
            reviewNumber,
            reviewCycleId: id,
            employeeId: e.id,
            employeeName: e.fullName || [e.firstName, e.lastName].filter(Boolean).join(' '),
            employeeCode: e.employeeCode,
            department: (e.department as any)?.name ?? null,
            reviewerId: e.reportingManagerId ?? (null as any),
            reviewerName: e.reportingManagerName ?? (null as any),
            reviewType: ReviewType.PERFORMANCE,
            cycle: frequency(c.cycleType),
            reviewPeriodFrom: c.startDate,
            reviewPeriodTo: c.endDate,
            scheduledDate: c.selfAppraisalEnd ?? c.endDate,
            status: ReviewStatus.SELF_ASSESSMENT,
            createdBy: actor(),
          } as Partial<PerformanceReview>),
        );
        created++;
      }
      c.status = 'active';
      const cycle = await m.getRepository(ReviewCycle).save(c);
      return { cycle, created, skipped: people.length - created };
    });
  }

  async close(id: string): Promise<ReviewCycle> {
    const c = await this.cycle(id);
    if (norm(c.status) !== 'active')
      throw new BadRequestException(
        `${c.cycleName} is ${c.status}; only an active cycle can be closed`,
      );
    const open = await this.reviews.count({
      where: {
        reviewCycleId: id,
        status: Not(In([ReviewStatus.COMPLETED, ReviewStatus.CANCELLED])),
      },
    });
    if (open) throw new BadRequestException(`${open} review(s) in this cycle are still open`);
    c.status = 'completed';
    return this.cycles.save(c);
  }

  // ----------------------------------------------------------------- reviews

  private async move(
    m: EntityManager,
    r: PerformanceReview,
    from: ReviewStatus,
    patch: Partial<PerformanceReview>,
  ) {
    const res = await m
      .createQueryBuilder()
      .update(PerformanceReview)
      .set(patch as any)
      .where('id = :id', { id: r.id })
      .andWhere('status = :from', { from })
      .execute();
    if (!res.affected)
      throw new ConflictException(
        `The review of ${r.employeeName ?? 'this employee'} changed in the meantime; reload it`,
      );
  }

  private expect(r: PerformanceReview, stage: ReviewStatus, what: string) {
    if (r.status !== stage)
      throw new BadRequestException(
        `The review is at "${r.status}"; ${what} happens at "${stage}"`,
      );
  }

  async selfAssessment(
    id: string,
    dto: SelfAssessmentDto,
    hrOfficer = false,
  ): Promise<PerformanceReview> {
    const r = await this.review(id);
    await this.assertOwnReview(r, 'the self-assessment', hrOfficer);
    // A review created directly (or before the workflow) starts at "Scheduled";
    // the self-assessment is its entry step too.
    const from =
      r.status === ReviewStatus.SCHEDULED ? ReviewStatus.SCHEDULED : ReviewStatus.SELF_ASSESSMENT;
    this.expect(r, from, 'the self-assessment');
    if (!dto.comments?.trim())
      throw new BadRequestException('Describe the period in your own words');
    await this.dataSource.transaction((m) =>
      this.move(m, r, from, {
        status: ReviewStatus.MANAGER_REVIEW,
        selfRating: dto.rating,
        selfComments: dto.comments.trim(),
        achievements: dto.achievements ?? r.achievements,
        isSelfAssessmentCompleted: true,
        selfAssessmentDate: new Date(),
      }),
    );
    return this.review(id);
  }

  async managerReview(
    id: string,
    dto: ManagerReviewDto,
    hrOfficer = false,
  ): Promise<PerformanceReview> {
    const r = await this.review(id);
    if (!hrOfficer) await this.assertReviewer(r);
    // A review a manager writes on their own (no cycle) has no self-assessment to wait for.
    const written = !r.reviewCycleId && r.status === ReviewStatus.SCHEDULED;
    if (!written) this.expect(r, ReviewStatus.MANAGER_REVIEW, 'the manager review');
    if (!dto.comments?.trim()) throw new BadRequestException('Add the manager comments');
    const me = norm(actor());
    const myEmployeeId = await this.myEmployeeId();
    if (
      (myEmployeeId && r.employeeId && myEmployeeId === r.employeeId) ||
      (me && (me === norm(r.employeeCode) || me === norm(r.employeeName)))
    ) {
      throw new BadRequestException('You cannot review yourself');
    }
    await this.dataSource.transaction((m) =>
      this.move(m, r, r.status, {
        status: ReviewStatus.HR_REVIEW,
        managerRating: dto.rating,
        managerComments: dto.comments.trim(),
        strengths: dto.strengths ?? r.strengths,
        areasOfImprovement: dto.areasOfImprovement ?? r.areasOfImprovement,
        isPromotionRecommended: dto.promotionRecommended ?? r.isPromotionRecommended,
        reviewerName: r.reviewerName || actor(),
        isManagerReviewCompleted: true,
        managerReviewDate: new Date(),
      }),
    );
    return this.review(id);
  }

  /** Weighted self/manager rating, with the cycle's weights (default 20/60 normalised). */
  private async weighted(r: PerformanceReview): Promise<number> {
    const c = r.reviewCycleId
      ? await this.cycles.findOne({ where: { id: r.reviewCycleId } })
      : null;
    const ws = Number(c?.selfAppraisalWeightage ?? 20) || 0;
    const wm = Number(c?.managerReviewWeightage ?? 60) || 0;
    const self = Number(r.selfRating);
    const mgr = Number(r.managerRating);
    if (r.selfRating == null || !(ws + wm)) return mgr;
    return Math.round(((self * ws + mgr * wm) / (ws + wm)) * 100) / 100;
  }

  async finalize(id: string, dto: FinalizeReviewDto): Promise<PerformanceReview> {
    const r = await this.review(id);
    this.expect(r, ReviewStatus.HR_REVIEW, 'finalising');
    const computed = await this.weighted(r);
    if (
      dto.calibratedRating != null &&
      Math.abs(dto.calibratedRating - computed) >= 1 &&
      !dto.notes?.trim()
    ) {
      throw new BadRequestException(
        `Calibrating ${computed} to ${dto.calibratedRating} needs a note explaining why`,
      );
    }
    const final = dto.calibratedRating ?? computed;
    await this.dataSource.transaction((m) =>
      this.move(m, r, ReviewStatus.HR_REVIEW, {
        status: ReviewStatus.COMPLETED,
        finalRating: final,
        overallRating: ratingLabel(final),
        calibratedRating: dto.calibratedRating ?? null,
        calibrationNotes: dto.notes ?? null,
        hrComments: dto.notes ?? r.hrComments,
        isHrReviewCompleted: true,
        hrReviewDate: new Date(),
        completedDate: new Date(),
        reviewDate: new Date(),
      }),
    );
    return this.review(id);
  }

  async acknowledge(id: string, remarks?: string, hrOfficer = false): Promise<PerformanceReview> {
    const r = await this.review(id);
    this.expect(r, ReviewStatus.COMPLETED, 'acknowledgement');
    await this.assertOwnReview(r, 'the acknowledgement', hrOfficer);
    if (r.isEmployeeAcknowledged)
      throw new BadRequestException('The review was already acknowledged');
    r.isEmployeeAcknowledged = true;
    r.employeeAcknowledgementDate = new Date();
    r.employeeRemarks = remarks ?? r.employeeRemarks;
    return this.reviews.save(r);
  }

  async cancel(id: string, reason: string): Promise<PerformanceReview> {
    const r = await this.review(id);
    if ([ReviewStatus.COMPLETED, ReviewStatus.CANCELLED].includes(r.status))
      throw new BadRequestException(`The review is ${r.status}`);
    if (!reason?.trim()) throw new BadRequestException('Give a reason for cancelling');
    await this.dataSource.transaction((m) =>
      this.move(m, r, r.status, { status: ReviewStatus.CANCELLED, hrComments: reason.trim() }),
    );
    return this.review(id);
  }

  // ------------------------------------------------------------------- goals

  /** Records progress on a goal; 100% completes it, and a completed goal is closed. */
  /** Goals in a scope with derived health (GET hr/performance/goals?scope=). */
  async goalList(scope: GoalScope): Promise<GoalView[]> {
    const rows = await this.goals.find({
      where: { recordType: In(GOAL_RECORD_TYPES) },
      order: { createdAt: 'DESC' },
    });
    const mine = scope === 'mine' ? await this.myEmployeeId() : null;
    return goalsInScope(rows, scope, mine, new Date().toISOString().slice(0, 10));
  }

  async goalProgress(id: string, dto: GoalProgressDto): Promise<PerformanceGoal> {
    const g = await this.goals.findOne({ where: { id } });
    if (!g || !GOAL_LEVELS[g.recordType]) throw new NotFoundException('Goal not found');
    if (['completed', 'cancelled'].includes(norm(g.status)))
      throw new BadRequestException(`The goal is ${g.status}`);
    const data = { ...(g.data ?? {}) } as Record<string, any>;
    const before = Number(data.progress ?? 0);
    if (dto.progress < before && !dto.note?.trim())
      throw new BadRequestException(
        `Progress goes down from ${before}% to ${dto.progress}%; add a note saying why`,
      );
    data.progress = dto.progress;
    data.updates = [
      ...(Array.isArray(data.updates) ? data.updates : []),
      {
        at: new Date().toISOString(),
        by: actor(),
        from: before,
        to: dto.progress,
        note: dto.note ?? null,
      },
    ];
    g.data = data;
    g.status = dto.progress >= 100 ? 'completed' : dto.progress > 0 ? 'in_progress' : 'not_started';
    return this.goals.save(g);
  }
}
