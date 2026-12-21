import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  assertNotOwnRecord,
  selfApprovalAllowed,
} from '../../../common/approvals/segregation-of-duties';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Employee, EmployeeStatus } from '../entities/employee.entity';
import { ProbationReview } from '../entities/probation-review.entity';
import { sessionEmployee } from '../services/session-employee';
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
import {
  REVIEW_TYPES,
  ProbationRecord,
  addMonths,
  employeeName,
  isoDay,
  probationWindow,
  reviewStatus,
  standardSchedule,
  trackingRow,
} from './probation-view';

const RECORD_TYPES = ['review', 'feedback', 'confirmation'];
const today = () => new Date().toISOString().slice(0, 10);
const actorName = () => TenantContext.current()?.username ?? 'system';

/**
 * Probation workflow over the employee master and hr_probation_reviews:
 * reviews are scheduled per probationer and completed by someone other than
 * the employee; feedback is requested and then submitted; a manager
 * recommends confirm / extend / terminate and HR (another user) decides. An
 * approved confirmation makes the employee Active with a confirmation date;
 * an approved extension moves the probation end date. A termination decision
 * is recorded only: the exit itself goes through HR > Exits.
 */
@Injectable()
export class ProbationService {
  constructor(
    @InjectRepository(ProbationReview) private readonly records: Repository<ProbationReview>,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    private readonly dataSource: DataSource,
  ) {}

  private defaultMonths(): number {
    const n = Number(process.env.PROBATION_DEFAULT_MONTHS);
    return Number.isInteger(n) && n > 0 && n <= 24 ? n : 6;
  }

  private companyId(): string {
    const id = TenantContext.current()?.companyId;
    if (!id) throw new BadRequestException('Choose a company first');
    return id;
  }

  private async probationer(employeeId: string): Promise<Employee> {
    const e = await this.employees.findOne({
      where: { id: employeeId },
      relations: ['department', 'designation'],
    });
    if (!e) throw new NotFoundException('Employee not found');
    if (e.status !== EmployeeStatus.ON_PROBATION)
      throw new BadRequestException(`${employeeName(e)} is not on probation (status ${e.status})`);
    return e;
  }

  private async record(id: string, recordType: string): Promise<ProbationReview> {
    const r = await this.records.findOne({ where: { id, recordType } });
    if (!r) throw new NotFoundException(`Probation ${recordType} not found`);
    return r;
  }

  /** Refuses when the signed-in user is the employee the record is about. */
  private async assertNotSubject(employeeId: string, what: string): Promise<void> {
    if (selfApprovalAllowed()) return;
    const me = await sessionEmployee(this.dataSource);
    if (me && me.id === employeeId) throw new ForbiddenException(`You cannot ${what} for yourself`);
  }

  private subject(e: Employee) {
    return {
      employeeId: e.id,
      employeeCode: e.employeeCode,
      employeeName: employeeName(e),
      designation: e.designation?.title ?? '',
      department: e.department?.name ?? '',
    };
  }

  private async allRecords(): Promise<ProbationReview[]> {
    return this.records.find({
      where: { recordType: In(RECORD_TYPES) },
      order: { createdAt: 'ASC' },
    });
  }

  // ------------------------------------------------------------- tracking

  async probationers() {
    const [staff, records] = await Promise.all([
      this.employees.find({
        where: { status: EmployeeStatus.ON_PROBATION },
        relations: ['department', 'designation'],
      }),
      this.allRecords(),
    ]);
    const t = today();
    return staff
      .map((e) => trackingRow(e, records as ProbationRecord[], t, this.defaultMonths()))
      .sort((a, b) => (a.probationEndDate || '9999').localeCompare(b.probationEndDate || '9999'));
  }

  // -------------------------------------------------------------- reviews

