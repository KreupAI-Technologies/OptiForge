import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { SafetyWellness } from '../entities/safety-wellness.entity';
import { nextDocumentNumber } from '../../../common/numbering';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';

const actor = () => TenantContext.current()?.username ?? 'system';
const today = () => new Date().toISOString().slice(0, 10);
const addMonths = (date: string, months: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
};

/** RULA-style score bands for a workstation assessment (higher is worse). */
export function ergoRisk(score: number): 'Low' | 'Medium' | 'High' {
  if (score >= 60) return 'High';
  if (score >= 30) return 'Medium';
  return 'Low';
}

/**
 * Occupational health and wellness over one table (recordType):
 * - checkup: scheduled -> completed with a fitness result and the next due
 *   date (unfit / restricted results raise the risk level) or cancelled.
 * - program: active wellness programme with capacity; employees enrol and
 *   withdraw; closed at the end.
 * - occupational: an exposure measurement against its limit. Above the
 *   limit it is 'exceeded' and stays open until the control action is
 *   recorded ('resolved'); within the limit it is 'within-limit'.
 * - ergonomics: workstation assessment scheduled -> scored with
 *   recommendations ('action-required' until each is done) -> completed.
 */
@Injectable()
export class SafetyWellnessService {
  constructor(
    @InjectRepository(SafetyWellness)
    private readonly repo: Repository<SafetyWellness>,
  ) {}

