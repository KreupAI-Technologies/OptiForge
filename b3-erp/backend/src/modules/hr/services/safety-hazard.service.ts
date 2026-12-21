import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { SafetyHazard } from '../entities/safety-hazard.entity';
import { nextDocumentNumber } from '../../../common/numbering';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';

const actor = () => TenantContext.current()?.username ?? 'system';
const today = () => new Date().toISOString().slice(0, 10);

/** 5x5 matrix: score = severity x likelihood. */
export function riskLevel(score: number): 'Low' | 'Medium' | 'High' | 'Critical' {
  if (score >= 17) return 'Critical';
  if (score >= 10) return 'High';
  if (score >= 5) return 'Medium';
  return 'Low';
}

export interface RiskControl {
  control: string;
  hierarchy: string;
  owner: string;
  dueDate: string;
  implemented: boolean;
  implementedAt?: string | null;
  implementedBy?: string | null;
  note?: string | null;
}

/**
 * Hazard identification and risk assessment (HIRA). A hazard is identified,
 * then assessed on the 5x5 matrix (initial risk), controls are planned along
 * the hierarchy of controls and implemented by their owners, and once every
 * control is in place the residual risk is assessed. A hazard whose residual
 * risk is still High or Critical cannot be closed; Low / Medium can be closed
 * by someone other than the assessor with a note.
 * Status: identified -> assessed -> controlled -> closed.
 */
@Injectable()
export class SafetyHazardService {
  constructor(
    @InjectRepository(SafetyHazard)
    private readonly repo: Repository<SafetyHazard>,
  ) {}

