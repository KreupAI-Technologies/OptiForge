import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, FindOptionsWhere, In, Repository } from 'typeorm';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Department } from '../entities/department.entity';
import { Designation } from '../entities/designation.entity';
import { Employee, EmployeeStatus, EmploymentType, Gender } from '../entities/employee.entity';
import { JoinerService } from '../onboarding/joiner.service';
import {
  CandidateInterview,
  CandidateStage,
  JobCandidate,
  JobOffer,
  JobRequisition,
  OfferStatus,
  RequisitionStatus,
} from './recruitment.entity';
import {
  CreateCandidateDto,
  CreateOfferDto,
  CreateRequisitionDto,
  HireCandidateDto,
  InterviewFeedbackDto,
  RescheduleInterviewDto,
  ScheduleInterviewDto,
  UpdateCandidateDto,
  UpdateOfferDto,
  UpdateRequisitionDto,
} from './recruitment.dto';

const actor = () => TenantContext.current()?.username ?? 'system';
const today = () => new Date().toISOString().slice(0, 10);
const year = () => new Date().getFullYear();

/** Candidates still in the running (not hired, rejected or withdrawn). */
export const OPEN_STAGES: CandidateStage[] = ['Applied', 'Screening', 'Interview', 'Offer'];
const POSITIVE = ['Strong Hire', 'Hire'];

export interface RecruitmentSummary {
  openRequisitions: number;
  openPositions: number;
  pendingApproval: number;
  activeCandidates: number;
  byStage: Record<string, number>;
  interviewsUpcoming: number;
  offersOutstanding: number;
  hiredThisMonth: number;
}

/**
 * Recruitment workflow: requisition approval, candidate pipeline, interviews
 * with feedback, offers and hire (which creates the employee record).
 *
 * Every status change updates only from the statuses it is allowed from, so
 * two people acting on the same record can't both succeed.
 */
@Injectable()
export class RecruitmentService {
  constructor(
    @InjectRepository(JobRequisition) private readonly requisitions: Repository<JobRequisition>,
    @InjectRepository(JobCandidate) private readonly candidates: Repository<JobCandidate>,
    @InjectRepository(CandidateInterview)
    private readonly interviews: Repository<CandidateInterview>,
    @InjectRepository(JobOffer) private readonly offers: Repository<JobOffer>,
    @InjectDataSource() private readonly ds: DataSource,
    @Optional() private readonly joiners?: JoinerService,
  ) {}

  private readonly logger = new Logger(RecruitmentService.name);

  // ---------------------------------------------------------------- helpers

  /** Conditional update: only from the given statuses; 409 when someone got there first. */
  private async move<T extends { id: string }>(
    repo: Repository<T>,
    id: string,
    field: 'status' | 'stage',
    from: string[],
    patch: Partial<T>,
    what: string,
  ): Promise<void> {
    const res = await repo.update(
      { id, [field]: In(from) } as unknown as FindOptionsWhere<T>,
      patch as any,
    );
    if (!res.affected) {
      const now = await repo.findOne({ where: { id } as FindOptionsWhere<T> });
      if (!now) throw new NotFoundException(`${what} not found`);
      throw new ConflictException(
        `${what} is ${(now as any)[field]}; this needs it to be ${from.join(' or ')}`,
      );
    }
  }

  // ----------------------------------------------------------- requisitions

  listRequisitions(status?: string) {
    const statuses = status
      ?.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return this.requisitions.find({
      where: statuses?.length ? { status: In(statuses) as any } : {},
      order: { createdAt: 'DESC' },
    });
  }

  async getRequisition(id: string) {
    const r = await this.requisitions.findOne({ where: { id } });
    if (!r) throw new NotFoundException('Requisition not found');
    return r;
  }

