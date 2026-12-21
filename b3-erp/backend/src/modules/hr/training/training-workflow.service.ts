import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { CertificationTracking } from '../entities/certification-tracking.entity';
import { TrainingAttendance } from '../entities/training-attendance.entity';
import { TrainingEnrollment } from '../entities/training-enrollment.entity';
import { TrainingProgram } from '../entities/training-program.entity';
import { TrainingSchedule } from '../entities/training-schedule.entity';
import { TrainingWaitlist } from '../entities/training-waitlist.entity';
import { AttendanceDto, CompleteDto, EnrolDto } from './training-workflow.dto';

const actor = () => TenantContext.current()?.username ?? 'system';
const today = () => new Date().toISOString().slice(0, 10);
const norm = (s?: string | null) =>
  String(s ?? '')
    .trim()
    .toLowerCase();

/** Enrolment statuses that hold a seat on the program and its batch. */
export const SEAT_HOLDING = ['pending', 'approved', 'in_progress'];
/** A participant passes with this score (out of 100)... */
export const PASS_MARK = 60;
/** ...and at least this share of the recorded sessions attended. */
export const MIN_ATTENDANCE = 75;

export type EnrolResult =
  | { outcome: 'enrolled'; enrollment: TrainingEnrollment }
  | { outcome: 'waitlisted'; waitlist: TrainingWaitlist };

/**
 * A training program goes draft -> active (published) -> completed (closed).
 * An employee enrols on an active program (and optionally one of its batches):
 * the enrolment holds a seat (pending), a manager approves or rejects it,
 * attendance is recorded per session, and completion with a score passes or
 * fails the participant. Passing a certifying program issues a certification
 * record. When the program or batch is full the request joins the waitlist;
 * a released seat notifies the first person waiting. Seat counts move with a
 * conditional update, so two people can't take the last seat.
 */
@Injectable()
export class TrainingWorkflowService {
  constructor(
    @InjectRepository(TrainingProgram) private readonly programs: Repository<TrainingProgram>,
    @InjectRepository(TrainingEnrollment)
    private readonly enrollments: Repository<TrainingEnrollment>,
    @InjectRepository(TrainingAttendance)
    private readonly attendance: Repository<TrainingAttendance>,
    private readonly dataSource: DataSource,
  ) {}

  private async program(id: string, m?: EntityManager): Promise<TrainingProgram> {
    const p = await (m ? m.getRepository(TrainingProgram) : this.programs).findOne({
      where: { id },
    });
    if (!p) throw new NotFoundException('Training program not found');
    return p;
  }

  private async enrollment(id: string): Promise<TrainingEnrollment> {
    const e = await this.enrollments.findOne({ where: { id } });
    if (!e) throw new NotFoundException('Enrolment not found');
    return e;
  }

  // ---------------------------------------------------------------- programs

  async publish(id: string): Promise<TrainingProgram> {
    const p = await this.program(id);
    if (norm(p.status) !== 'draft')
      throw new BadRequestException(
        `${p.title ?? 'The program'} is ${p.status}; only a draft can be published`,
      );
    if (!p.title?.trim())
      throw new BadRequestException('Give the program a title before publishing it');
    if (!(Number(p.duration) > 0))
      throw new BadRequestException('Give the program a duration before publishing it');
    p.status = 'active';
    return this.programs.save(p);
  }

  async close(id: string): Promise<TrainingProgram> {
    const p = await this.program(id);
    if (norm(p.status) !== 'active')
      throw new BadRequestException(
        `${p.title ?? 'The program'} is ${p.status}; only an active program can be closed`,
      );
    const open = await this.enrollments.count({
      where: { programId: id, status: In(['pending', 'approved', 'in_progress']) },
    });
    if (open)
      throw new BadRequestException(
        `${open} enrolment(s) are still open; complete, reject or cancel them first`,
      );
    p.status = 'completed';
    return this.programs.save(p);
  }

  // ------------------------------------------------------------- enrolments

  /** Takes a seat on `table` row `id` only while enrolled < capacity (no capacity = unlimited). */
  private async takeSeat(
    m: EntityManager,
    entity: typeof TrainingProgram | typeof TrainingSchedule,
    id: string,
  ) {
    const res = await m
      .createQueryBuilder()
      .update(entity)
      .set({ enrolled: () => 'COALESCE(enrolled, 0) + 1' } as any)
      .where('id = :id', { id })
      .andWhere('(capacity IS NULL OR capacity <= 0 OR COALESCE(enrolled, 0) < capacity)')
      .execute();
    return !!res.affected;
  }