  async reviews() {
    const rows = await this.records.find({
      where: { recordType: 'review' },
      order: { createdAt: 'ASC' },
    });
    const t = today();
    const byEmployee = new Map<string, ProbationReview[]>();
    for (const r of rows) {
      const k = String(r.data?.employeeId ?? '');
      byEmployee.set(k, [...(byEmployee.get(k) ?? []), r]);
    }
    const rank = (r: ProbationReview) => REVIEW_TYPES.indexOf(r.data?.reviewType);
    return rows
      .map((r) => {
        const siblings = (byEmployee.get(String(r.data?.employeeId ?? '')) ?? [])
          .filter((s) => reviewStatus(s as ProbationRecord, t) !== 'cancelled')
          .sort(
            (a, b) =>
              String(a.data?.scheduledDate ?? '').localeCompare(
                String(b.data?.scheduledDate ?? ''),
              ) || rank(a) - rank(b),
          );
        return {
          ...(r.data ?? {}),
          id: r.id,
          status: reviewStatus(r as ProbationRecord, t),
          reviewNumber: siblings.findIndex((s) => s.id === r.id) + 1,
          totalReviews: siblings.length,
        };
      })
      .sort((a: any, b: any) =>
        String(a.scheduledDate ?? '').localeCompare(String(b.scheduledDate ?? '')),
      );
  }

  async scheduleReview(employeeId: string, dto: ScheduleReviewDto): Promise<ProbationReview> {
    const e = await this.probationer(employeeId);
    const existing = await this.records.find({ where: { recordType: 'review' } });
    const clash = existing.find(
      (r) =>
        r.data?.employeeId === e.id &&
        r.data?.reviewType === dto.reviewType &&
        reviewStatus(r as ProbationRecord, today()) !== 'cancelled',
    );
    if (clash)
      throw new ConflictException(
        `A ${dto.reviewType.replace('_', '-')} review is already scheduled for ${employeeName(e)}`,
      );
    return this.records.save(
      this.records.create({
        companyId: this.companyId(),
        recordType: 'review',
        employeeCode: e.employeeCode,
        status: 'scheduled',
        data: {
          ...this.subject(e),
          reviewType: dto.reviewType,
          scheduledDate: isoDay(dto.scheduledDate),
          reviewer: dto.reviewer?.trim() || e.reportingManagerName || null,
          scheduledBy: actorName(),
          status: 'scheduled',
        },
      }),
    );
  }

  /** Schedules the 1/3/6-month and final reviews that the employee does not have yet. */
  async scheduleStandard(employeeId: string): Promise<{ created: number }> {
    const e = await this.probationer(employeeId);
    const { joining, end } = probationWindow(e, this.defaultMonths());
    if (!joining || !end) throw new BadRequestException(`${employeeName(e)} has no joining date`);
    const existing = await this.records.find({ where: { recordType: 'review' } });
    const have = new Set(
      existing
        .filter(
          (r) =>
            r.data?.employeeId === e.id &&
            reviewStatus(r as ProbationRecord, today()) !== 'cancelled',
        )
        .map((r) => r.data?.reviewType),
    );
    let created = 0;
    for (const step of standardSchedule(joining, end)) {
      if (have.has(step.reviewType)) continue;
      await this.scheduleReview(e.id, {
        reviewType: step.reviewType,
        scheduledDate: step.scheduledDate,
      });
      created += 1;
    }
    return { created };
  }

  async rescheduleReview(id: string, dto: RescheduleReviewDto): Promise<ProbationReview> {
    const r = await this.record(id, 'review');
    const s = reviewStatus(r as ProbationRecord, today());
    if (s === 'completed' || s === 'cancelled') throw new BadRequestException(`The review is ${s}`);
    const date = isoDay(dto.scheduledDate)!;
    if (date < today()) throw new BadRequestException('Reschedule to today or a later date');
    const data = { ...(r.data ?? {}) };
    data.history = [
      ...(Array.isArray(data.history) ? data.history : []),
      {
        at: new Date().toISOString(),
        by: actorName(),
        from: data.scheduledDate,
        to: date,
        reason: dto.reason,
      },
    ];
    data.scheduledDate = date;
    data.status = 'rescheduled';
    r.data = data;
    r.status = 'rescheduled';
    return this.records.save(r);
  }

