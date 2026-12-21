import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Employee } from '../entities/employee.entity';
import { PerformanceGoal } from '../entities/performance-goal.entity';
import { sessionEmployee } from '../services/session-employee';
import { DeclineRequestDto, GiveFeedbackDto, RequestFeedbackDto } from './feedback.dto';

/** performance-goals record types that only their sender / recipient may read. */
export const FEEDBACK_GIVEN = 'feedback-given';
export const FEEDBACK_REQUEST = 'feedback-request';
export const PRIVATE_PERFORMANCE_RECORDS = [FEEDBACK_GIVEN, FEEDBACK_REQUEST, 'peer-feedback'];

const nameOf = (e: Pick<Employee, 'fullName' | 'firstName' | 'lastName' | 'employeeCode'>) =>
  e.fullName || [e.firstName, e.lastName].filter(Boolean).join(' ') || e.employeeCode;
const today = () => new Date().toISOString().slice(0, 10);

/** A feedback row as the recipient sees it (anonymous senders hidden). */
export function receivedView(row: Pick<PerformanceGoal, 'id' | 'data' | 'createdAt'>) {
  const d = row.data ?? {};
  const anonymous = Boolean(d.anonymous ?? d.isAnonymous);
  return {
    id: row.id,
    type: String(d.type ?? 'praise'),
    category: String(d.category ?? 'general'),
    message: String(d.message ?? d.feedbackText ?? d.preview ?? ''),
    anonymous,
    fromName: anonymous ? null : (d.fromName ?? null),
    fromRole: anonymous ? null : (d.fromRole ?? null),
    requestId: d.requestId ?? null,
    date: String(
      d.date ?? (row.createdAt ? new Date(row.createdAt).toISOString().slice(0, 10) : ''),
    ),
  };
}

export function givenView(row: Pick<PerformanceGoal, 'id' | 'data' | 'createdAt'>) {
  const d = row.data ?? {};
  return {
    ...receivedView(row),
    fromName: d.fromName ?? null,
    toEmployeeId: String(d.toEmployeeId ?? d.employeeId ?? ''),
    toName: String(d.toName ?? d.employee ?? ''),
  };
}

export function requestView(
  row: Pick<PerformanceGoal, 'id' | 'status' | 'data' | 'createdAt'>,
  now = today(),
) {
  const d = row.data ?? {};
  const status = String(row.status ?? 'pending');
  const dueDate = d.dueDate ? String(d.dueDate).slice(0, 10) : null;
  return {
    id: row.id,
    status,
    overdue: status === 'pending' && !!dueDate && dueDate < now,
    requesterId: String(d.requesterId ?? ''),
    requesterName: String(d.requesterName ?? ''),
    responderId: String(d.responderId ?? ''),
    responderName: String(d.responderName ?? ''),
    topics: Array.isArray(d.topics) ? d.topics.map(String) : [],
    message: String(d.message ?? ''),
    dueDate,
    requestedAt: String(
      d.requestedAt ?? (row.createdAt ? new Date(row.createdAt).toISOString() : ''),
    ),
    answeredAt: d.answeredAt ?? null,
    declineReason: d.declineReason ?? null,
  };
}

/**
 * Continuous feedback between colleagues, stored as performance-goals rows:
 * `feedback-given` (from the signed-in employee to a colleague) and
 * `feedback-request` (one row per colleague asked). Each person reads only
 * what they sent or received; anonymous feedback hides the sender.
 */
@Injectable()
export class FeedbackService {
  constructor(
    @InjectRepository(PerformanceGoal) private readonly goals: Repository<PerformanceGoal>,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    private readonly dataSource: DataSource,
  ) {}

  private async me(): Promise<Employee> {
    const e = TenantContext.current()?.employeeId ? await sessionEmployee(this.dataSource) : null;
    if (!e) throw new BadRequestException('Your login is not linked to an employee record');
    return (
      (await this.employees.findOne({ where: { id: e.id }, relations: ['designation'] })) ??
      (e as Employee)
    );
  }

  private async rows(recordType: string): Promise<PerformanceGoal[]> {
    return this.goals.find({ where: { recordType }, order: { createdAt: 'DESC' } });
  }

  async received() {
    const me = await this.me();
    return (await this.rows(FEEDBACK_GIVEN))
      .filter((r) => (r.data?.toEmployeeId ?? r.data?.employeeId) === me.id)
      .map(receivedView);
  }

  async given() {
    const me = await this.me();
    return (await this.rows(FEEDBACK_GIVEN))
      .filter((r) => r.data?.fromEmployeeId === me.id)
      .map(givenView);
  }