  async findAll(companyId: string, recordType?: string, status?: string): Promise<SafetyHazard[]> {
    const where: Record<string, any> = { companyId };
    if (recordType) where.recordType = In(recordType.split(','));
    if (status) where.status = In(status.split(','));
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<SafetyHazard> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Hazard ${id} not found`);
    return entity;
  }

  async identify(body: {
    title: string;
    category: string;
    location: string;
    department?: string;
    description?: string;
    activity?: string;
  }): Promise<SafetyHazard> {
    const year = new Date().getFullYear();
    const code = await nextDocumentNumber(this.repo, 'code', {
      format: (n) => `HAZ-${year}-${String(n).padStart(4, '0')}`,
    });
    return this.repo.save(
      this.repo.create({
        companyId: companyOr(undefined, 'company-1'),
        recordType: 'hazard',
        code,
        title: body.title.trim(),
        category: body.category,
        location: body.location.trim(),
        department: body.department?.trim() || null,
        identifiedBy: actor(),
        date: today(),
        status: 'identified',
        remarks: body.description?.trim() || null,
        meta: { activity: body.activity?.trim() || null, controls: [] },
      } as Partial<SafetyHazard>),
    );
  }

  /** Initial risk on the 5x5 matrix. Re-assessing is allowed until controls are in place. */
  async assess(
    id: string,
    body: { severity: number; likelihood: number; owner: string; existingControls?: string },
  ): Promise<SafetyHazard> {
    const h = await this.findOne(id);
    if (!['identified', 'assessed'].includes(h.status)) {
      throw new BadRequestException(
        `A ${h.status} hazard is not re-assessed; record the residual risk instead`,
      );
    }
    const score = body.severity * body.likelihood;
    h.severity = String(body.severity);
    h.likelihood = String(body.likelihood);
    h.riskScore = score;
    h.riskLevel = riskLevel(score);
    h.owner = body.owner.trim();
    if (body.existingControls !== undefined)
      h.controlMeasures = body.existingControls.trim() || (null as unknown as string);
    h.status = 'assessed';
    h.meta = { ...(h.meta ?? {}), assessedBy: actor(), assessedAt: today() };
    return this.repo.save(h);
  }

  async addControl(
    id: string,
    body: { control: string; hierarchy: string; owner: string; dueDate: string },
  ): Promise<SafetyHazard> {
    const h = await this.findOne(id);
    if (h.status !== 'assessed')
      throw new BadRequestException(
        'Controls are planned after the risk is assessed and before it is closed',
      );
    if (body.dueDate < today()) throw new BadRequestException('The due date cannot be in the past');
    const controls: RiskControl[] = [...(h.meta?.controls ?? [])];
    controls.push({
      control: body.control.trim(),
      hierarchy: body.hierarchy,
      owner: body.owner.trim(),
      dueDate: body.dueDate,
      implemented: false,
    });
    h.meta = { ...(h.meta ?? {}), controls };
    return this.repo.save(h);
  }

  async implementControl(id: string, index: number, note?: string): Promise<SafetyHazard> {
    const h = await this.findOne(id);
    if (h.status !== 'assessed') throw new BadRequestException(`Hazard is ${h.status}`);
    const controls: RiskControl[] = [...(h.meta?.controls ?? [])];
    const c = controls[index];
    if (!c) throw new NotFoundException('No such control');
    if (c.implemented) throw new BadRequestException('That control is already in place');
    controls[index] = {
      ...c,
      implemented: true,
      implementedAt: new Date().toISOString(),
      implementedBy: actor(),
      note: note?.trim() || null,
    };
    h.meta = { ...(h.meta ?? {}), controls };
    return this.repo.save(h);
  }

  /** Residual risk once every planned control is in place; it cannot exceed the initial risk. */
  async residual(
    id: string,
    body: { severity: number; likelihood: number; note?: string },
  ): Promise<SafetyHazard> {
    const h = await this.findOne(id);
    if (h.status !== 'assessed')
      throw new BadRequestException('Assess the hazard and put its controls in place first');
    const controls: RiskControl[] = h.meta?.controls ?? [];
    if (!controls.length) throw new BadRequestException('Plan at least one control');
    const open = controls.filter((c) => !c.implemented).length;
    if (open) throw new BadRequestException(`${open} control(s) are not in place yet`);
    const score = body.severity * body.likelihood;
    if (score > (h.riskScore ?? 25))
      throw new BadRequestException('Residual risk cannot be higher than the initial risk');
    h.status = 'controlled';
    h.controlMeasures = controls.map((c) => `${c.hierarchy}: ${c.control}`).join('; ');
    h.meta = {
      ...(h.meta ?? {}),
      residual: {
        severity: body.severity,
        likelihood: body.likelihood,
        score,
        level: riskLevel(score),
        by: actor(),
        at: today(),
        note: body.note?.trim() || null,
      },
    };
    return this.repo.save(h);
  }

  async close(id: string, note: string): Promise<SafetyHazard> {
    const h = await this.findOne(id);
    if (h.status !== 'controlled')
      throw new BadRequestException('Only a controlled hazard can be closed');
    const res = h.meta?.residual;
    if (res && ['High', 'Critical'].includes(res.level)) {
      throw new BadRequestException(
        `Residual risk is still ${res.level}; add further controls before closing`,
      );
    }
    if (res?.by && res.by === actor() && process.env.ALLOW_SELF_APPROVAL !== 'true') {
      throw new BadRequestException('Whoever assessed the residual risk cannot close the hazard');
    }
    if (!note?.trim()) throw new BadRequestException('Record the closing note');
    h.status = 'closed';
    h.meta = { ...(h.meta ?? {}), closedBy: actor(), closedAt: today(), closeNote: note.trim() };
    return this.repo.save(h);
  }

  /** Re-open a controlled hazard for more controls (e.g. residual still too high). */
  async reopen(id: string, note: string): Promise<SafetyHazard> {
    const h = await this.findOne(id);
    if (h.status !== 'controlled')
      throw new BadRequestException('Only a controlled hazard can be re-opened');
    if (!note?.trim()) throw new BadRequestException('Say why');
    h.status = 'assessed';
    h.meta = {
      ...(h.meta ?? {}),
      residual: null,
      reopened: [...(h.meta?.reopened ?? []), { by: actor(), at: today(), note: note.trim() }],
    };
    return this.repo.save(h);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    if (entity.status !== 'identified')
      throw new BadRequestException('An assessed hazard is kept on the risk register');
    await this.repo.remove(entity);
  }
}
