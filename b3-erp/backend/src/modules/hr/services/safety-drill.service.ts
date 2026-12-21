import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { SafetyDrill } from '../entities/safety-drill.entity';
import { nextDocumentNumber } from '../../../common/numbering';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';

const actor = () => TenantContext.current()?.username ?? 'system';
const today = () => new Date().toISOString().slice(0, 10);
const addMonths = (date: string, months: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
};
const selfApprovalAllowed = () => process.env.ALLOW_SELF_APPROVAL === 'true';

export interface DrillObservation {
  text: string;
  priority: string;
  owner?: string | null;
  done: boolean;
  doneAt?: string | null;
  doneBy?: string | null;
  note?: string | null;
}

/**
 * Emergency preparedness over one table (recordType):
 * - drill: scheduled -> completed (participants, evacuation time, rating and
 *   observations, each closed off by its owner) or cancelled with a reason.
 * - plan: draft -> active once approved by someone other than its author;
 *   reviewed on a cycle (next review date), acknowledged by staff, retired.
 * - contact: the emergency contact registry (internal responders and
 *   external services).
 */
@Injectable()
export class SafetyDrillService {
  constructor(
    @InjectRepository(SafetyDrill)
    private readonly repo: Repository<SafetyDrill>,
  ) {}

  async findAll(companyId: string, recordType?: string, status?: string): Promise<SafetyDrill[]> {
    const where: Record<string, any> = { companyId };
    if (recordType) where.recordType = In(recordType.split(','));
    if (status) where.status = In(status.split(','));
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<SafetyDrill> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Emergency record ${id} not found`);
    return entity;
  }

  private async ofType(id: string, recordType: string): Promise<SafetyDrill> {
    const row = await this.findOne(id);
    if (row.recordType !== recordType) throw new BadRequestException(`Not a ${recordType}`);
    return row;
  }

  // --- Drills ---------------------------------------------------------------

  async scheduleDrill(body: {
    drillType: string;
    location: string;
    department?: string;
    scheduledDate: string;
    startTime?: string;
    coordinator: string;
    expectedParticipants?: number;
    planId?: string;
    description?: string;
  }): Promise<SafetyDrill> {
    if (body.scheduledDate < today())
      throw new BadRequestException('Schedule the drill for today or later');
    let plan: SafetyDrill | null = null;
    if (body.planId) {
      plan = await this.ofType(body.planId, 'plan');
      if (plan.status === 'retired')
        throw new BadRequestException('That emergency plan is retired');
    }
    const year = new Date().getFullYear();
    const code = await nextDocumentNumber(this.repo, 'code', {
      format: (n) => `DRL-${year}-${String(n).padStart(4, '0')}`,
    });
    return this.repo.save(
      this.repo.create({
        companyId: companyOr(undefined, 'company-1'),
        recordType: 'drill',
        code,
        name: body.drillType,
        drillType: body.drillType,
        location: body.location.trim(),
        department: body.department?.trim() || null,
        scheduledDate: body.scheduledDate,
        coordinator: body.coordinator.trim(),
        description: body.description?.trim() || null,
        status: 'scheduled',
        meta: {
          startTime: body.startTime ?? null,
          expectedParticipants: body.expectedParticipants ?? null,
          planId: plan?.id ?? null,
          planCode: plan?.code ?? null,
          scheduledBy: actor(),
          observations: [],
        },
      } as Partial<SafetyDrill>),
    );
  }

  async completeDrill(
    id: string,
    body: {
      conductedDate?: string;
      participants: number;
      evacuationMinutes: number;
      rating: string;
      remarks?: string;
      observations?: Array<{ text: string; priority: string; owner?: string }>;
    },
  ): Promise<SafetyDrill> {
    const d = await this.ofType(id, 'drill');
    if (d.status !== 'scheduled') throw new BadRequestException(`Drill is ${d.status}`);
    const conducted = body.conductedDate ?? today();
    if (conducted > today())
      throw new BadRequestException('A drill cannot be recorded before it happens');
    if (d.scheduledDate && conducted < d.scheduledDate) {
      throw new BadRequestException('The conducted date is before the scheduled date');
    }
    const observations: DrillObservation[] = (body.observations ?? [])
      .filter((o) => o.text?.trim())
      .map((o) => ({
        text: o.text.trim(),
        priority: o.priority,
        owner: o.owner?.trim() || d.coordinator,
        done: false,
      }));
    d.status = 'completed';
    d.conductedDate = conducted;
    d.participants = body.participants;
    d.duration = `${body.evacuationMinutes} min`;
    d.effectiveness = body.rating;
    if (body.remarks?.trim()) d.remarks = body.remarks.trim();
    d.meta = {
      ...(d.meta ?? {}),
      evacuationMinutes: body.evacuationMinutes,
      observations,
      completedBy: actor(),
    };
    return this.repo.save(d);
  }

  async cancelDrill(id: string, reason: string): Promise<SafetyDrill> {
    const d = await this.ofType(id, 'drill');
    if (d.status !== 'scheduled')
      throw new BadRequestException('Only a scheduled drill can be cancelled');
    if (!reason?.trim()) throw new BadRequestException('Give a reason');
    d.status = 'cancelled';
    d.remarks = `Cancelled by ${actor()}: ${reason.trim()}`;
    return this.repo.save(d);
  }

  async closeObservation(id: string, index: number, note?: string): Promise<SafetyDrill> {
    const d = await this.ofType(id, 'drill');
    const obs: DrillObservation[] = [...((d.meta ?? {}).observations ?? [])];
    const o = obs[index];
    if (!o) throw new NotFoundException('No such observation');
    if (o.done) throw new BadRequestException('That observation is already closed');
    obs[index] = {
      ...o,
      done: true,
      doneAt: new Date().toISOString(),
      doneBy: actor(),
      note: note?.trim() || null,
    };
    d.meta = { ...(d.meta ?? {}), observations: obs };
    return this.repo.save(d);
  }

  // --- Emergency plans ------------------------------------------------------

  async createPlan(body: {
    name: string;
    scenario: string;
    priority: string;
    coordinators: string[];
    steps: string[];
    reviewEveryMonths?: number;
    assemblyPoint?: string;
  }): Promise<SafetyDrill> {
    const coordinators = body.coordinators.map((c) => c.trim()).filter(Boolean);
    const steps = body.steps.map((s) => s.trim()).filter(Boolean);
    if (!coordinators.length) throw new BadRequestException('Name at least one coordinator');
    if (!steps.length) throw new BadRequestException('Add the response steps');
    const code = await nextDocumentNumber(this.repo, 'code', {
      format: (n) => `EP-${String(n).padStart(3, '0')}`,
    });
    return this.repo.save(
      this.repo.create({
        companyId: companyOr(undefined, 'company-1'),
        recordType: 'plan',
        code,
        name: body.name.trim(),
        drillType: body.scenario,
        coordinator: coordinators[0],
        location: body.assemblyPoint?.trim() || null,
        status: 'draft',
        meta: {
          priority: body.priority,
          coordinators,
          steps,
          reviewEveryMonths: body.reviewEveryMonths ?? 12,
          createdBy: actor(),
          reviews: [],
          acknowledgements: [],
        },
      } as Partial<SafetyDrill>),
    );
  }

  async updatePlan(
    id: string,
    body: {
      name: string;
      scenario: string;
      priority: string;
      coordinators: string[];
      steps: string[];
      reviewEveryMonths?: number;
      assemblyPoint?: string;
    },
  ): Promise<SafetyDrill> {
    const p = await this.ofType(id, 'plan');
    if (p.status !== 'draft')
      throw new BadRequestException('An approved plan changes through a review');
    const coordinators = body.coordinators.map((c) => c.trim()).filter(Boolean);
    const steps = body.steps.map((s) => s.trim()).filter(Boolean);
    if (!coordinators.length || !steps.length)
      throw new BadRequestException('A plan needs coordinators and steps');
    p.name = body.name.trim();
    p.drillType = body.scenario;
    p.coordinator = coordinators[0];
    p.location = body.assemblyPoint?.trim() || (null as unknown as string);
    p.meta = {
      ...(p.meta ?? {}),
      priority: body.priority,
      coordinators,
      steps,
      reviewEveryMonths: body.reviewEveryMonths ?? p.meta?.reviewEveryMonths ?? 12,
    };
    return this.repo.save(p);
  }

  /** Approve a draft plan: it becomes active and its review clock starts. */
  async approvePlan(id: string): Promise<SafetyDrill> {
    const p = await this.ofType(id, 'plan');
    if (p.status !== 'draft') throw new BadRequestException(`Plan is ${p.status}`);
    if (p.meta?.createdBy && p.meta.createdBy === actor() && !selfApprovalAllowed()) {
      throw new BadRequestException('The author of a plan cannot approve it');
    }
    const on = today();
    p.status = 'active';
    p.conductedDate = on;
    p.scheduledDate = addMonths(on, Number(p.meta?.reviewEveryMonths) || 12);
    p.meta = { ...(p.meta ?? {}), approvedBy: actor(), approvedAt: new Date().toISOString() };
    return this.repo.save(p);
  }

  /** Periodic review of an active plan: records the note and resets the clock. */
  async reviewPlan(id: string, note: string): Promise<SafetyDrill> {
    const p = await this.ofType(id, 'plan');
    if (p.status !== 'active') throw new BadRequestException('Only an active plan is reviewed');
    if (!note?.trim()) throw new BadRequestException('Record what the review found');
    const on = today();
    p.conductedDate = on;
    p.scheduledDate = addMonths(on, Number(p.meta?.reviewEveryMonths) || 12);
    p.meta = {
      ...(p.meta ?? {}),
      reviews: [
        ...(p.meta?.reviews ?? []),
        { at: new Date().toISOString(), by: actor(), note: note.trim() },
      ],
    };
    return this.repo.save(p);
  }

  /** The signed-in employee confirms they have read and been trained on the plan. */
  async acknowledgePlan(id: string): Promise<SafetyDrill> {
    const p = await this.ofType(id, 'plan');
    if (p.status !== 'active')
      throw new BadRequestException('Only an active plan can be acknowledged');
    const who = actor();
    const acks: Array<{ by: string; at: string }> = p.meta?.acknowledgements ?? [];
    if (acks.some((a) => a.by === who))
      throw new BadRequestException('You have already acknowledged this plan');
    p.meta = {
      ...(p.meta ?? {}),
      acknowledgements: [...acks, { by: who, at: new Date().toISOString() }],
    };
    return this.repo.save(p);
  }

  async retirePlan(id: string, reason: string): Promise<SafetyDrill> {
    const p = await this.ofType(id, 'plan');
    if (p.status === 'retired') throw new BadRequestException('Plan is already retired');
    if (!reason?.trim()) throw new BadRequestException('Give a reason');
    p.status = 'retired';
    p.remarks = `Retired by ${actor()}: ${reason.trim()}`;
    return this.repo.save(p);
  }

  // --- Contacts -------------------------------------------------------------

  private contactFields(body: {
    kind: string;
    contactName: string;
    role: string;
    department?: string;
    phone: string;
    altPhone?: string;
    ext?: string;
    available24x7?: boolean;
    availability?: string;
  }): Partial<SafetyDrill> {
    return {
      contactName: body.contactName.trim(),
      name: body.contactName.trim(),
      role: body.role.trim(),
      department: body.department?.trim() || null,
      phone: body.phone.trim(),
      serviceType: body.kind === 'external' ? body.role.trim() : null,
      status: body.availability ?? 'On duty',
    } as Partial<SafetyDrill>;
  }

  async addContact(body: Parameters<SafetyDrillService['contactFields']>[0]): Promise<SafetyDrill> {
    const code = await nextDocumentNumber(this.repo, 'code', {
      format: (n) => `EC-${String(n).padStart(4, '0')}`,
    });
    return this.repo.save(
      this.repo.create({
        companyId: companyOr(undefined, 'company-1'),
        recordType: 'contact',
        code,
        ...this.contactFields(body),
        meta: {
          kind: body.kind,
          ext: body.ext?.trim() || null,
          altPhone: body.altPhone?.trim() || null,
          available24x7: !!body.available24x7,
          updatedBy: actor(),
        },
      }),
    );
  }

  async updateContact(
    id: string,
    body: Parameters<SafetyDrillService['contactFields']>[0],
  ): Promise<SafetyDrill> {
    const c = await this.ofType(id, 'contact');
    Object.assign(c, this.contactFields(body));
    c.meta = {
      ...(c.meta ?? {}),
      kind: body.kind,
      ext: body.ext?.trim() || null,
      altPhone: body.altPhone?.trim() || null,
      available24x7: !!body.available24x7,
      updatedBy: actor(),
    };
    return this.repo.save(c);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    if (entity.recordType === 'drill' && entity.status === 'completed') {
      throw new BadRequestException('A completed drill is kept for the record');
    }
    if (entity.recordType === 'plan' && entity.status !== 'draft') {
      throw new BadRequestException('Retire an approved plan instead of deleting it');
    }
    await this.repo.remove(entity);
  }
}