  private async releaseSeat(m: EntityManager, e: TrainingEnrollment) {
    if (e.programId) {
      await m
        .createQueryBuilder()
        .update(TrainingProgram)
        .set({ enrolled: () => 'GREATEST(COALESCE(enrolled, 0) - 1, 0)' } as any)
        .where('id = :id', { id: e.programId })
        .execute();
    }
    if (e.scheduleId) {
      await m
        .createQueryBuilder()
        .update(TrainingSchedule)
        .set({ enrolled: () => 'GREATEST(COALESCE(enrolled, 0) - 1, 0)' } as any)
        .where('id = :id', { id: e.scheduleId })
        .execute();
    }
    // The first person waiting for this program/batch is told a seat is free.
    const wl = m.getRepository(TrainingWaitlist);
    const next = await wl.findOne({
      where: e.scheduleId
        ? { scheduleId: e.scheduleId, status: 'waiting' }
        : { programId: e.programId!, status: 'waiting' },
      order: { position: 'ASC' },
    });
    if (next) {
      next.status = 'notified';
      next.notifiedAt = new Date();
      await wl.save(next);
    }
  }

  async enrol(programId: string, dto: EnrolDto): Promise<EnrolResult> {
    const p = await this.program(programId);
    if (norm(p.status) !== 'active')
      throw new BadRequestException(
        `${p.title ?? 'The program'} is ${p.status}; enrolment is only open on an active program`,
      );
    const name = dto.employeeName.trim();
    const who = dto.employeeCode?.trim() || dto.employeeId?.trim();
    // A waitlist entry is this employee's when its identifier is one of theirs;
    // the name is the fallback only when either side has no identifier, so a
    // namesake with a different identifier is never taken for them.
    const ids = new Set([dto.employeeId, dto.employeeCode].map(norm).filter(Boolean));
    const isMine = (w: TrainingWaitlist) =>
      ids.size && norm(w.employeeId)
        ? ids.has(norm(w.employeeId))
        : norm(w.employeeName) === norm(name);

    return this.dataSource.transaction(async (m) => {
      // Lock the program row so two enrolments of the same person serialize:
      // the second one sees the first one's seat in the duplicate check.
      await m
        .getRepository(TrainingProgram)
        .findOne({ where: { id: programId }, lock: { mode: 'pessimistic_write' } });
      const holding = await m
        .getRepository(TrainingEnrollment)
        .find({ where: { programId, status: In(SEAT_HOLDING) } });
      const dup = holding.find((e) =>
        who
          ? norm(e.employeeCode) === norm(who) || norm(e.employeeId) === norm(who)
          : norm(e.employeeName) === norm(name),
      );
      if (dup)
        throw new ConflictException(`${name} already holds a seat on ${p.title} (${dup.status})`);
      let schedule: TrainingSchedule | null = null;
      if (dto.scheduleId) {
        schedule = await m
          .getRepository(TrainingSchedule)
          .findOne({ where: { id: dto.scheduleId } });
        if (!schedule || schedule.programId !== programId)
          throw new BadRequestException('That batch does not belong to this program');
        if (['completed', 'cancelled'].includes(norm(schedule.status)))
          throw new BadRequestException(`Batch ${schedule.title ?? ''} is ${schedule.status}`);
      }
      const gotProgramSeat = await this.takeSeat(m, TrainingProgram, programId);
      const gotBatchSeat =
        gotProgramSeat && (!schedule || (await this.takeSeat(m, TrainingSchedule, schedule.id)));
      if (!gotProgramSeat || !gotBatchSeat) {
        if (gotProgramSeat) {
          await m
            .createQueryBuilder()
            .update(TrainingProgram)
            .set({ enrolled: () => 'GREATEST(COALESCE(enrolled, 0) - 1, 0)' } as any)
            .where('id = :id', { id: programId })
            .execute();
        }
        const wl = m.getRepository(TrainingWaitlist);
        const queued = await wl.find({ where: { programId, status: In(['waiting', 'notified']) } });
        const already = queued.find(isMine);
        if (already)
          throw new ConflictException(
            `${name} is already on the waitlist (position ${already.position})`,
          );
        const ahead = await wl.count({
          where: schedule ? { scheduleId: schedule.id } : { programId },
        });
        const entry = await wl.save(
          wl.create({
            companyId: p.companyId,
            programId,
            scheduleId: schedule?.id ?? (null as any),
            employeeId: dto.employeeId ?? dto.employeeCode ?? (null as any),
            employeeName: name,
            position: ahead + 1,
            status: 'waiting',
          }),
        );
        return { outcome: 'waitlisted' as const, waitlist: entry };
      }
      const repo = m.getRepository(TrainingEnrollment);
      const enrollment = await repo.save(
        repo.create({
          companyId: p.companyId,
          programId,
          scheduleId: schedule?.id ?? null,
          programCode: p.code,
          programTitle: p.title,
          category: p.category,
          duration: p.duration,
          instructor: schedule?.trainer ?? p.instructor,
          location: schedule?.location ?? p.location,
          mode: p.mode,
          startDate: schedule?.startDate ?? (null as any),
          endDate: schedule?.endDate ?? (null as any),
          employeeId: dto.employeeId ?? (null as any),
          employeeName: name,
          employeeCode: dto.employeeCode ?? null,
          department: dto.department ?? null,
          justification: dto.justification ?? null,
          status: 'pending',
          progress: 0,
          attendance: 0,
          certification: false,
        }),
      );
      // A waitlisted employee who got a seat is no longer waiting for one.
      const wl = m.getRepository(TrainingWaitlist);
      const waiting = await wl.find({ where: { programId, status: In(['waiting', 'notified']) } });
      const mine = waiting.filter(isMine);
      if (mine.length) await wl.update({ id: In(mine.map((w) => w.id)) }, { status: 'enrolled' });
      return { outcome: 'enrolled' as const, enrollment };
    });
  }

