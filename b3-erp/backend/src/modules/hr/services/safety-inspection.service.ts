import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { SafetyInspection } from '../entities/safety-inspection.entity';
import { nextDocumentNumber } from '../../../common/numbering';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';

const actor = () => TenantContext.current()?.username ?? 'system';
const today = () => new Date().toISOString().slice(0, 10);

/** Meta keys written only by the workflow methods (who scheduled, resolved, verified...). */
export const WORKFLOW_META_KEYS = [
  'scheduledBy',
  'completedBy',
  'inspectionId',
  'inspectionCode',
  'raisedBy',
  'correction',
  'resolvedBy',
  'resolvedAt',
  'verifiedBy',
  'verifiedAt',
  'verificationNote',
  'reopenedBy',
] as const;

export function stripWorkflowMeta(meta: unknown): Record<string, any> {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return {};
  const out: Record<string, any> = { ...(meta as Record<string, any>) };
  for (const k of WORKFLOW_META_KEYS) delete out[k];
  return out;
}

function pickWorkflowMeta(meta: Record<string, any> | null | undefined): Record<string, any> {
  const out: Record<string, any> = {};
  for (const k of WORKFLOW_META_KEYS) if (meta && k in meta) out[k] = meta[k];
  return out;
}

export interface InspectionFindingInput {
  title: string;
  severity: string;
  assignedTo: string;
  dueDate: string;
  description?: string;
}

/**
 * Safety inspections and audits. An inspection (recordType 'inspection';
 * older rows may say 'schedule') is scheduled, then completed with a score
 * and its findings, or cancelled. Each finding (recordType 'finding') is
 * open until the owner resolves it with the correction made, and closed only
 * when someone else verifies the correction.
 */
@Injectable()
export class SafetyInspectionService {
  constructor(
    @InjectRepository(SafetyInspection)
    private readonly repo: Repository<SafetyInspection>,
  ) {}

