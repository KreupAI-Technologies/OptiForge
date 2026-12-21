import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import {
  LeaveApplication,
  LeaveApplicationStatus,
  LeavePeriod,
} from '../entities/leave-application.entity';
import { LeaveBalance } from '../entities/leave-balance.entity';
import { LeaveType, LeaveTypeStatus } from '../entities/leave-type.entity';
import { nextDocumentNumber } from '../../../common/numbering';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { TenantContext } from '../../../common/tenancy/tenant-context';

const S = LeaveApplicationStatus;
const DAY = 86_400_000;
const actor = () => TenantContext.current()?.username ?? 'system';
const iso = (d: Date | string) =>
  typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10);
const today = () => new Date().toISOString().slice(0, 10);

/** Fields only the workflow sets. */
const WORKFLOW = [
  'id',
  'companyId',
  'applicationNumber',
  'applicationDate',
  'status',
  'totalDays',
  'submit',
  'approver1Id',
  'approver1Name',
  'approver1Date',
  'approver1Remarks',
  'approver2Id',
  'approver2Name',
  'approver2Date',
  'approver2Remarks',
  'finalApproverId',
  'finalApproverName',
  'finalApprovalDate',
  'rejectionReason',
  'rejectedBy',
  'rejectedDate',
  'cancellationReason',
  'cancelledBy',
  'cancelledDate',
  'createdBy',
  'updatedBy',
  'createdAt',
  'updatedAt',
];

type Input = Record<string, any> & { submit?: boolean };

/**
 * Leave applications:
 *   Draft -> Submitted (the days are held as pending on the balance) ->
 *   Approved by someone other than the applicant (pending moves to used) or
 *   Rejected with a reason (pending released) -> a rejected or draft
 *   application can be edited and submitted again. Cancelling before the
 *   leave starts gives the days back.
 *
 * Days are counted from the dates (weekends excluded unless the leave type
 * counts them, half days where the type allows them) and checked against the
 * type's per-application limits, notice and backdating rules, overlaps with
 * the employee's other live applications, and the available balance.
 */
@Injectable()
export class LeaveApplicationService {
  constructor(
    @InjectRepository(LeaveApplication)
    private readonly repository: Repository<LeaveApplication>,
    @InjectRepository(LeaveBalance)
    private readonly leaveBalanceRepository: Repository<LeaveBalance>,
    @InjectRepository(LeaveType)
    private readonly leaveTypes: Repository<LeaveType>,
    private readonly dataSource: DataSource,
  ) {}

  /** Applications with the employee's name/department and the leave type name (no other employee data). */
  private withNames() {
    return this.repository
      .createQueryBuilder('entity')
      .leftJoin('entity.employee', 'employee')
      .addSelect([
        'employee.id',
        'employee.employeeCode',
        'employee.firstName',
        'employee.lastName',
        'employee.fullName',
        'employee.departmentId',
      ])
      .leftJoin('employee.department', 'department')
      .addSelect(['department.id', 'department.name'])
      .leftJoin('entity.leaveType', 'leaveType')
      .addSelect(['leaveType.id', 'leaveType.name', 'leaveType.code']);
  }

  async findAll(filters?: { employeeId?: string; status?: string }): Promise<LeaveApplication[]> {
    const query = this.withNames();
    if (filters?.employeeId)
      query.andWhere('entity.employeeId = :employeeId', { employeeId: filters.employeeId });
    if (filters?.status) query.andWhere('entity.status = :status', { status: filters.status });
    query.orderBy('entity.applicationDate', 'DESC').addOrderBy('entity.createdAt', 'DESC');
    return query.getMany();
  }

  /** For reads only: entities carrying the partial employee relation must not be saved. */
  async findOneWithNames(id: string): Promise<LeaveApplication> {
    const entity = await this.withNames().where('entity.id = :id', { id }).getOne();
    if (!entity) throw new NotFoundException(`Leave Application with ID ${id} not found`);
    return entity;
  }