  private async resolveNames(dto: Partial<CreateRequisitionDto>) {
    const out: Partial<JobRequisition> = {};
    if (dto.departmentId) {
      const d = await this.ds
        .getRepository(Department)
        .findOne({ where: { id: dto.departmentId } });
      if (!d) throw new BadRequestException('Department not found');
      out.departmentName = (d as any).name ?? dto.departmentName ?? null;
    }
    if (dto.designationId) {
      const d = await this.ds
        .getRepository(Designation)
        .findOne({ where: { id: dto.designationId } });
      if (!d) throw new BadRequestException('Designation not found');
      out.designationName = (d as any).title ?? (d as any).name ?? dto.designationName ?? null;
    }
    return out;
  }

  private checkSalary(min?: number | null, max?: number | null) {
    if (min != null && max != null && Number(min) > Number(max)) {
      throw new BadRequestException('Minimum salary cannot be above the maximum');
    }
  }

  async createRequisition(dto: CreateRequisitionDto) {
    this.checkSalary(dto.minSalary, dto.maxSalary);
    const requisitionNumber = await nextDocumentNumber(this.requisitions, 'requisitionNumber', {
      prefix: `REQ-${year()}-`,
      width: 4,
    });
    return this.requisitions.save(
      this.requisitions.create({
        ...dto,
        ...(await this.resolveNames(dto)),
        title: dto.title.trim(),
        requisitionNumber,
        status: 'Draft',
        filled: 0,
        requestedBy: actor(),
      } as Partial<JobRequisition>),
    );
  }

  async updateRequisition(id: string, dto: UpdateRequisitionDto) {
    const r = await this.getRequisition(id);
    if (!['Draft', 'Rejected', 'Open', 'On Hold'].includes(r.status)) {
      throw new BadRequestException(`A ${r.status} requisition can't be edited`);
    }
    if (dto.openings !== undefined && dto.openings < r.filled) {
      throw new BadRequestException(`${r.filled} position(s) are already filled`);
    }
    this.checkSalary(dto.minSalary ?? r.minSalary, dto.maxSalary ?? r.maxSalary);
    Object.assign(r, dto, await this.resolveNames(dto));
    return this.requisitions.save(r);
  }

  async deleteRequisition(id: string) {
    const r = await this.getRequisition(id);
    if (!['Draft', 'Rejected'].includes(r.status)) {
      throw new BadRequestException(
        'Only a draft or rejected requisition can be deleted; cancel it instead',
      );
    }
    if (await this.candidates.count({ where: { requisitionId: id } })) {
      throw new BadRequestException('The requisition has candidates; cancel it instead');
    }
    await this.requisitions.delete({ id });
    return { deleted: true };
  }

  async submitRequisition(id: string) {
    await this.move(
      this.requisitions,
      id,
      'status',
      ['Draft', 'Rejected'],
      {
        status: 'Pending Approval',
        submittedAt: new Date(),
        rejectionReason: null,
      },
      'Requisition',
    );
    return this.getRequisition(id);
  }

  async approveRequisition(id: string) {
    const r = await this.getRequisition(id);
    assertNotOwnRecord(r as any);
    await this.move(
      this.requisitions,
      id,
      'status',
      ['Pending Approval'],
      {
        status: 'Open',
        approvedBy: actor(),
        approvedAt: new Date(),
      },
      'Requisition',
    );
    return this.getRequisition(id);
  }

  async rejectRequisition(id: string, reason: string) {
    const r = await this.getRequisition(id);
    assertNotOwnRecord(r as any);
    await this.move(
      this.requisitions,
      id,
      'status',
      ['Pending Approval'],
      {
        status: 'Rejected',
        rejectionReason: reason.trim(),
      },
      'Requisition',
    );
    return this.getRequisition(id);
  }

  async holdRequisition(id: string) {
    await this.move(
      this.requisitions,
      id,
      'status',
      ['Open'],
      { status: 'On Hold' },
      'Requisition',
    );
    return this.getRequisition(id);
  }