  async findAll(
    companyId: string,
    recordType?: string,
    status?: string,
  ): Promise<SafetyInspection[]> {
    const where: Record<string, any> = { companyId };
    if (recordType) where.recordType = In(recordType.split(','));
    if (status) where.status = In(status.split(','));
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<SafetyInspection> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`SafetyInspection ${id} not found`);
    return entity;
  }

  async schedule(body: {
    title: string;
    auditType: string;
    area: string;
    department?: string;
    auditor: string;
    scheduledDate: string;
    frequency?: string;
    priority?: string;
    description?: string;
  }): Promise<SafetyInspection> {
    if (body.scheduledDate < today())
      throw new BadRequestException('Schedule the inspection for today or later');
    const year = new Date().getFullYear();
    const code = await nextDocumentNumber(this.repo, 'code', {
      format: (n) => `INS-${year}-${String(n).padStart(4, '0')}`,
    });
    return this.repo.save(
      this.repo.create({
        ...body,
        companyId: companyOr(undefined, 'company-1'),
        recordType: 'inspection',
        code,
        status: 'scheduled',
        findingsCount: 0,
        meta: { scheduledBy: actor() },
      }),
    );
  }

  /** Record the result: score out of 100 and the findings raised. */
  async complete(
    id: string,
    body: {
      score: number;
      completedDate?: string;
      remarks?: string;
      findings?: InspectionFindingInput[];
    },
  ): Promise<{ inspection: SafetyInspection; findings: SafetyInspection[] }> {
    const ins = await this.findOne(id);
    if (!['inspection', 'schedule'].includes(ins.recordType))
      throw new BadRequestException('Not an inspection');
    if (ins.status !== 'scheduled') throw new BadRequestException(`Inspection is ${ins.status}`);
    if (!(body.score >= 0 && body.score <= 100))
      throw new BadRequestException('Score must be 0 to 100');
    const completedDate = body.completedDate ?? today();
    if (completedDate > today())
      throw new BadRequestException('The completion date cannot be in the future');
    return this.repo.manager.transaction(async (m) => {
      const repo = m.getRepository(SafetyInspection);
      const findings: SafetyInspection[] = [];
      for (const [i, f] of (body.findings ?? []).filter((x) => x.title?.trim()).entries()) {
        findings.push(
          await repo.save(
            repo.create({
              companyId: ins.companyId,
              recordType: 'finding',
              code: `${ins.code ?? 'INS'}-F${i + 1}`,
              title: f.title.trim(),
              description: f.description,
              severity: f.severity,
              area: ins.area,
              department: ins.department,
              auditor: ins.auditor,
              assignedTo: f.assignedTo,
              dueDate: f.dueDate,
              status: 'open',
              meta: { inspectionId: ins.id, inspectionCode: ins.code, raisedBy: actor() },
            }),
          ),
        );
      }
      ins.status = 'completed';
      ins.completedDate = completedDate;
      ins.score = body.score;
      ins.findingsCount = findings.length;
      if (body.remarks) ins.remarks = body.remarks;
      ins.meta = { ...(ins.meta ?? {}), completedBy: actor() };
      return { inspection: await repo.save(ins), findings };
    });
  }

  async cancel(id: string, reason: string): Promise<SafetyInspection> {
    const ins = await this.findOne(id);
    if (ins.status !== 'scheduled')
      throw new BadRequestException('Only a scheduled inspection can be cancelled');
    if (!reason?.trim()) throw new BadRequestException('Give a reason');
    ins.status = 'cancelled';
    ins.remarks = `Cancelled by ${actor()}: ${reason.trim()}`;
    return this.repo.save(ins);
  }

  /** The finding's owner records the correction made. */
  async resolveFinding(id: string, correction: string): Promise<SafetyInspection> {
    const f = await this.findOne(id);
    if (f.recordType !== 'finding') throw new BadRequestException('Not a finding');
    if (f.status !== 'open') throw new BadRequestException(`Finding is ${f.status}`);
    if (!correction?.trim()) throw new BadRequestException('Describe the correction made');
    f.status = 'resolved';
    f.meta = {
      ...(f.meta ?? {}),
      correction: correction.trim(),
      resolvedBy: actor(),
      resolvedAt: new Date().toISOString(),
    };
    return this.repo.save(f);
  }

  /** Someone other than the resolver checks the correction: close it or reopen it. */
  async verifyFinding(id: string, accepted: boolean, note?: string): Promise<SafetyInspection> {
    const f = await this.findOne(id);
    if (f.recordType !== 'finding') throw new BadRequestException('Not a finding');
    if (f.status !== 'resolved')
      throw new BadRequestException('Only a resolved finding can be verified');
    const resolver = (f.meta ?? {}).resolvedBy;
    if (resolver && resolver === actor() && process.env.ALLOW_SELF_APPROVAL !== 'true') {
      throw new BadRequestException('Whoever resolved a finding cannot verify it');
    }
    if (!accepted && !note?.trim())
      throw new BadRequestException('Say why the correction is not accepted');
    f.status = accepted ? 'closed' : 'open';
    f.meta = {
      ...(f.meta ?? {}),
      verifiedBy: accepted ? actor() : null,
      verifiedAt: accepted ? new Date().toISOString() : null,
      verificationNote: note?.trim() || null,
      ...(accepted ? {} : { reopenedBy: actor() }),
    };
    return this.repo.save(f);
  }

  async create(data: Partial<SafetyInspection> & { companyId: string }): Promise<SafetyInspection> {
    // Workflow state is server-owned: a generic create cannot seed a finding
    // as already resolved (by someone else) and skip the verification step.
    const meta = stripWorkflowMeta(data.meta);
    const status = data.recordType === 'finding' ? 'open' : data.status;
    return this.repo.save(this.repo.create({ ...data, status, meta }));
  }

  async update(id: string, data: Partial<SafetyInspection>): Promise<SafetyInspection> {
    const entity = await this.findOne(id);
    const {
      status,
      recordType,
      code,
      companyId,
      findingsCount,
      score,
      completedDate,
      meta,
      ...rest
    } = data as any;
    Object.assign(entity, rest);
    if (meta !== undefined) {
      // Editable meta keys may change; the workflow audit keys keep their stored values.
      entity.meta = { ...stripWorkflowMeta(meta), ...pickWorkflowMeta(entity.meta) };
    }
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    if (['completed', 'closed', 'resolved'].includes(entity.status)) {
      throw new BadRequestException(`A ${entity.status} record cannot be deleted`);
    }
    await this.repo.remove(entity);
  }
}
