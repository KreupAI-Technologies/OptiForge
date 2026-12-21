import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { SafetyTraining } from '../entities/safety-training.entity';
import { nextDocumentNumber } from '../../../common/numbering';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';

const actor = () => TenantContext.current()?.username ?? 'system';
const today = () => new Date().toISOString().slice(0, 10);
const addMonths = (date: string, months: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
};
const bumpMajor = (v?: string | null) => `${Math.floor(Number(v) || 1) + 1}.0`;
const noSelf = () => process.env.ALLOW_SELF_APPROVAL !== 'true';

/**
 * Safety management over one table (recordType):
 * - policy: draft -> active (published by someone other than its author,
 *   review date set) -> a new version goes back to draft; staff acknowledge
 *   the active version; retired.
 * - training: a safety training for an employee, scheduled -> completed
 *   (certificate valid for N months) or failed; cancelled.
 * - committee (members): active -> ended at end of term.
 * - committee-meeting: scheduled -> completed with minutes, attendees and
 *   action items (committee-action rows: open -> done).
 * - procedure: kept on the generic create / update used by the procedures page.
 */
@Injectable()
export class SafetyTrainingService {
  constructor(
    @InjectRepository(SafetyTraining)
    private readonly repo: Repository<SafetyTraining>,
  ) {}