  /** Moves the enrolment only if it is still in one of `from`. */
  private async move(
    m: EntityManager,
    e: TrainingEnrollment,
    from: string[],
    patch: Partial<TrainingEnrollment>,
  ) {
    const res = await m
      .createQueryBuilder()
      .update(TrainingEnrollment)
      .set(patch as any)
      .where('id = :id', { id: e.id })
      .andWhere('status IN (:...from)', { from })
      .execute();
    if (!res.affected)
      throw new ConflictException(
        `The enrolment of ${e.employeeName} changed in the meantime; reload it`,
      );
  }

  async approve(id: string, note?: string): Promise<TrainingEnrollment> {
    const e = await this.enrollment(id);
    if (e.status !== 'pending')
      throw new BadRequestException(
        `The enrolment is ${e.status}; only a pending request can be approved`,
      );
    await this.dataSource.transaction((m) =>
      this.move(m, e, ['pending'], {
        status: 'approved',
        decidedBy: actor(),
        decidedAt: new Date(),
        decisionNote: note ?? null,
      }),
    );
    return this.enrollment(id);
  }

  async reject(id: string, reason: string): Promise<TrainingEnrollment> {
    const e = await this.enrollment(id);
    if (e.status !== 'pending')
      throw new BadRequestException(
        `The enrolment is ${e.status}; only a pending request can be rejected`,
      );
    if (!reason?.trim()) throw new BadRequestException('Give a reason for the rejection');
    await this.dataSource.transaction(async (m) => {
      await this.move(m, e, ['pending'], {
        status: 'rejected',
        decidedBy: actor(),
        decidedAt: new Date(),
        decisionNote: reason.trim(),
      });
      await this.releaseSeat(m, e);
    });
    return this.enrollment(id);
  }

  async cancel(id: string, reason?: string): Promise<TrainingEnrollment> {
    const e = await this.enrollment(id);
    if (!['pending', 'approved'].includes(e.status))
      throw new BadRequestException(`The enrolment is ${e.status}; it can no longer be cancelled`);
    await this.dataSource.transaction(async (m) => {
      await this.move(m, e, ['pending', 'approved'], {
        status: 'cancelled',
        decisionNote: reason ?? e.decisionNote,
      });
      await this.releaseSeat(m, e);
    });
    return this.enrollment(id);
  }

  async attendanceFor(id: string): Promise<TrainingAttendance[]> {
    await this.enrollment(id);
    return this.attendance.find({ where: { enrollmentId: id }, order: { date: 'ASC' } });
  }