  async reopenRequisition(id: string) {
    await this.move(
      this.requisitions,
      id,
      'status',
      ['On Hold'],
      { status: 'Open' },
      'Requisition',
    );
    return this.getRequisition(id);
  }

  /** Cancel an opening: candidates still in the running are rejected with the reason. */
  async cancelRequisition(id: string, reason: string) {
    await this.ds.transaction(async (m) => {
      const res = await m.update(
        JobRequisition,
        { id, status: In(['Draft', 'Pending Approval', 'Rejected', 'Open', 'On Hold']) },
        { status: 'Cancelled', closeReason: reason.trim(), closedAt: new Date() },
      );
      if (!res.affected)
        throw new ConflictException('Only an unfilled, live requisition can be cancelled');
      await m.update(
        JobCandidate,
        { requisitionId: id, stage: In(['Applied', 'Screening', 'Interview']) },
        { stage: 'Rejected', rejectionReason: `Requisition cancelled: ${reason.trim()}` },
      );
      await m.update(
        CandidateInterview,
        { requisitionId: id, status: 'Scheduled' },
        { status: 'Cancelled' },
      );
    });
    return this.getRequisition(id);
  }

  // ------------------------------------------------------------- candidates

  async listCandidates(filters: { requisitionId?: string; stage?: string; search?: string }) {
    const qb = this.candidates.createQueryBuilder('c').orderBy('c.createdAt', 'DESC');
    if (filters.requisitionId) qb.andWhere('c.requisitionId = :r', { r: filters.requisitionId });
    const stages = filters.stage
      ?.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (stages?.length) qb.andWhere('c.stage IN (:...stages)', { stages });
    if (filters.search) {
      qb.andWhere(
        `(c.firstName || ' ' || c.lastName ILIKE :s OR c.email ILIKE :s OR c.candidateNumber ILIKE :s)`,
        { s: `%${filters.search}%` },
      );
    }
    const rows = await qb.getMany();
    const reqIds = [...new Set(rows.map((c) => c.requisitionId))];
    const reqs = reqIds.length ? await this.requisitions.find({ where: { id: In(reqIds) } }) : [];
    const byId = new Map(reqs.map((r) => [r.id, r]));
    return rows.map((c) => ({
      ...c,
      requisitionNumber: byId.get(c.requisitionId)?.requisitionNumber,
      requisitionTitle: byId.get(c.requisitionId)?.title,
    }));
  }

  async getCandidate(id: string) {
    const c = await this.candidates.findOne({ where: { id } });
    if (!c) throw new NotFoundException('Candidate not found');
    return c;
  }

  async candidateDetail(id: string) {
    const c = await this.getCandidate(id);
    const [requisition, interviews, offers] = await Promise.all([
      this.requisitions.findOne({ where: { id: c.requisitionId } }),
      this.interviews.find({
        where: { candidateId: id },
        order: { round: 'ASC', scheduledAt: 'ASC' },
      }),
      this.offers.find({ where: { candidateId: id }, order: { createdAt: 'DESC' } }),
    ]);
    return { ...c, requisition, interviews, offers: offers.map((o) => this.withExpiry(o)) };
  }

  async addCandidate(dto: CreateCandidateDto) {
    const r = await this.getRequisition(dto.requisitionId);
    if (r.status !== 'Open') {
      throw new BadRequestException(
        `Candidates can only be added to an open requisition (${r.requisitionNumber} is ${r.status})`,
      );
    }
    const email = dto.email.trim().toLowerCase();
    const dup = await this.candidates.findOne({ where: { requisitionId: r.id, email } });
    if (dup) throw new ConflictException(`${email} has already applied for ${r.requisitionNumber}`);
    const candidateNumber = await nextDocumentNumber(this.candidates, 'candidateNumber', {
      prefix: `CAN-${year()}-`,
      width: 5,
    });
    return this.candidates.save(
      this.candidates.create({
        ...dto,
        email,
        candidateNumber,
        stage: 'Applied',
        createdBy: actor(),
      } as Partial<JobCandidate>),
    );
  }

