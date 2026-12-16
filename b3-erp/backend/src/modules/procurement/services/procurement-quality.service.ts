import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProcurementInspection } from '../entities/procurement-inspection.entity';
import { ProcurementInspectionTemplate } from '../entities/procurement-inspection-template.entity';
import { ProcurementNcr } from '../entities/procurement-ncr.entity';
import { nextDocumentNumber } from '../../../common/numbering';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';
import { CreateNcrDto, TransitionNcrDto, UpdateNcrDto } from '../dto/procurement-ncr.dto';

const DEFAULT_COMPANY = 'company-001';

// Quality Assurance domain service backing the procurement QualityAssurance UI:
//  - inspections (queue) : list / create / record-results / reject
//  - templates           : list / create / update / mark-used
//  - NCRs                : list / get / create / edit / lifecycle transitions
@Injectable()
export class ProcurementQualityService {
  constructor(
    @InjectRepository(ProcurementInspection)
    private readonly inspectionRepo: Repository<ProcurementInspection>,
    @InjectRepository(ProcurementInspectionTemplate)
    private readonly templateRepo: Repository<ProcurementInspectionTemplate>,
    @InjectRepository(ProcurementNcr)
    private readonly ncrRepo: Repository<ProcurementNcr>,
  ) {}

  // ---- inspections ----
  async findInspections(
    companyId: string,
    filters?: { status?: string },
  ): Promise<ProcurementInspection[]> {
    const where: Record<string, any> = { companyId: companyOr(companyId, DEFAULT_COMPANY) };
    if (filters?.status) where.status = filters.status;
    return this.inspectionRepo.find({ where, order: { createdAt: 'DESC' } });
  }

  async createInspection(
    companyId: string,
    data: Partial<ProcurementInspection>,
  ): Promise<ProcurementInspection> {
    const entity = this.inspectionRepo.create({
      ...data,
      companyId: companyOr(companyId, DEFAULT_COMPANY),
      status: data.status ?? 'pending',
    });
    return this.inspectionRepo.save(entity);
  }

  private async getInspection(
    companyId: string,
    id: string,
  ): Promise<ProcurementInspection> {
    const entity = await this.inspectionRepo.findOne({
      where: { id, companyId: companyOr(companyId, DEFAULT_COMPANY) },
    });
    if (!entity) {
      throw new NotFoundException(`Inspection with ID ${id} not found`);
    }
    return entity;
  }

  async recordResults(
    companyId: string,
    id: string,
    data: Partial<ProcurementInspection>,
  ): Promise<ProcurementInspection> {
    const entity = await this.getInspection(companyId, id);
    Object.assign(entity, {
      result: data.result ?? entity.result,
      defectsFound: data.defectsFound ?? entity.defectsFound,
      resultNotes: data.resultNotes ?? entity.resultNotes,
      inspector: data.inspector ?? entity.inspector,
      status: data.status ?? 'completed',
    });
    return this.inspectionRepo.save(entity);
  }

  async rejectInspection(
    companyId: string,
    id: string,
    data: Partial<ProcurementInspection>,
  ): Promise<ProcurementInspection> {
    const entity = await this.getInspection(companyId, id);
    Object.assign(entity, {
      status: 'rejected',
      result: 'fail',
      rejectionReason: data.rejectionReason ?? entity.rejectionReason,
    });
    return this.inspectionRepo.save(entity);
  }

  // ---- templates ----
  async findTemplates(
    companyId: string,
    filters?: { category?: string },
  ): Promise<ProcurementInspectionTemplate[]> {
    const where: Record<string, any> = { companyId: companyOr(companyId, DEFAULT_COMPANY) };
    if (filters?.category) where.category = filters.category;
    return this.templateRepo.find({ where, order: { createdAt: 'DESC' } });
  }

  async createTemplate(
    companyId: string,
    data: Partial<ProcurementInspectionTemplate>,
  ): Promise<ProcurementInspectionTemplate> {
    const entity = this.templateRepo.create({
      ...data,
      companyId: companyOr(companyId, DEFAULT_COMPANY),
    });
    return this.templateRepo.save(entity);
  }

  private async getTemplate(
    companyId: string,
    id: string,
  ): Promise<ProcurementInspectionTemplate> {
    const entity = await this.templateRepo.findOne({
      where: { id, companyId: companyOr(companyId, DEFAULT_COMPANY) },
    });
    if (!entity) {
      throw new NotFoundException(`Inspection template with ID ${id} not found`);
    }
    return entity;
  }

  async updateTemplate(
    companyId: string,
    id: string,
    data: Partial<ProcurementInspectionTemplate>,
  ): Promise<ProcurementInspectionTemplate> {
    const entity = await this.getTemplate(companyId, id);
    Object.assign(entity, data);
    return this.templateRepo.save(entity);
  }

  // "Use template" bumps the usage counter and stamps lastUsed.
  async markTemplateUsed(
    companyId: string,
    id: string,
  ): Promise<ProcurementInspectionTemplate> {
    const entity = await this.getTemplate(companyId, id);
    entity.usage = (Number(entity.usage) || 0) + 1;
    entity.lastUsed = new Date();
    return this.templateRepo.save(entity);
  }

