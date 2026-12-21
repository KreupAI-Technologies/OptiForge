import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';
import {
  CollabProjectStatusDto,
  CreateCollabProjectDto,
  UpdateCollabProjectDto,
} from '../dto/supplier-collaboration-project.dto';
import { SupplierCollaborationProject } from '../entities/supplier-collaboration-project.entity';

export const COLLAB_PROJECT_TRANSITIONS: Record<string, string[]> = {
  planning: ['in_progress', 'cancelled'],
  in_progress: ['on_hold', 'completed', 'cancelled'],
  on_hold: ['in_progress', 'cancelled'],
  completed: [],
  cancelled: [],
};

function actor(): string | null {
  const ctx = TenantContext.current();
  return ctx?.username ?? ctx?.userId ?? null;
}

/** Joint improvement projects run with suppliers. */
@Injectable()
export class SupplierCollaborationProjectService {
  constructor(
    @InjectRepository(SupplierCollaborationProject)
    private readonly repo: Repository<SupplierCollaborationProject>,
  ) {}

  private company(companyId?: string): string {
    return companyOr(companyId, 'default');
  }

  findAll(companyId: string, filters?: { status?: string; supplierId?: string }) {
    const where: Record<string, unknown> = { companyId: this.company(companyId) };
    if (filters?.status) where.status = filters.status;
    if (filters?.supplierId) where.supplierId = filters.supplierId;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(companyId: string, id: string): Promise<SupplierCollaborationProject> {
    const p = await this.repo.findOne({ where: { id, companyId: this.company(companyId) } });
    if (!p) throw new NotFoundException(`Collaboration project ${id} not found`);
    return p;
  }

  private checkDates(startDate?: string | null, endDate?: string | null): void {
    if (startDate && endDate && endDate < startDate) {
      throw new BadRequestException('The project cannot end before it starts');
    }
  }

  async create(
    companyId: string,
    dto: CreateCollabProjectDto,
  ): Promise<SupplierCollaborationProject> {
    const company = this.company(companyId);
    this.checkDates(dto.startDate, dto.endDate);
    const projectNumber = await nextDocumentNumber(this.repo, 'projectNumber', {
      companyId: company,
      format: (n) => `SCP-${new Date().getFullYear()}-${String(n).padStart(4, '0')}`,
    });
    const by = actor();
    return this.repo.save(
      this.repo.create({
        ...dto,
        companyId: company,
        projectNumber,
        status: 'planning',
        createdBy: by,
        history: [{ from: null, to: 'planning', at: new Date().toISOString(), by }],
      }),
    );
  }

  async update(
    companyId: string,
    id: string,
    dto: UpdateCollabProjectDto,
  ): Promise<SupplierCollaborationProject> {
    const p = await this.findOne(companyId, id);
    if (['completed', 'cancelled'].includes(p.status)) {
      throw new BadRequestException(
        `Project ${p.projectNumber} is ${p.status} and can no longer be edited`,
      );
    }
    this.checkDates(dto.startDate ?? p.startDate, dto.endDate ?? p.endDate);
    Object.assign(p, dto);
    return this.repo.save(p);
  }

  async changeStatus(
    companyId: string,
    id: string,
    dto: CollabProjectStatusDto,
  ): Promise<SupplierCollaborationProject> {
    const p = await this.findOne(companyId, id);
    if (!(COLLAB_PROJECT_TRANSITIONS[p.status] ?? []).includes(dto.status)) {
      throw new BadRequestException(`Project cannot move from ${p.status} to ${dto.status}`);
    }
    if (dto.status === 'cancelled' && !dto.notes?.trim()) {
      throw new BadRequestException('Give a reason for cancelling the project');
    }
    if (dto.status === 'completed') {
      p.progress = 100;
      p.completedAt = new Date();
      if (dto.realisedSavings !== undefined) p.realisedSavings = dto.realisedSavings;
    }
    p.history = [
      ...(Array.isArray(p.history) ? p.history : []),
      {
        from: p.status,
        to: dto.status,
        at: new Date().toISOString(),
        by: actor(),
        notes: dto.notes ?? null,
      },
    ];
    p.status = dto.status;
    return this.repo.save(p);
  }
}