  async completeReview(id: string, dto: CompleteReviewDto): Promise<ProbationReview> {
    const r = await this.record(id, 'review');
    const s = reviewStatus(r as ProbationRecord, today());
    if (s === 'completed' || s === 'cancelled') throw new BadRequestException(`The review is ${s}`);
    await this.assertNotSubject(String(r.data?.employeeId), 'conduct a probation review');
    const res = await this.records
      .createQueryBuilder()
      .update(ProbationReview)
      .set({
        status: 'completed',
        data: {
          ...(r.data ?? {}),
          status: 'completed',
          performanceRating: dto.performanceRating,
          areasStrength: (dto.areasStrength ?? []).map((x) => x.trim()).filter(Boolean),
          areasImprovement: (dto.areasImprovement ?? []).map((x) => x.trim()).filter(Boolean),
          recommendation: dto.recommendation,
          comments: dto.comments?.trim() || null,
          completedDate: today(),
          completedBy: actorName(),
        },
      } as Record<string, unknown>)
      .where('id = :id AND status IS DISTINCT FROM :done', { id, done: 'completed' })
      .execute();
    if (!res.affected) throw new ConflictException('The review was completed by someone else');
    return this.record(id, 'review');
  }

  // ------------------------------------------------------------- feedback

  async feedback() {
    const rows = await this.records.find({
      where: { recordType: 'feedback' },
      order: { createdAt: 'DESC' },
    });
    return rows.map((r) => {
      const c = r.data?.categories ?? null;
      const vals = c
        ? Object.values(c)
            .map(Number)
            .filter((n) => Number.isFinite(n))
        : [];
      return {
        ...(r.data ?? {}),
        id: r.id,
        status: r.status ?? 'requested',
        overallRating: vals.length
          ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10
          : 0,
        requestedDate: isoDay(r.createdAt),
      };
    });
  }

  async requestFeedback(dto: RequestFeedbackDto): Promise<ProbationReview> {
    const e = await this.probationer(dto.employeeId);
    return this.records.save(
      this.records.create({
        companyId: this.companyId(),
        recordType: 'feedback',
        employeeCode: e.employeeCode,
        status: 'requested',
        data: {
          ...this.subject(e),
          feedbackFrom: dto.feedbackFrom.trim(),
          feedbackType: dto.feedbackType,
          dueDate: isoDay(dto.dueDate) ?? null,
          message: dto.message?.trim() || null,
          requestedBy: actorName(),
          status: 'requested',
        },
      }),
    );
  }

  async submitFeedback(id: string, dto: SubmitFeedbackDto): Promise<ProbationReview> {
    const r = await this.record(id, 'feedback');
    if (r.status !== 'requested')
      throw new BadRequestException(`The feedback is already ${r.status}`);
    if (r.data?.feedbackType !== 'self')
      await this.assertNotSubject(String(r.data?.employeeId), 'give manager or peer feedback');
    const res = await this.records
      .createQueryBuilder()
      .update(ProbationReview)
      .set({
        status: 'submitted',
        data: {
          ...(r.data ?? {}),
          status: 'submitted',
          categories: { ...dto.categories },
          strengths: dto.strengths?.trim() || '',
          improvements: dto.improvements?.trim() || '',
          recommendation: dto.recommendation,
          submittedDate: today(),
          submittedBy: actorName(),
        },
      } as Record<string, unknown>)
      .where('id = :id AND status = :requested', { id, requested: 'requested' })
      .execute();
    if (!res.affected) throw new ConflictException('The feedback was submitted by someone else');
    return this.record(id, 'feedback');
  }

  // --------------------------------------------------------- confirmation

  async confirmations() {
    const [rows, tracking] = await Promise.all([
      this.records.find({ where: { recordType: 'confirmation' }, order: { createdAt: 'DESC' } }),
      this.probationers(),
    ]);
    const live = new Map(tracking.map((t) => [t.employeeId, t]));
    return rows.map((r) => {
      const t = live.get(String(r.data?.employeeId));
      return {
        ...(r.data ?? {}),
        id: r.id,
        status: r.status ?? 'pending',
        name: r.data?.employeeName,
        // Live figures while the employee is still on probation.
        reviewScore: t ? t.performanceScore : (r.data?.reviewScore ?? 0),
        reviewsCompleted: t ? t.reviewsCompleted : (r.data?.reviewsCompleted ?? 0),
        probationEndDate: t ? t.probationEndDate : r.data?.probationEndDate,
        requestedDate: isoDay(r.createdAt),
      };
    });
  }