  async updateCandidate(id: string, dto: UpdateCandidateDto) {
    const c = await this.getCandidate(id);
    if (!OPEN_STAGES.includes(c.stage))
      throw new BadRequestException(`A ${c.stage} candidate can't be edited`);
    if (dto.requisitionId && dto.requisitionId !== c.requisitionId) {
      throw new BadRequestException(
        'Add the candidate to the other requisition instead of moving them',
      );
    }
    if (dto.email) dto.email = dto.email.trim().toLowerCase();
    Object.assign(c, dto);
    return this.candidates.save(c);
  }

  /** Applied -> Screening -> Interview, forward only. */
  async moveCandidate(id: string, stage: 'Screening' | 'Interview', notes?: string) {
    const from: CandidateStage[] = stage === 'Screening' ? ['Applied'] : ['Applied', 'Screening'];
    const c = await this.getCandidate(id);
    await this.move(
      this.candidates,
      id,
      'stage',
      from,
      {
        stage,
        ...(notes ? { notes: [c.notes, notes].filter(Boolean).join('\n') } : {}),
      },
      'Candidate',
    );
    return this.getCandidate(id);
  }

  async rejectCandidate(id: string, reason: string) {
    await this.ds.transaction(async (m) => {
      const res = await m.update(
        JobCandidate,
        { id, stage: In(OPEN_STAGES) },
        { stage: 'Rejected', rejectionReason: reason.trim() },
      );
      if (!res.affected)
        throw new ConflictException('Only a candidate still in the pipeline can be rejected');
      await this.closeOpenItems(m, id, 'Withdrawn', reason);
    });
    return this.getCandidate(id);
  }

  async withdrawCandidate(id: string, reason?: string) {
    await this.ds.transaction(async (m) => {
      const res = await m.update(
        JobCandidate,
        { id, stage: In(OPEN_STAGES) },
        { stage: 'Withdrawn', rejectionReason: reason?.trim() || 'Withdrawn by candidate' },
      );
      if (!res.affected)
        throw new ConflictException('Only a candidate still in the pipeline can withdraw');
      await this.closeOpenItems(m, id, 'Withdrawn', reason);
    });
    return this.getCandidate(id);
  }

  private async closeOpenItems(
    m: EntityManager,
    candidateId: string,
    offerStatus: OfferStatus,
    reason?: string,
  ) {
    await m.update(
      CandidateInterview,
      { candidateId, status: 'Scheduled' },
      { status: 'Cancelled' },
    );
    await m.update(
      JobOffer,
      { candidateId, status: In(['Draft', 'Sent']) },
      { status: offerStatus, withdrawReason: reason?.trim() || null },
    );
  }

  // ------------------------------------------------------------- interviews

  listInterviews(filters: { candidateId?: string; status?: string; upcoming?: boolean }) {
    const qb = this.interviews.createQueryBuilder('i').orderBy('i.scheduledAt', 'ASC');
    if (filters.candidateId) qb.andWhere('i.candidateId = :c', { c: filters.candidateId });
    const statuses = filters.status
      ?.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (statuses?.length) qb.andWhere('i.status IN (:...st)', { st: statuses });
    if (filters.upcoming)
      qb.andWhere('i.scheduledAt >= :now', { now: new Date(Date.now() - 86_400_000) });
    return qb.getMany().then(async (rows) => {
      const ids = [...new Set(rows.map((i) => i.candidateId))];
      const cands = ids.length ? await this.candidates.find({ where: { id: In(ids) } }) : [];
      const byId = new Map(cands.map((c) => [c.id, c]));
      return rows.map((i) => ({
        ...i,
        candidateName: byId.has(i.candidateId)
          ? `${byId.get(i.candidateId)!.firstName} ${byId.get(i.candidateId)!.lastName}`
          : undefined,
        candidateNumber: byId.get(i.candidateId)?.candidateNumber,
      }));
    });
  }