  async findOne(id: string): Promise<LeaveApplication> {
    const entity = await this.repository.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Leave Application with ID ${id} not found`);
    return entity;
  }

  private clean(input: Input): Partial<LeaveApplication> {
    const out: Record<string, unknown> = { ...input };
    for (const f of WORKFLOW) delete out[f];
    return out as Partial<LeaveApplication>;
  }

  /** Counts the leave days and checks the leave type's rules. */
  private async validate(a: Partial<LeaveApplication>): Promise<{ days: number; type: LeaveType }> {
    if (!a.employeeId || !a.leaveTypeId)
      throw new BadRequestException('Choose the employee and the leave type');
    if (!a.fromDate || !a.toDate) throw new BadRequestException('Enter the leave dates');
    if (!String(a.reason ?? '').trim())
      throw new BadRequestException('Give a reason for the leave');
    const type = await this.leaveTypes.findOne({ where: { id: a.leaveTypeId } });
    if (!type) throw new BadRequestException('Unknown leave type');
    if (type.status && type.status !== LeaveTypeStatus.ACTIVE)
      throw new BadRequestException(`${type.name} is not open for applications`);

    const from = iso(a.fromDate as any);
    const to = iso(a.toDate as any);
    if (to < from) throw new BadRequestException('The leave cannot end before it starts');
    if (new Date(from).getFullYear() !== new Date(to).getFullYear()) {
      throw new BadRequestException('Apply separately for the days in each calendar year');
    }

    let days = 0;
    for (let t = Date.parse(from); t <= Date.parse(to); t += DAY) {
      const wd = new Date(t).getUTCDay();
      if (type.includeWeekends || (wd !== 0 && wd !== 6)) days += 1;
    }
    const half = (p?: LeavePeriod) => p === LeavePeriod.FIRST_HALF || p === LeavePeriod.SECOND_HALF;
    if (half(a.fromDatePeriod) || half(a.toDatePeriod)) {
      if (!type.allowHalfDay)
        throw new BadRequestException(`${type.name} can't be taken in half days`);
      if (from === to) {
        if (a.fromDatePeriod !== a.toDatePeriod && half(a.fromDatePeriod) && half(a.toDatePeriod)) {
          throw new BadRequestException(
            'A one-day half-day leave is either the first or the second half',
          );
        }
        days -= half(a.fromDatePeriod) || half(a.toDatePeriod) ? 0.5 : 0;
      } else {
        if (a.fromDatePeriod === LeavePeriod.FIRST_HALF)
          throw new BadRequestException(
            'A leave over several days can start only in the second half',
          );
        if (a.toDatePeriod === LeavePeriod.SECOND_HALF)
          throw new BadRequestException('A leave over several days can end only in the first half');
        if (half(a.fromDatePeriod)) days -= 0.5;
        if (half(a.toDatePeriod)) days -= 0.5;
      }
    }
    if (days <= 0) throw new BadRequestException('Those dates contain no working days');

    const min = Number(type.minDaysPerApplication ?? 0);
    const max = Number(type.maxDaysPerApplication ?? 0);
    if (min > 0 && days < min)
      throw new BadRequestException(`${type.name} needs at least ${min} day(s) per application`);
    if (max > 0 && days > max)
      throw new BadRequestException(`${type.name} allows at most ${max} day(s) per application`);