  // ---- NCRs ----
  async findNcrs(
    companyId: string,
    filters?: { status?: string; supplierId?: string },
  ): Promise<ProcurementNcr[]> {
    const where: Record<string, any> = { companyId: companyOr(companyId, DEFAULT_COMPANY) };
    if (filters?.status) where.status = filters.status;
    if (filters?.supplierId) where.supplierId = filters.supplierId;
    return this.ncrRepo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findNcr(companyId: string, id: string): Promise<ProcurementNcr> {
    const entity = await this.ncrRepo.findOne({
      where: { id, companyId: companyOr(companyId, DEFAULT_COMPANY) },
    });
    if (!entity) {
      throw new NotFoundException(`NCR with ID ${id} not found`);
    }
    return entity;
  }

  /**
   * Raises an NCR against a supplier. When it comes from an inspection, the
   * supplier is taken from that inspection.
   */
  async createNcr(companyId: string, data: CreateNcrDto): Promise<ProcurementNcr> {
    const company = companyOr(companyId, DEFAULT_COMPANY);
    let supplier = data.supplier;
    let supplierId = data.supplierId;
    if (data.inspectionId) {
      const inspection = await this.getInspection(company, data.inspectionId);
      supplier = supplier || inspection.supplier;
      supplierId = supplierId || inspection.supplierId;
    }
    const ncrNumber = await nextDocumentNumber(this.ncrRepo, 'ncrNumber', {
      companyId: company,
      format: (next) => `NCR-${new Date().getFullYear()}-${String(next).padStart(6, '0')}`,
    });
    const by = actor();
    const entity = this.ncrRepo.create({
      ...data,
      supplier,
      supplierId,
      ncrNumber,
      companyId: company,
      status: 'open',
      raisedBy: by,
      history: [{ from: null, to: 'open', at: new Date().toISOString(), by }],
    });
    return this.ncrRepo.save(entity);
  }

  async updateNcr(
    companyId: string,
    id: string,
    data: UpdateNcrDto,
  ): Promise<ProcurementNcr> {
    const entity = await this.findNcr(companyId, id);
    if (NCR_TERMINAL.includes(entity.status)) {
      throw new BadRequestException(`NCR ${entity.ncrNumber} is ${entity.status} and can no longer be edited`);
    }
    Object.assign(entity, data);
    return this.ncrRepo.save(entity);
  }

  /**
   * Moves an NCR along its lifecycle:
   *   open -> investigating -> capa -> verification -> closed
   * A root cause is needed to start the corrective action (capa), a corrective
   * action to submit it for verification, and verification notes to close.
   * Verification can send it back to capa when the fix did not hold. Anything
   * not yet closed can be cancelled.
   */
  async transitionNcr(
    companyId: string,
    id: string,
    dto: TransitionNcrDto,
  ): Promise<ProcurementNcr> {
    const entity = await this.findNcr(companyId, id);
    const from = entity.status;
    const to = dto.status;
    if (!(NCR_TRANSITIONS[from] ?? []).includes(to)) {
      throw new BadRequestException(`NCR cannot move from ${from} to ${to}`);
    }
    if (dto.rootCause) entity.rootCause = dto.rootCause;
    if (dto.correctiveAction) entity.correctiveAction = dto.correctiveAction;
    if (dto.verificationNotes) entity.verificationNotes = dto.verificationNotes;
    if (dto.disposition) entity.disposition = dto.disposition;
    if (to === 'capa' && !entity.rootCause?.trim()) {
      throw new BadRequestException('Record the root cause before starting corrective action');
    }
    if (to === 'verification' && !entity.correctiveAction?.trim()) {
      throw new BadRequestException('Record the corrective action before submitting for verification');
    }
    if (to === 'closed' && !entity.verificationNotes?.trim()) {
      throw new BadRequestException('Record how the corrective action was verified before closing');
    }
    if (to === 'cancelled' && !dto.notes?.trim()) {
      throw new BadRequestException('Give a reason for cancelling the NCR');
    }
    const by = actor();
    if (to === 'closed' || to === 'cancelled') {
      entity.closedAt = new Date();
      entity.closedBy = by;
    }
    entity.status = to;
    entity.history = [
      ...(Array.isArray(entity.history) ? entity.history : []),
      { from, to, at: new Date().toISOString(), by, notes: dto.notes ?? null },
    ];
    return this.ncrRepo.save(entity);
  }
}

/** Allowed NCR status changes. */
export const NCR_TRANSITIONS: Record<string, string[]> = {
  open: ['investigating', 'cancelled'],
  investigating: ['capa', 'cancelled'],
  capa: ['verification', 'cancelled'],
  verification: ['closed', 'capa'],
  closed: [],
  cancelled: [],
};
const NCR_TERMINAL = ['closed', 'cancelled'];

function actor(): string | null {
  const ctx = TenantContext.current();
  return ctx?.username ?? ctx?.userId ?? null;
}