  async getInterview(id: string) {
    const i = await this.interviews.findOne({ where: { id } });
    if (!i) throw new NotFoundException('Interview not found');
    return i;
  }

  /** Scheduling the first interview moves an applied/screening candidate to Interview. */
  async scheduleInterview(candidateId: string, dto: ScheduleInterviewDto) {
    const c = await this.getCandidate(candidateId);
    if (!['Applied', 'Screening', 'Interview'].includes(c.stage)) {
      throw new BadRequestException(`Interviews can't be scheduled for a candidate at ${c.stage}`);
    }
    return this.ds.transaction(async (m) => {
      const rounds = await m.find(CandidateInterview, { where: { candidateId } });
      const round = rounds.reduce((max, i) => Math.max(max, i.round), 0) + 1;
      const saved = await m.save(
        m.create(CandidateInterview, {
          ...dto,
          scheduledAt: new Date(dto.scheduledAt),
          candidateId,
          requisitionId: c.requisitionId,
          round,
          status: 'Scheduled',
          createdBy: actor(),
        }),
      );
      if (c.stage !== 'Interview') {
        await m.update(
          JobCandidate,
          { id: candidateId, stage: In(['Applied', 'Screening']) },
          { stage: 'Interview' },
        );
      }
      return saved;
    });
  }

  async rescheduleInterview(id: string, dto: RescheduleInterviewDto) {
    await this.move(
      this.interviews,
      id,
      'status',
      ['Scheduled'],
      {
        scheduledAt: new Date(dto.scheduledAt),
        ...(dto.interviewer ? { interviewer: dto.interviewer } : {}),
        ...(dto.location !== undefined ? { location: dto.location } : {}),
      },
      'Interview',
    );
    return this.getInterview(id);
  }

  async recordFeedback(id: string, dto: InterviewFeedbackDto) {
    const i = await this.getInterview(id);
    if (new Date(i.scheduledAt).getTime() > Date.now() + 60 * 60 * 1000) {
      throw new BadRequestException('Feedback can be recorded once the interview has taken place');
    }
    await this.move(
      this.interviews,
      id,
      'status',
      ['Scheduled'],
      {
        status: 'Completed',
        rating: dto.rating,
        recommendation: dto.recommendation,
        feedback: dto.feedback.trim(),
        completedAt: new Date(),
      },
      'Interview',
    );
    return this.getInterview(id);
  }

  async closeInterview(id: string, status: 'Cancelled' | 'No Show') {
    await this.move(this.interviews, id, 'status', ['Scheduled'], { status }, 'Interview');
    return this.getInterview(id);
  }

  // ----------------------------------------------------------------- offers

  /** A sent offer past its expiry date reads as Expired. */
  private withExpiry(o: JobOffer) {
    const expired = o.status === 'Sent' && String(o.expiryDate) < today();
    return { ...o, status: (expired ? 'Expired' : o.status) as OfferStatus | 'Expired' };
  }

  async listOffers(status?: string) {
    const rows = await this.offers.find({ order: { createdAt: 'DESC' } });
    const ids = [...new Set(rows.map((o) => o.candidateId))];
    const cands = ids.length ? await this.candidates.find({ where: { id: In(ids) } }) : [];
    const byId = new Map(cands.map((c) => [c.id, c]));
    const wanted = status
      ?.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return rows
      .map((o) => {
        const c = byId.get(o.candidateId);
        return {
          ...this.withExpiry(o),
          candidateName: c ? `${c.firstName} ${c.lastName}` : undefined,
          candidateEmail: c?.email,
          candidateStage: c?.stage,
        };
      })
      .filter((o) => !wanted?.length || wanted.includes(o.status));
  }

  async getOffer(id: string) {
    const o = await this.offers.findOne({ where: { id } });
    if (!o) throw new NotFoundException('Offer not found');
    return o;
  }