  async findAll(
    companyId: string,
    recordType?: string,
    status?: string,
  ): Promise<SafetyTraining[]> {
    const where: Record<string, any> = { companyId };
    if (recordType) where.recordType = In(recordType.split(','));
    if (status) where.status = In(status.split(','));
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<SafetyTraining> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Safety record ${id} not found`);
    return entity;
  }

  private async ofType(id: string, recordType: string): Promise<SafetyTraining> {
    const row = await this.findOne(id);
    if (row.recordType !== recordType) throw new BadRequestException(`Not a ${recordType}`);
    return row;
  }

  private company() {
    return companyOr(undefined, 'company-1');
  }

  // --- Policies ---------------------------------------------------------------

  async createPolicy(body: {
    title: string;
    category: string;
    owner: string;
    description?: string;
    reviewEveryMonths?: number;
  }): Promise<SafetyTraining> {
    const code = await nextDocumentNumber(this.repo, 'code', {
      format: (n) => `SP-${String(n).padStart(3, '0')}`,
    });
    return this.repo.save(
      this.repo.create({
        companyId: this.company(),
        recordType: 'policy',
        code,
        title: body.title.trim(),
        category: body.category,
        owner: body.owner.trim(),
        description: body.description?.trim() || null,
        version: '1.0',
        status: 'draft',
        meta: {
          reviewEveryMonths: body.reviewEveryMonths ?? 12,
          createdBy: actor(),
          acknowledgements: [],
          history: [],
        },
      } as Partial<SafetyTraining>),
    );
  }

  async updatePolicy(
    id: string,
    body: {
      title: string;
      category: string;
      owner: string;
      description?: string;
      reviewEveryMonths?: number;
    },
  ): Promise<SafetyTraining> {
    const p = await this.ofType(id, 'policy');
    if (p.status !== 'draft')
      throw new BadRequestException('Only a draft policy is edited; start a new version first');
    p.title = body.title.trim();
    p.category = body.category;
    p.owner = body.owner.trim();
    p.description = (body.description?.trim() || null) as string;
    const editors: string[] = p.meta?.editors ?? [];
    p.meta = {
      ...(p.meta ?? {}),
      reviewEveryMonths: body.reviewEveryMonths ?? p.meta?.reviewEveryMonths ?? 12,
      // Everyone who wrote this draft is barred from publishing it.
      editors: editors.includes(actor()) ? editors : [...editors, actor()],
    };
    return this.repo.save(p);
  }

  async publishPolicy(id: string): Promise<SafetyTraining> {
    const p = await this.ofType(id, 'policy');
    if (p.status !== 'draft') throw new BadRequestException(`Policy is ${p.status}`);
    const authors = [p.meta?.revisedBy ?? p.meta?.createdBy, ...(p.meta?.editors ?? [])].filter(
      Boolean,
    );
    if (authors.includes(actor()) && noSelf())
      throw new BadRequestException('Whoever wrote or edited this version cannot publish it');
    const on = today();
    p.status = 'active';
    p.effectiveDate = on;
    p.reviewDate = addMonths(on, Number(p.meta?.reviewEveryMonths) || 12);
    p.meta = {
      ...(p.meta ?? {}),
      publishedBy: actor(),
      publishedAt: new Date().toISOString(),
      acknowledgements: [],
    };
    return this.repo.save(p);
  }

  /** Start the next version of an active policy; acknowledgements restart when it is published. */
  async revisePolicy(id: string, changeNote: string): Promise<SafetyTraining> {
    const p = await this.ofType(id, 'policy');
    if (p.status !== 'active')
      throw new BadRequestException('Only an active policy gets a new version');
    if (!changeNote?.trim()) throw new BadRequestException('Say what changes');
    const history = [
      ...(p.meta?.history ?? []),
      {
        version: p.version,
        effectiveDate: p.effectiveDate,
        publishedBy: p.meta?.publishedBy,
        acknowledged: (p.meta?.acknowledgements ?? []).length,
      },
    ];
    p.version = bumpMajor(p.version);
    p.status = 'draft';
    p.meta = {
      ...(p.meta ?? {}),
      history,
      revisedBy: actor(),
      editors: [],
      changeNote: changeNote.trim(),
    };
    return this.repo.save(p);
  }

  async acknowledgePolicy(id: string): Promise<SafetyTraining> {
    // Row lock: concurrent acknowledgements must not overwrite each other's entry.
    return this.repo.manager.transaction(async (m) => {
      const repo = m.getRepository(SafetyTraining);
      const p = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!p) throw new NotFoundException(`Safety record ${id} not found`);
      if (p.recordType !== 'policy') throw new BadRequestException('Not a policy');
      if (p.status !== 'active')
        throw new BadRequestException('Only an active policy can be acknowledged');
      const who = actor();
      const acks: Array<{ by: string; at: string }> = p.meta?.acknowledgements ?? [];
      if (acks.some((a) => a.by === who))
        throw new BadRequestException(`You have already acknowledged v${p.version}`);
      p.meta = {
        ...(p.meta ?? {}),
        acknowledgements: [...acks, { by: who, at: new Date().toISOString() }],
      };
      return repo.save(p);
    });
  }

  async retire(id: string, reason: string): Promise<SafetyTraining> {
    const p = await this.findOne(id);
    if (!['policy', 'procedure'].includes(p.recordType))
      throw new BadRequestException('Only policies and procedures are retired');
    if (p.status === 'retired') throw new BadRequestException('Already retired');
    if (!reason?.trim()) throw new BadRequestException('Give a reason');
    p.status = 'retired';
    p.remarks = `Retired by ${actor()}: ${reason.trim()}`;
    return this.repo.save(p);
  }

  // --- Training records -------------------------------------------------------

  async scheduleTraining(body: {
    title: string;
    category: string;
    memberName: string;
    department?: string;
    trainer: string;
    scheduledDate: string;
    validityMonths?: number;
    duration?: string;
  }): Promise<SafetyTraining> {
    if (body.scheduledDate < today())
      throw new BadRequestException('Schedule the training for today or later');
    const year = new Date().getFullYear();
    const code = await nextDocumentNumber(this.repo, 'code', {
      format: (n) => `STR-${year}-${String(n).padStart(4, '0')}`,
    });
    return this.repo.save(
      this.repo.create({
        companyId: this.company(),
        recordType: 'training',
        code,
        title: body.title.trim(),
        category: body.category,
        memberName: body.memberName.trim(),
        department: body.department?.trim() || null,
        trainer: body.trainer.trim(),
        scheduledDate: body.scheduledDate,
        duration: body.duration?.trim() || null,
        participants: 1,
        status: 'scheduled',
        meta: { validityMonths: body.validityMonths ?? 12, scheduledBy: actor() },
      } as Partial<SafetyTraining>),
    );
  }

  async completeTraining(
    id: string,
    body: { completedDate?: string; passed: boolean; score?: number; certificateNo?: string },
  ): Promise<SafetyTraining> {
    const t = await this.ofType(id, 'training');
    if (t.status !== 'scheduled') throw new BadRequestException(`Training is ${t.status}`);
    const done = body.completedDate ?? today();
    if (done > today())
      throw new BadRequestException('The completion date cannot be in the future');
    t.completedDate = done;
    t.status = body.passed ? 'completed' : 'failed';
    t.compliancePercent = body.score ?? (null as unknown as number);
    t.reviewDate = body.passed
      ? addMonths(done, Number(t.meta?.validityMonths) || 12)
      : (null as unknown as string);
    t.meta = {
      ...(t.meta ?? {}),
      recordedBy: actor(),
      certificateNo: body.certificateNo?.trim() || null,
    };
    return this.repo.save(t);
  }

  async cancelTraining(id: string, reason: string): Promise<SafetyTraining> {
    const t = await this.ofType(id, 'training');
    if (t.status !== 'scheduled')
      throw new BadRequestException('Only a scheduled training can be cancelled');
    if (!reason?.trim()) throw new BadRequestException('Give a reason');
    t.status = 'cancelled';
    t.remarks = `Cancelled by ${actor()}: ${reason.trim()}`;
    return this.repo.save(t);
  }

  // --- Committee ----------------------------------------------------------------

  async addMember(body: {
    memberName: string;
    role: string;
    department?: string;
    termEnds: string;
  }): Promise<SafetyTraining> {
    if (body.termEnds < today()) throw new BadRequestException('The term must end in the future');
    const companyId = this.company();
    const active = await this.repo.find({
      where: { companyId, recordType: 'committee', status: 'active' },
    });
    if (
      active.some(
        (m) => (m.memberName ?? '').toLowerCase() === body.memberName.trim().toLowerCase(),
      )
    ) {
      throw new BadRequestException(`${body.memberName} is already on the committee`);
    }
    if (
      ['Chairperson', 'Secretary'].includes(body.role) &&
      active.some((m) => m.role === body.role)
    ) {
      throw new BadRequestException(
        `The committee already has a ${body.role}; end their term first`,
      );
    }
    const code = await nextDocumentNumber(this.repo, 'code', {
      format: (n) => `SCM-${String(n).padStart(3, '0')}`,
    });
    return this.repo.save(
      this.repo.create({
        companyId,
        recordType: 'committee',
        code,
        memberName: body.memberName.trim(),
        role: body.role,
        department: body.department?.trim() || null,
        effectiveDate: today(),
        reviewDate: body.termEnds,
        status: 'active',
        meta: { termEnds: body.termEnds, addedBy: actor() },
      } as Partial<SafetyTraining>),
    );
  }

  async endTerm(id: string, reason: string): Promise<SafetyTraining> {
    const m = await this.ofType(id, 'committee');
    if (m.status !== 'active') throw new BadRequestException('This member is not active');
    if (!reason?.trim()) throw new BadRequestException('Give a reason');
    m.status = 'ended';
    m.reviewDate = today();
    m.remarks = `Term ended by ${actor()}: ${reason.trim()}`;
    return this.repo.save(m);
  }

  async scheduleMeeting(body: {
    title: string;
    scheduledDate: string;
    time?: string;
    room?: string;
    agenda?: string;
  }): Promise<SafetyTraining> {
    if (body.scheduledDate < today())
      throw new BadRequestException('Schedule the meeting for today or later');
    const code = await nextDocumentNumber(this.repo, 'code', {
      format: (n) => `SCMT-${String(n).padStart(4, '0')}`,
    });
    return this.repo.save(
      this.repo.create({
        companyId: this.company(),
        recordType: 'committee-meeting',
        code,
        title: body.title.trim(),
        scheduledDate: body.scheduledDate,
        description: body.agenda?.trim() || null,
        status: 'scheduled',
        meta: { time: body.time ?? null, room: body.room?.trim() || null, scheduledBy: actor() },
      } as Partial<SafetyTraining>),
    );
  }

  /** Minutes close the meeting; each agreed action becomes an open action item. */
  async recordMinutes(
    id: string,
    body: {
      minutes: string;
      attendees: string[];
      actions?: Array<{ title: string; owner: string; due: string; priority: string }>;
    },
  ): Promise<{ meeting: SafetyTraining; actions: SafetyTraining[] }> {
    const mt = await this.ofType(id, 'committee-meeting');
    if (mt.status !== 'scheduled') throw new BadRequestException(`Meeting is ${mt.status}`);
    if ((mt.scheduledDate ?? '') > today())
      throw new BadRequestException('Minutes are recorded once the meeting has happened');
    const attendees = body.attendees.map((a) => a.trim()).filter(Boolean);
    if (attendees.length < 2)
      throw new BadRequestException('A meeting needs at least two attendees');
    return this.repo.manager.transaction(async (m) => {
      const repo = m.getRepository(SafetyTraining);
      const actions: SafetyTraining[] = [];
      for (const a of (body.actions ?? []).filter((x) => x.title?.trim())) {
        actions.push(
          await repo.save(
            repo.create({
              companyId: mt.companyId,
              recordType: 'committee-action',
              code: `${mt.code}-A${actions.length + 1}`,
              title: a.title.trim(),
              owner: a.owner.trim(),
              reviewDate: a.due,
              status: 'open',
              meta: { priority: a.priority, meetingId: mt.id, meetingCode: mt.code },
            } as Partial<SafetyTraining>),
          ),
        );
      }
      mt.status = 'completed';
      mt.completedDate = mt.scheduledDate;
      mt.participants = attendees.length;
      mt.meta = {
        ...(mt.meta ?? {}),
        minutes: body.minutes.trim(),
        attendees,
        minutedBy: actor(),
        actionCount: actions.length,
      };
      return { meeting: await repo.save(mt), actions };
    });
  }

  async completeAction(id: string, note?: string): Promise<SafetyTraining> {
    const a = await this.ofType(id, 'committee-action');
    if (a.status !== 'open') throw new BadRequestException('That action is already done');
    a.status = 'done';
    a.completedDate = today();
    a.meta = { ...(a.meta ?? {}), doneBy: actor(), note: note?.trim() || null };
    return this.repo.save(a);
  }

  // --- Procedures (generic) -------------------------------------------------------

  async create(data: Partial<SafetyTraining> & { companyId: string }): Promise<SafetyTraining> {
    if ((data.recordType ?? 'procedure') !== 'procedure') {
      throw new BadRequestException(
        'Use the policy, training or committee actions for this record',
      );
    }
    return this.repo.save(this.repo.create({ ...data, recordType: 'procedure' }));
  }

  async update(id: string, data: Partial<SafetyTraining>): Promise<SafetyTraining> {
    const entity = await this.findOne(id);
    if (entity.recordType !== 'procedure')
      throw new BadRequestException('Use the workflow actions for this record');
    const { recordType, companyId, code, ...rest } = data as any;
    Object.assign(entity, rest);
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    const locked =
      (entity.recordType === 'policy' && entity.status !== 'draft') ||
      (entity.recordType === 'training' && ['completed', 'failed'].includes(entity.status)) ||
      (entity.recordType === 'committee-meeting' && entity.status === 'completed') ||
      entity.recordType === 'committee-action' ||
      (entity.recordType === 'committee' && entity.status === 'ended');
    if (locked) throw new BadRequestException('This record is kept for the safety file');
    if (entity.recordType === 'policy' && (entity.meta?.history ?? []).length) {
      throw new BadRequestException(
        'Earlier versions of this policy were published; retire it instead',
      );
    }
    await this.repo.remove(entity);
  }
}