  async findAll(
    companyId: string,
    recordType?: string,
    status?: string,
  ): Promise<SafetyWellness[]> {
    const where: Record<string, any> = { companyId };
    if (recordType) where.recordType = In(recordType.split(','));
    if (status) where.status = In(status.split(','));
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<SafetyWellness> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Wellness record ${id} not found`);
    return entity;
  }

  private async ofType(id: string, recordType: string): Promise<SafetyWellness> {
    const row = await this.findOne(id);
    if (row.recordType !== recordType) throw new BadRequestException(`Not a ${recordType} record`);
    return row;
  }

  private async code(prefix: string) {
    const year = new Date().getFullYear();
    return nextDocumentNumber(this.repo, 'code', {
      format: (n) => `${prefix}-${year}-${String(n).padStart(4, '0')}`,
    });
  }

  // --- Health checkups -----------------------------------------------------------

  async scheduleCheckup(body: {
    employeeName: string;
    employeeId?: string;
    department?: string;
    category: string;
    scheduledDate: string;
    provider: string;
  }): Promise<SafetyWellness> {
    if (body.scheduledDate < today())
      throw new BadRequestException('Schedule the checkup for today or later');
    const companyId = companyOr(undefined, 'company-1');
    const open = await this.repo.findOne({
      where: {
        companyId,
        recordType: 'checkup',
        status: 'scheduled',
        employeeName: body.employeeName.trim(),
        category: body.category,
      },
    });
    if (open)
      throw new BadRequestException(
        `${body.employeeName} already has a ${body.category} checkup scheduled (${open.code})`,
      );
    return this.repo.save(
      this.repo.create({
        companyId,
        recordType: 'checkup',
        code: await this.code('HC'),
        title: `${body.category} checkup`,
        category: body.category,
        employeeName: body.employeeName.trim(),
        employeeId: body.employeeId?.trim() || null,
        department: body.department?.trim() || null,
        scheduledDate: body.scheduledDate,
        provider: body.provider.trim(),
        status: 'scheduled',
        meta: { scheduledBy: actor() },
      } as Partial<SafetyWellness>),
    );
  }

  async recordCheckup(
    id: string,
    body: { completedDate?: string; result: string; restrictions?: string; nextDueMonths: number },
  ): Promise<SafetyWellness> {
    const c = await this.ofType(id, 'checkup');
    if (c.status !== 'scheduled') throw new BadRequestException(`Checkup is ${c.status}`);
    const done = body.completedDate ?? today();
    if (done > today()) throw new BadRequestException('The checkup date cannot be in the future');
    if (body.result === 'Fit with restrictions' && !body.restrictions?.trim()) {
      throw new BadRequestException('Record the restrictions');
    }
    c.status = 'completed';
    c.completedDate = done;
    c.result = body.result;
    c.riskLevel =
      body.result === 'Fit' ? 'Low' : body.result === 'Fit with restrictions' ? 'Medium' : 'High';
    c.nextDue = addMonths(done, body.nextDueMonths);
    c.remarks = (body.restrictions?.trim() || null) as string;
    c.meta = { ...(c.meta ?? {}), recordedBy: actor() };
    return this.repo.save(c);
  }

  async cancel(id: string, reason: string): Promise<SafetyWellness> {
    const c = await this.findOne(id);
    if (c.status !== 'scheduled')
      throw new BadRequestException('Only a scheduled record can be cancelled');
    if (!reason?.trim()) throw new BadRequestException('Give a reason');
    c.status = 'cancelled';
    c.remarks = `Cancelled by ${actor()}: ${reason.trim()}`;
    return this.repo.save(c);
  }

  // --- Programmes ------------------------------------------------------------------

  async createProgram(body: {
    title: string;
    category: string;
    scheduledDate: string;
    endDate: string;
    provider?: string;
    capacity?: number;
    description?: string;
  }): Promise<SafetyWellness> {
    if (body.endDate < body.scheduledDate)
      throw new BadRequestException('The programme ends before it starts');
    return this.repo.save(
      this.repo.create({
        companyId: companyOr(undefined, 'company-1'),
        recordType: 'program',
        code: await this.code('WP'),
        title: body.title.trim(),
        category: body.category,
        scheduledDate: body.scheduledDate,
        nextDue: body.endDate,
        provider: body.provider?.trim() || null,
        description: body.description?.trim() || null,
        participants: 0,
        status: 'active',
        meta: { capacity: body.capacity ?? null, enrolled: [], createdBy: actor() },
      } as Partial<SafetyWellness>),
    );
  }

  async enroll(id: string, employeeName?: string): Promise<SafetyWellness> {
    return this.repo.manager.transaction(async (m) => {
      const repo = m.getRepository(SafetyWellness);
      const p = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!p || p.recordType !== 'program') throw new NotFoundException('Programme not found');
      if (p.status !== 'active') throw new BadRequestException('Enrolment is closed');
      if ((p.nextDue ?? '9') < today()) throw new BadRequestException('This programme has ended');
      const who = employeeName?.trim() || actor();
      const enrolled: Array<{ name: string; at: string; by: string }> = p.meta?.enrolled ?? [];
      if (enrolled.some((e) => e.name.toLowerCase() === who.toLowerCase()))
        throw new BadRequestException(`${who} is already enrolled`);
      const cap = Number(p.meta?.capacity) || 0;
      if (cap && enrolled.length >= cap) throw new BadRequestException('The programme is full');
      const next = [...enrolled, { name: who, at: new Date().toISOString(), by: actor() }];
      p.meta = { ...(p.meta ?? {}), enrolled: next };
      p.participants = next.length;
      return repo.save(p);
    });
  }

  async withdraw(id: string, employeeName?: string): Promise<SafetyWellness> {
    // Same row lock as enroll(), so concurrent joins / withdrawals do not lose enrolments.
    return this.repo.manager.transaction(async (m) => {
      const repo = m.getRepository(SafetyWellness);
      const p = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!p) throw new NotFoundException(`Wellness record ${id} not found`);
      if (p.recordType !== 'program') throw new BadRequestException('Not a program record');
      const who = (employeeName?.trim() || actor()).toLowerCase();
      const enrolled: Array<{ name: string }> = p.meta?.enrolled ?? [];
      if (!enrolled.some((e) => e.name.toLowerCase() === who))
        throw new BadRequestException('Not enrolled');
      const next = enrolled.filter((e) => e.name.toLowerCase() !== who);
      p.meta = { ...(p.meta ?? {}), enrolled: next };
      p.participants = next.length;
      return repo.save(p);
    });
  }

  async closeProgram(id: string): Promise<SafetyWellness> {
    const p = await this.ofType(id, 'program');
    if (p.status !== 'active') throw new BadRequestException('Programme is already closed');
    p.status = 'closed';
    p.completedDate = today();
    p.meta = { ...(p.meta ?? {}), closedBy: actor() };
    return this.repo.save(p);
  }

  // --- Exposure monitoring -----------------------------------------------------------

  async recordExposure(body: {
    exposureType: string;
    title: string;
    department?: string;
    value: number;
    limit: number;
    unit: string;
    measuredOn?: string;
    provider?: string;
  }): Promise<SafetyWellness> {
    const on = body.measuredOn ?? today();
    if (on > today()) throw new BadRequestException('A measurement cannot be in the future');
    if (!(body.limit > 0)) throw new BadRequestException('Give the exposure limit');
    const ratio = body.value / body.limit;
    return this.repo.save(
      this.repo.create({
        companyId: companyOr(undefined, 'company-1'),
        recordType: 'occupational',
        code: await this.code('EXP'),
        exposureType: body.exposureType,
        title: body.title.trim(),
        department: body.department?.trim() || null,
        completedDate: on,
        provider: body.provider?.trim() || null,
        score: Math.round(ratio * 100),
        riskLevel: ratio > 1 ? 'High' : ratio >= 0.8 ? 'Medium' : 'Low',
        status: ratio > 1 ? 'exceeded' : 'within-limit',
        result: `${body.value} ${body.unit} (limit ${body.limit} ${body.unit})`,
        meta: { value: body.value, limit: body.limit, unit: body.unit, measuredBy: actor() },
      } as Partial<SafetyWellness>),
    );
  }

  async resolveExposure(id: string, action: string): Promise<SafetyWellness> {
    const e = await this.ofType(id, 'occupational');
    if (e.status !== 'exceeded')
      throw new BadRequestException('Only an exceeded exposure needs a control action');
    if (!action?.trim()) throw new BadRequestException('Record the control action taken');
    e.status = 'resolved';
    e.meta = { ...(e.meta ?? {}), action: action.trim(), resolvedBy: actor(), resolvedAt: today() };
    return this.repo.save(e);
  }

  // --- Ergonomics -------------------------------------------------------------------

  async scheduleErgo(body: {
    employeeName: string;
    department?: string;
    title: string;
    scheduledDate: string;
    provider: string;
  }): Promise<SafetyWellness> {
    if (body.scheduledDate < today())
      throw new BadRequestException('Schedule the assessment for today or later');
    return this.repo.save(
      this.repo.create({
        companyId: companyOr(undefined, 'company-1'),
        recordType: 'ergonomics',
        code: await this.code('ERG'),
        title: body.title.trim(),
        employeeName: body.employeeName.trim(),
        department: body.department?.trim() || null,
        scheduledDate: body.scheduledDate,
        provider: body.provider.trim(),
        status: 'scheduled',
        meta: { scheduledBy: actor(), recommendations: [] },
      } as Partial<SafetyWellness>),
    );
  }

  async recordErgo(
    id: string,
    body: { score: number; recommendations: string[] },
  ): Promise<SafetyWellness> {
    const a = await this.ofType(id, 'ergonomics');
    if (a.status !== 'scheduled') throw new BadRequestException(`Assessment is ${a.status}`);
    const recs = body.recommendations.map((r) => r.trim()).filter(Boolean);
    const level = ergoRisk(body.score);
    if (level !== 'Low' && !recs.length)
      throw new BadRequestException(
        `A ${level} risk workstation needs at least one recommendation`,
      );
    a.score = body.score;
    a.riskLevel = level;
    a.completedDate = today();
    a.status = recs.length ? 'action-required' : 'completed';
    a.meta = {
      ...(a.meta ?? {}),
      assessedBy: actor(),
      recommendations: recs.map((text) => ({ text, done: false })),
    };
    return this.repo.save(a);
  }

  async completeRecommendation(id: string, index: number, note?: string): Promise<SafetyWellness> {
    const a = await this.ofType(id, 'ergonomics');
    if (a.status !== 'action-required')
      throw new BadRequestException('No recommendations are open');
    const recs = [...(a.meta?.recommendations ?? [])];
    if (!recs[index]) throw new NotFoundException('No such recommendation');
    if (recs[index].done) throw new BadRequestException('Already done');
    recs[index] = {
      ...recs[index],
      done: true,
      doneBy: actor(),
      doneAt: today(),
      note: note?.trim() || null,
    };
    a.meta = { ...(a.meta ?? {}), recommendations: recs };
    if (recs.every((r: any) => r.done)) a.status = 'completed';
    return this.repo.save(a);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    if (
      !['scheduled', 'cancelled'].includes(entity.status) &&
      !(entity.recordType === 'program' && !entity.participants)
    ) {
      throw new BadRequestException('This record is kept for the occupational health file');
    }
    await this.repo.remove(entity);
  }
}