  /**
   * Draft an offer: the candidate must have at least one completed interview
   * with a hire recommendation, and no other live offer.
   */
  async createOffer(candidateId: string, dto: CreateOfferDto) {
    const c = await this.getCandidate(candidateId);
    if (c.stage !== 'Interview') {
      throw new BadRequestException(
        `An offer needs a candidate at the interview stage (this one is ${c.stage})`,
      );
    }
    const done = await this.interviews.find({ where: { candidateId, status: 'Completed' } });
    if (!done.some((i) => i.recommendation && POSITIVE.includes(i.recommendation))) {
      throw new BadRequestException(
        'An offer needs at least one completed interview recommending hire',
      );
    }
    if (await this.interviews.count({ where: { candidateId, status: 'Scheduled' } })) {
      throw new BadRequestException('Complete or cancel the scheduled interviews first');
    }
    if (
      await this.offers.count({ where: { candidateId, status: In(['Draft', 'Sent', 'Accepted']) } })
    ) {
      throw new ConflictException('The candidate already has a live offer');
    }
    this.checkOfferDates(dto.joiningDate, dto.expiryDate);
    const r = await this.getRequisition(c.requisitionId);
    if (r.status !== 'Open')
      throw new BadRequestException(`Requisition ${r.requisitionNumber} is ${r.status}`);
    const offerNumber = await nextDocumentNumber(this.offers, 'offerNumber', {
      prefix: `OFR-${year()}-`,
      width: 4,
    });
    return this.ds.transaction(async (m) => {
      const saved = await m.save(
        m.create(JobOffer, {
          ...dto,
          positionTitle: dto.positionTitle?.trim() || r.title,
          departmentId: dto.departmentId ?? r.departmentId,
          designationId: dto.designationId ?? r.designationId,
          employmentType: dto.employmentType ?? r.employmentType,
          workLocation: dto.workLocation ?? r.location,
          offerNumber,
          candidateId,
          requisitionId: r.id,
          status: 'Draft',
          createdBy: actor(),
        }),
      );
      const moved = await m.update(
        JobCandidate,
        { id: candidateId, stage: 'Interview' },
        { stage: 'Offer' },
      );
      if (!moved.affected) throw new ConflictException('The candidate moved on in the meantime');
      return saved;
    });
  }

  private checkOfferDates(joiningDate?: string, expiryDate?: string) {
    if (expiryDate && expiryDate < today())
      throw new BadRequestException('The offer expiry date is in the past');
    if (joiningDate && expiryDate && joiningDate < expiryDate) {
      throw new BadRequestException('The joining date must be on or after the offer expiry date');
    }
  }

  async updateOffer(id: string, dto: UpdateOfferDto) {
    const o = await this.getOffer(id);
    if (o.status !== 'Draft') throw new BadRequestException('Only a draft offer can be changed');
    this.checkOfferDates(dto.joiningDate ?? o.joiningDate, dto.expiryDate ?? o.expiryDate);
    // Only the edited terms, and only while the stored row is still a draft:
    // a concurrent send / withdraw must not be undone by this edit.
    const res = await this.offers.update({ id, status: 'Draft' }, { ...dto } as any);
    if (!res.affected)
      throw new ConflictException('The offer was sent or withdrawn in the meantime; reload it');
    return this.getOffer(id);
  }

  /** Release the offer to the candidate (someone other than its author approves it by sending). */
  async sendOffer(id: string) {
    const o = await this.getOffer(id);
    assertNotOwnRecord(o as any);
    if (String(o.expiryDate) < today())
      throw new BadRequestException('The offer has expired; change the expiry date first');
    await this.move(
      this.offers,
      id,
      'status',
      ['Draft'],
      { status: 'Sent', sentAt: new Date(), sentBy: actor() },
      'Offer',
    );
    return this.getOffer(id);
  }