  async give(dto: GiveFeedbackDto) {
    const me = await this.me();
    if (dto.toEmployeeId === me.id)
      throw new BadRequestException('You cannot give feedback to yourself');
    const to = await this.employees.findOne({ where: { id: dto.toEmployeeId } });
    if (!to) throw new NotFoundException('Employee not found');
    return this.dataSource.transaction(async (m) => {
      const repo = m.getRepository(PerformanceGoal);
      let req: PerformanceGoal | null = null;
      if (dto.requestId) {
        req = await repo.findOne({
          where: { id: dto.requestId, recordType: FEEDBACK_REQUEST },
          lock: { mode: 'pessimistic_write' },
        });
        if (!req || req.data?.responderId !== me.id)
          throw new NotFoundException('Feedback request not found');
        if (req.data?.requesterId !== to.id)
          throw new BadRequestException('This request is from someone else');
        if (req.status !== 'pending')
          throw new ConflictException(`This request is already ${req.status}`);
      }
      const saved = await repo.save(
        repo.create({
          recordType: FEEDBACK_GIVEN,
          title: `${dto.type} for ${nameOf(to)}`,
          status: 'submitted',
          data: {
            toEmployeeId: to.id,
            toName: nameOf(to),
            employeeCode: to.employeeCode,
            fromEmployeeId: me.id,
            fromUserId: TenantContext.current()?.userId ?? null,
            fromName: nameOf(me),
            fromRole: me.designation?.title ?? null,
            type: dto.type,
            category: dto.category ?? 'general',
            message: dto.message.trim(),
            anonymous: Boolean(dto.anonymous),
            requestId: dto.requestId ?? null,
            date: today(),
          },
        } as Partial<PerformanceGoal>),
      );
      if (req) {
        req.status = 'answered';
        req.data = {
          ...(req.data ?? {}),
          answeredAt: new Date().toISOString(),
          feedbackId: saved.id,
        };
        await repo.save(req);
      }
      return givenView(saved);
    });
  }

  /** Requests the signed-in employee sent, and those waiting for their answer. */
  async requests() {
    const me = await this.me();
    const rows = (await this.rows(FEEDBACK_REQUEST)).map((r) => requestView(r));
    return {
      sent: rows.filter((r) => r.requesterId === me.id),
      inbox: rows.filter((r) => r.responderId === me.id),
    };
  }

  async request(dto: RequestFeedbackDto) {
    const me = await this.me();
    const ids = Array.from(new Set(dto.fromEmployeeIds)).filter((id) => id !== me.id);
    if (!ids.length)
      throw new BadRequestException('Choose at least one colleague other than yourself');
    if (dto.dueDate && dto.dueDate.slice(0, 10) < today())
      throw new BadRequestException('The due date is in the past');
    const people = await this.employees.find({ where: { id: In(ids) } });
    if (people.length !== ids.length)
      throw new NotFoundException('One or more employees were not found');
    const open = (await this.rows(FEEDBACK_REQUEST)).filter(
      (r) => r.status === 'pending' && r.data?.requesterId === me.id,
    );
    const already = people.filter((p) => open.some((r) => r.data?.responderId === p.id));
    if (already.length)
      throw new ConflictException(
        `You already have an open request with ${already.map(nameOf).join(', ')}`,
      );
    const requestedAt = new Date().toISOString();
    const saved = await this.goals.save(
      people.map((p) =>
        this.goals.create({
          recordType: FEEDBACK_REQUEST,
          title: `Feedback request from ${nameOf(me)} to ${nameOf(p)}`,
          status: 'pending',
          data: {
            requesterId: me.id,
            requesterName: nameOf(me),
            responderId: p.id,
            responderName: nameOf(p),
            topics: dto.topics ?? [],
            message: dto.message?.trim() ?? '',
            dueDate: dto.dueDate ? dto.dueDate.slice(0, 10) : null,
            requestedAt,
          },
        } as Partial<PerformanceGoal>),
      ),
    );
    return saved.map((r) => requestView(r));
  }

  async decline(id: string, dto: DeclineRequestDto) {
    const me = await this.me();
    const row = await this.goals.findOne({ where: { id, recordType: FEEDBACK_REQUEST } });
    if (!row || row.data?.responderId !== me.id)
      throw new NotFoundException('Feedback request not found');
    const res = await this.goals
      .createQueryBuilder()
      .update()
      .set({
        status: 'declined',
        data: {
          ...(row.data ?? {}),
          declineReason: dto.reason?.trim() ?? '',
          answeredAt: new Date().toISOString(),
        },
      } as Record<string, unknown>)
      .where('id = :id AND status = :pending', { id, pending: 'pending' })
      .execute();
    if (!res.affected) throw new ConflictException(`This request is already ${row.status}`);
    return requestView({
      ...row,
      status: 'declined',
      data: { ...(row.data ?? {}), declineReason: dto.reason?.trim() ?? '' },
    });
  }

  /** Requester withdraws a pending request. */
  async withdraw(id: string) {
    const me = await this.me();
    const row = await this.goals.findOne({ where: { id, recordType: FEEDBACK_REQUEST } });
    if (!row || row.data?.requesterId !== me.id)
      throw new NotFoundException('Feedback request not found');
    const res = await this.goals
      .createQueryBuilder()
      .update()
      .set({ status: 'withdrawn' } as Record<string, unknown>)
      .where('id = :id AND status = :pending', { id, pending: 'pending' })
      .execute();
    if (!res.affected) throw new ConflictException(`This request is already ${row.status}`);
    return { id, status: 'withdrawn' };
  }
}