  async recommend(employeeId: string, dto: RecommendDto): Promise<ProbationReview> {
    const e = await this.probationer(employeeId);
    if (dto.recommendation === 'extend' && !dto.extendMonths)
      throw new BadRequestException('Say how many months to extend by');
    await this.assertNotSubject(e.id, 'recommend a probation outcome');
    const pending = await this.records.find({
      where: { recordType: 'confirmation', status: 'pending' },
    });
    if (pending.some((p) => p.data?.employeeId === e.id))
      throw new ConflictException(
        `${employeeName(e)} already has a recommendation waiting for a decision`,
      );
    const t = trackingRow(
      e,
      (await this.allRecords()) as ProbationRecord[],
      today(),
      this.defaultMonths(),
    );
    const ctx = TenantContext.current();
    return this.records.save(
      this.records.create({
        companyId: this.companyId(),
        recordType: 'confirmation',
        employeeCode: e.employeeCode,
        status: 'pending',
        data: {
          ...this.subject(e),
          joiningDate: t.joiningDate,
          probationEndDate: t.probationEndDate,
          reviewScore: t.performanceScore,
          reviewsCompleted: t.reviewsCompleted,
          recommendation: dto.recommendation,
          extendMonths: dto.recommendation === 'extend' ? dto.extendMonths : null,
          remarks: dto.remarks.trim(),
          recommender: actorName(),
          requestedBy: actorName(),
          requestedById: ctx?.userId ?? null,
          status: 'pending',
        },
      }),
    );
  }

  async approveConfirmation(id: string, dto: ApproveConfirmationDto) {
    const r = await this.record(id, 'confirmation');
    if (r.status !== 'pending')
      throw new BadRequestException(`The recommendation is already ${r.status}`);
    assertNotOwnRecord({ requestedBy: r.data?.requestedBy, requestedById: r.data?.requestedById });
    await this.assertNotSubject(String(r.data?.employeeId), 'decide a probation outcome');
    const effective = isoDay(dto.effectiveDate) ?? today();
    return this.dataSource.transaction(async (m) => {
      const res = await m
        .createQueryBuilder()
        .update(ProbationReview)
        .set({
          status: 'approved',
          data: {
            ...(r.data ?? {}),
            status: 'approved',
            decidedBy: actorName(),
            decidedAt: new Date().toISOString(),
            decisionNote: dto.remarks?.trim() || null,
            confirmationDate: r.data?.recommendation === 'confirm' ? effective : null,
          },
        } as Record<string, unknown>)
        .where('id = :id AND status = :pending', { id, pending: 'pending' })
        .execute();
      if (!res.affected)
        throw new ConflictException('The recommendation was decided by someone else');
      const employees = m.getRepository(Employee);
      const e = await employees.findOne({ where: { id: r.data?.employeeId } });
      if (!e) throw new NotFoundException('Employee not found');
      if (e.status !== EmployeeStatus.ON_PROBATION)
        throw new BadRequestException(`${employeeName(e)} is no longer on probation`);
      let outcome: string;
      if (r.data?.recommendation === 'confirm') {
        e.status = EmployeeStatus.ACTIVE;
        e.confirmationDate = effective as any;
        await employees.save(e);
        outcome = `${employeeName(e)} is confirmed from ${effective}.`;
      } else if (r.data?.recommendation === 'extend') {
        const { end } = probationWindow(e, this.defaultMonths());
        const newEnd = addMonths(end ?? today(), Number(r.data?.extendMonths));
        e.probationEndDate = newEnd as any;
        await employees.save(e);
        outcome = `Probation extended to ${newEnd}.`;
      } else {
        outcome = 'Termination approved. Start the exit in HR > Exits.';
      }
      return { id, status: 'approved', outcome };
    });
  }

  async rejectConfirmation(id: string, dto: RejectConfirmationDto): Promise<ProbationReview> {
    const r = await this.record(id, 'confirmation');
    if (r.status !== 'pending')
      throw new BadRequestException(`The recommendation is already ${r.status}`);
    assertNotOwnRecord({ requestedBy: r.data?.requestedBy, requestedById: r.data?.requestedById });
    const res = await this.records
      .createQueryBuilder()
      .update(ProbationReview)
      .set({
        status: 'rejected',
        data: {
          ...(r.data ?? {}),
          status: 'rejected',
          decidedBy: actorName(),
          decidedAt: new Date().toISOString(),
          decisionNote: dto.reason.trim(),
        },
      } as Record<string, unknown>)
      .where('id = :id AND status = :pending', { id, pending: 'pending' })
      .execute();
    if (!res.affected)
      throw new ConflictException('The recommendation was decided by someone else');
    return this.record(id, 'confirmation');
  }
}