  async acceptOffer(id: string) {
    const o = await this.getOffer(id);
    if (o.status === 'Sent' && String(o.expiryDate) < today()) {
      throw new BadRequestException('The offer has expired');
    }
    await this.move(
      this.offers,
      id,
      'status',
      ['Sent'],
      { status: 'Accepted', respondedAt: new Date() },
      'Offer',
    );
    return this.getOffer(id);
  }

  /** Declined: the candidate leaves the pipeline. */
  async declineOffer(id: string, reason: string) {
    await this.ds.transaction(async (m) => {
      const res = await m.update(
        JobOffer,
        { id, status: 'Sent' },
        { status: 'Declined', respondedAt: new Date(), declineReason: reason.trim() },
      );
      if (!res.affected) throw new ConflictException('Only a sent offer can be declined');
      const o = await m.findOneOrFail(JobOffer, { where: { id } });
      await m.update(
        JobCandidate,
        { id: o.candidateId, stage: 'Offer' },
        { stage: 'Withdrawn', rejectionReason: `Declined offer: ${reason.trim()}` },
      );
    });
    return this.getOffer(id);
  }

  /** Withdrawn by the company: the candidate goes back to the interview stage. */
  async withdrawOffer(id: string, reason: string) {
    await this.ds.transaction(async (m) => {
      const res = await m.update(
        JobOffer,
        { id, status: In(['Draft', 'Sent']) },
        { status: 'Withdrawn', withdrawReason: reason.trim() },
      );
      if (!res.affected) throw new ConflictException('Only a draft or sent offer can be withdrawn');
      const o = await m.findOneOrFail(JobOffer, { where: { id } });
      await m.update(JobCandidate, { id: o.candidateId, stage: 'Offer' }, { stage: 'Interview' });
    });
    return this.getOffer(id);
  }

  // ------------------------------------------------------------------- hire