    const lead = Math.round((Date.parse(from) - Date.parse(today())) / DAY);
    const notice = Number(type.minAdvanceNoticeDays ?? 0);
    const back = Number(type.maxBackdatedDays ?? 0);
    if (lead >= 0 && notice > 0 && lead < notice)
      throw new BadRequestException(`${type.name} needs ${notice} day(s) notice`);
    if (lead < 0 && -lead > back) {
      throw new BadRequestException(
        back
          ? `${type.name} can be backdated at most ${back} day(s)`
          : `${type.name} can't be applied for past dates`,
      );
    }
    return { days, type };
  }

  private async assertNoOverlap(a: Partial<LeaveApplication>, selfId?: string) {
    const clash = await this.repository
      .createQueryBuilder('l')
      .where('l.employeeId = :e', { e: a.employeeId })
      .andWhere('l.status IN (:...s)', { s: [S.SUBMITTED, S.APPROVED, S.ON_HOLD] })
      .andWhere('l.fromDate <= :to AND l.toDate >= :from', {
        from: iso(a.fromDate as any),
        to: iso(a.toDate as any),
      })
      .andWhere(selfId ? 'l.id <> :id' : '1=1', { id: selfId })
      .getOne();
    if (clash)
      throw new BadRequestException(
        `These dates overlap leave application ${clash.applicationNumber}`,
      );
  }

  async create(input: Input): Promise<LeaveApplication> {
    const body = this.clean(input);
    const { days } = await this.validate(body);
    const applicationNumber = await this.generateApplicationNumber();
    const saved = await this.repository.save(
      this.repository.create({
        ...body,
        fromDatePeriod: body.fromDatePeriod ?? LeavePeriod.FULL_DAY,
        toDatePeriod: body.toDatePeriod ?? LeavePeriod.FULL_DAY,
        totalDays: days,
        applicationNumber,
        applicationDate: new Date(),
        status: S.DRAFT,
        createdBy: actor(),
      }),
    );
    if (!input.submit) return saved;
    try {
      return await this.submit(saved.id);
    } catch (e) {
      // Apply-and-submit is one step for the caller: a refused submission leaves no stray draft.
      await this.repository.delete({ id: saved.id, status: S.DRAFT }).catch(() => undefined);
      throw e;
    }
  }

  async update(id: string, input: Input): Promise<LeaveApplication> {
    const entity = await this.findOne(id);
    if (entity.status !== S.DRAFT && entity.status !== S.REJECTED) {
      throw new BadRequestException(
        `A ${entity.status.toLowerCase()} application can't be edited; cancel it and apply again`,
      );
    }
    Object.assign(entity, this.clean(input));
    const { days } = await this.validate(entity);
    entity.totalDays = days;
    entity.updatedBy = actor();
    return this.repository.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    if (entity.status !== S.DRAFT)
      throw new BadRequestException('Only a draft application can be deleted; cancel it instead');
    await this.repository.remove(entity);
  }

  private async balanceFor(m: EntityManager, a: LeaveApplication): Promise<LeaveBalance | null> {
    return m.getRepository(LeaveBalance).findOne({
      where: {
        employeeId: a.employeeId,
        leaveTypeId: a.leaveTypeId,
        year: new Date(iso(a.fromDate)).getFullYear(),
      },
      lock: { mode: 'pessimistic_write' },
    });
  }

  private async move(
    m: EntityManager,
    b: LeaveBalance | null,
    change: { pending?: number; used?: number },
    a: LeaveApplication,
    what: string,
  ) {
    if (!b) return;
    const r2 = (n: number) => Math.round(n * 100) / 100;
    b.pending = r2(Number(b.pending) + (change.pending ?? 0));
    b.used = r2(Number(b.used) + (change.used ?? 0));
    b.available = r2(Number(b.available) - (change.used ?? 0));
    b.history = [
      ...(b.history ?? []),
      {
        date: new Date(),
        type: what,
        days: Number(a.totalDays),
        reason: a.applicationNumber,
        referenceId: a.id,
      },
    ];
    await m.getRepository(LeaveBalance).save(b);
  }

  /** Conditional status change, so two people acting at once can't both succeed. */
  private async transition(
    m: EntityManager,
    a: LeaveApplication,
    from: LeaveApplicationStatus[],
    patch: Partial<LeaveApplication>,
  ) {
    const res = await m
      .getRepository(LeaveApplication)
      .update({ id: a.id, status: In(from) }, patch);
    if (!res.affected)
      throw new ConflictException('The application changed in the meantime; reload it');
  }

  async submit(id: string): Promise<LeaveApplication> {
    const a = await this.findOne(id);
    if (a.status !== S.DRAFT && a.status !== S.REJECTED) {
      throw new BadRequestException(
        `Only a draft or rejected application can be submitted (this one is ${a.status})`,
      );
    }
    const { days, type } = await this.validate(a);
    if (type.requiresDocument && !a.attachments?.length) {
      throw new BadRequestException(`${type.name} needs a supporting document`);
    }
    await this.assertNoOverlap(a, a.id);
    await this.dataSource.transaction(async (m) => {
      const b = await this.balanceFor(m, a);
      if (type.isPaid !== false && !type.allowNegativeBalance) {
        if (!b)
          throw new BadRequestException(
            `No ${type.name} balance for ${new Date(iso(a.fromDate)).getFullYear()}`,
          );
        const free = Number(b.available) - Number(b.pending);
        if (days > free)
          throw new BadRequestException(
            `Only ${free} day(s) of ${type.name} are available; this needs ${days}`,
          );
      }
      await this.transition(m, a, [S.DRAFT, S.REJECTED], {
        status: S.SUBMITTED,
        totalDays: days,
        rejectionReason: null as any,
        rejectedBy: null as any,
        rejectedDate: null as any,
      });
      a.totalDays = days;
      await this.move(m, b, { pending: days }, a, 'applied');
    });
    return this.findOne(id);
  }

  async approve(id: string, remarks?: string): Promise<LeaveApplication> {
    const a = await this.findOne(id);
    assertNotOwnRecord(a as any);
    if (a.status !== S.SUBMITTED && a.status !== S.ON_HOLD)
      throw new BadRequestException('Only a submitted application can be approved');
    await this.dataSource.transaction(async (m) => {
      await this.transition(m, a, [S.SUBMITTED, S.ON_HOLD], {
        status: S.APPROVED,
        finalApproverId: actor(),
        finalApproverName: actor(),
        finalApprovalDate: new Date(),
        ...(remarks ? { approver1Remarks: remarks } : {}),
      });
      const days = Number(a.totalDays);
      await this.move(
        m,
        await this.balanceFor(m, a),
        { pending: -days, used: days },
        a,
        'approved',
      );
    });
    return this.findOne(id);
  }

  async reject(id: string, reason: string): Promise<LeaveApplication> {
    if (!reason?.trim()) throw new BadRequestException('Say why the leave is rejected');
    const a = await this.findOne(id);
    assertNotOwnRecord(a as any);
    if (a.status !== S.SUBMITTED && a.status !== S.ON_HOLD)
      throw new BadRequestException('Only a submitted application can be rejected');
    await this.dataSource.transaction(async (m) => {
      await this.transition(m, a, [S.SUBMITTED, S.ON_HOLD], {
        status: S.REJECTED,
        rejectedBy: actor(),
        rejectedDate: new Date(),
        rejectionReason: reason.trim(),
      });
      await this.move(
        m,
        await this.balanceFor(m, a),
        { pending: -Number(a.totalDays) },
        a,
        'rejected',
      );
    });
    return this.findOne(id);
  }

  async cancel(id: string, reason?: string): Promise<LeaveApplication> {
    const a = await this.findOne(id);
    const live = [S.DRAFT, S.SUBMITTED, S.ON_HOLD, S.APPROVED];
    if (!live.includes(a.status))
      throw new BadRequestException(`A ${a.status.toLowerCase()} application can't be cancelled`);
    if (a.status === S.APPROVED && iso(a.fromDate) <= today()) {
      throw new BadRequestException('The leave has already started; it can no longer be cancelled');
    }
    await this.dataSource.transaction(async (m) => {
      await this.transition(m, a, [a.status], {
        status: S.CANCELLED,
        cancelledBy: actor(),
        cancelledDate: new Date(),
        cancellationReason: reason?.trim() || (null as any),
      });
      const days = Number(a.totalDays);
      if (a.status === S.APPROVED)
        await this.move(m, await this.balanceFor(m, a), { used: -days }, a, 'cancelled');
      else if (a.status !== S.DRAFT)
        await this.move(m, await this.balanceFor(m, a), { pending: -days }, a, 'withdrawn');
    });
    return this.findOne(id);
  }

  async getLeaveBalance(employeeId: string, leaveTypeId: string): Promise<any> {
    const balance = await this.leaveBalanceRepository.findOne({
      where: { employeeId, leaveTypeId, year: new Date().getFullYear() },
    });
    return balance || { available: 0, used: 0, pending: 0 };
  }

  async getLeaveHistory(employeeId: string, year?: number): Promise<any[]> {
    const query = this.repository
      .createQueryBuilder('leave')
      .where('leave.employeeId = :employeeId', { employeeId });
    if (year) query.andWhere('EXTRACT(YEAR FROM leave.fromDate) = :year', { year });
    query.orderBy('leave.fromDate', 'DESC');
    return query.getMany();
  }

  private async generateApplicationNumber(): Promise<string> {
    const year = new Date().getFullYear();
    return nextDocumentNumber(this.repository, 'applicationNumber', {
      format: (next) => `LA-${year}-${String(next).padStart(6, '0')}`,
    });
  }
}