  /** One mark per enrolment per day (re-marking the same day corrects it). */
  async markAttendance(id: string, dto: AttendanceDto): Promise<TrainingEnrollment> {
    const e = await this.enrollment(id);
    if (!['approved', 'in_progress'].includes(e.status))
      throw new BadRequestException(
        `The enrolment is ${e.status}; attendance is recorded for approved participants`,
      );
    const date = dto.date.slice(0, 10);
    if (date > today())
      throw new BadRequestException('Attendance cannot be recorded for a future date');
    if (e.startDate && date < String(e.startDate).slice(0, 10))
      throw new BadRequestException(`The batch starts on ${e.startDate}`);
    await this.dataSource.transaction(async (m) => {
      // Lock the enrolment so concurrent marks aggregate over a consistent set of rows.
      const locked = await m
        .getRepository(TrainingEnrollment)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!locked || !['approved', 'in_progress'].includes(locked.status)) {
        throw new ConflictException(
          `The enrolment of ${e.employeeName} changed in the meantime; reload it`,
        );
      }
      const repo = m.getRepository(TrainingAttendance);
      const existing = await repo.findOne({ where: { enrollmentId: id, date } });
      if (existing) {
        existing.status = dto.status;
        existing.note = dto.note ?? existing.note;
        await repo.save(existing);
      } else {
        await repo.save(
          repo.create({
            companyId: e.companyId,
            enrollmentId: id,
            scheduleId: e.scheduleId ?? (null as any),
            employeeId: e.employeeId,
            employeeName: e.employeeName,
            date,
            status: dto.status,
            note: dto.note ?? (null as any),
          }),
        );
      }
      const rows = await repo.find({ where: { enrollmentId: id } });
      const counted = rows.filter((r) => r.status !== 'excused');
      const present = counted.filter((r) => r.status === 'present' || r.status === 'late').length;
      const pct = counted.length ? Math.round((present / counted.length) * 100) : 100;
      await this.move(m, e, ['approved', 'in_progress'], {
        status: 'in_progress',
        attendance: pct,
      });
    });
    return this.enrollment(id);
  }

  /**
   * Records the final score. Passing needs the pass mark and the minimum
   * attendance; a pass on a certifying program issues a certification.
   */
  async complete(id: string, dto: CompleteDto): Promise<TrainingEnrollment> {
    const e = await this.enrollment(id);
    if (!['approved', 'in_progress'].includes(e.status))
      throw new BadRequestException(
        `The enrolment is ${e.status}; only an approved participant can be completed`,
      );
    if (dto.certificateExpiry && dto.certificateExpiry.slice(0, 10) <= today())
      throw new BadRequestException('The certificate expiry must be in the future');
    await this.dataSource.transaction(async (m) => {
      // Lock the enrolment so attendance being marked concurrently is either
      // fully in the percentage used here or rejected afterwards.
      const locked = await m
        .getRepository(TrainingEnrollment)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!locked || !['approved', 'in_progress'].includes(locked.status)) {
        throw new ConflictException(
          `The enrolment of ${e.employeeName} changed in the meantime; reload it`,
        );
      }
      const sessions = await m
        .getRepository(TrainingAttendance)
        .count({ where: { enrollmentId: id } });
      const attendancePct = sessions ? Number(locked.attendance) : 100;
      const passed = dto.score >= PASS_MARK && attendancePct >= MIN_ATTENDANCE;
      const p = e.programId ? await this.program(e.programId, m) : null;
      let certificateId: string | null = null;
      if (passed && p?.certification) {
        const certs = m.getRepository(CertificationTracking);
        const cert = await certs.save(
          certs.create({
            companyId: e.companyId,
            employeeId: e.employeeId,
            employeeName: e.employeeName,
            employeeCode: e.employeeCode ?? (null as any),
            name: p.title,
            issuer: 'Internal training',
            issueDate: today(),
            expiryDate: dto.certificateExpiry?.slice(0, 10) ?? (null as any),
            status: 'active',
            renewalHistory: [],
          }),
        );
        certificateId = cert.id;
      }
      await this.move(m, e, ['approved', 'in_progress'], {
        status: passed ? 'completed' : 'failed',
        score: dto.score,
        passed,
        progress: 100,
        attendance: attendancePct,
        certification: !!certificateId,
        certificateId,
        completedAt: new Date(),
        decisionNote: dto.note ?? e.decisionNote,
      });
    });
    return this.enrollment(id);
  }
}