  /**
   * Hire a candidate with an accepted offer: creates the employee record
   * (on probation when the offer has a probation period), marks the candidate
   * hired and fills a position; the requisition is Filled at its last opening.
   */
  async hire(candidateId: string, dto: HireCandidateDto) {
    const c = await this.getCandidate(candidateId);
    if (c.stage !== 'Offer')
      throw new BadRequestException(
        `Only a candidate with an accepted offer can be hired (stage ${c.stage})`,
      );
    const offer = await this.offers.findOne({ where: { candidateId, status: 'Accepted' } });
    if (!offer) throw new BadRequestException('The candidate has not accepted an offer');
    const tooLong = [
      ['first name', c.firstName, 50],
      ['last name', c.lastName, 50],
      ['email', c.email, 100],
      ['phone', c.phone, 20],
    ].filter(([, v, max]) => v && String(v).length > (max as number));
    if (tooLong.length) {
      throw new BadRequestException(
        `Shorten the candidate's ${tooLong.map(([f, , max]) => `${f} (max ${max})`).join(', ')} before hiring`,
      );
    }
    const employees = this.ds.getRepository(Employee);
    if (
      dto.employeeCode &&
      (await employees.findOne({ where: { employeeCode: dto.employeeCode } }))
    ) {
      throw new ConflictException(`Employee code ${dto.employeeCode} is already in use`);
    }
    const employeeCode =
      dto.employeeCode?.trim() ||
      (await nextDocumentNumber(employees, 'employeeCode', { prefix: 'EMP', width: 4 }));
    const joiningDate = dto.joiningDate || offer.joiningDate;
    const probation = offer.probationMonths ?? 0;
    const probationEnd = new Date(`${joiningDate}T00:00:00Z`);
    probationEnd.setUTCMonth(probationEnd.getUTCMonth() + probation);

    const hired = await this.ds.transaction(async (m) => {
      // Reserve one remaining opening atomically; concurrent hires of different
      // candidates cannot push filled past openings.
      const seat = await m
        .createQueryBuilder()
        .update(JobRequisition)
        .set({ filled: () => '"filled" + 1' } as any)
        .where('id = :id', { id: c.requisitionId })
        .andWhere('"filled" < "openings"')
        .execute();
      if (!seat.affected)
        throw new ConflictException('Every opening on this requisition is already filled');
      const res = await m.update(
        JobCandidate,
        { id: candidateId, stage: 'Offer' },
        { stage: 'Hired', hiredAt: new Date(), employeeCode },
      );
      if (!res.affected)
        throw new ConflictException('The candidate was hired or moved on in the meantime');
      const employee = await m.save(
        m.create(Employee, {
          employeeCode,
          firstName: c.firstName,
          lastName: c.lastName,
          fullName: `${c.firstName} ${c.lastName}`.trim(),
          personalEmail: c.email,
          mobileNumber: c.phone,
          dateOfBirth: (dto.dateOfBirth as any) ?? null,
          gender: (dto.gender as Gender) ?? null,
          currentAddress: dto.currentAddress ?? null,
          departmentId: offer.departmentId,
          designationId: offer.designationId,
          employmentType: (offer.employmentType as EmploymentType) ?? EmploymentType.FULL_TIME,
          joiningDate: joiningDate as any,
          probationEndDate: probation ? (probationEnd.toISOString().slice(0, 10) as any) : null,
          reportingManagerName: dto.reportingManagerName ?? null,
          workLocation: offer.workLocation,
          ctc: offer.annualCtc as any,
          status: probation ? EmployeeStatus.ON_PROBATION : EmployeeStatus.ACTIVE,
          skills: c.skills
            ? c.skills
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : null,
        } as Partial<Employee>),
      );
      await m.update(JobCandidate, { id: candidateId }, { employeeId: employee.id });
      const r = await m.findOneOrFail(JobRequisition, { where: { id: c.requisitionId } });
      if (r.filled >= r.openings && r.status === 'Open') {
        await m.update(JobRequisition, { id: r.id }, { status: 'Filled', closedAt: new Date() });
      }
      return {
        candidateId,
        employeeId: employee.id,
        employeeCode,
        requisitionStatus: r.filled >= r.openings ? 'Filled' : r.status,
      };
    });
    // The new employee starts onboarding with the offer step done.
    let onboardingId: string | undefined;
    try {
      onboardingId = (
        await this.joiners?.start({
          employeeId: hired.employeeId,
          expectedJoiningDate: joiningDate,
          offerAccepted: true,
        })
      )?.id;
    } catch (err) {
      this.logger.warn(
        `Hired ${employeeCode} but could not start onboarding: ${(err as Error).message}`,
      );
    }
    return { ...hired, onboardingId };
  }

  // ---------------------------------------------------------------- summary

  async summary(): Promise<RecruitmentSummary> {
    const [reqs, cands, upcoming, offers] = await Promise.all([
      this.requisitions.find(),
      this.candidates.find({ select: ['id', 'stage', 'hiredAt'] }),
      this.interviews.count({ where: { status: 'Scheduled' } }),
      this.offers.count({ where: { status: 'Sent' } }),
    ]);
    const open = reqs.filter((r) => r.status === 'Open');
    const byStage: Record<string, number> = {};
    for (const c of cands) byStage[c.stage] = (byStage[c.stage] ?? 0) + 1;
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    return {
      openRequisitions: open.length,
      openPositions: open.reduce((n, r) => n + Math.max(0, r.openings - r.filled), 0),
      pendingApproval: reqs.filter((r) => r.status === 'Pending Approval').length,
      activeCandidates: cands.filter((c) => OPEN_STAGES.includes(c.stage)).length,
      byStage,
      interviewsUpcoming: upcoming,
      offersOutstanding: offers,
      hiredThisMonth: cands.filter((c) => c.hiredAt && new Date(c.hiredAt) >= monthStart).length,
    };
  }
}

export type { RequisitionStatus };
