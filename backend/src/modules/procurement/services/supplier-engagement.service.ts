import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';
import {
  AddActionItemDto,
  CompleteEngagementDto,
  CreateEngagementDto,
  SCORED_ENGAGEMENTS,
  UpdateEngagementDto,
} from '../dto/supplier-engagement.dto';
import { SupplierEngagement } from '../entities/supplier-engagement.entity';

function actor(): string | null {
  const ctx = TenantContext.current();
  return ctx?.username ?? ctx?.userId ?? null;
}

/** Supplier relationship engagements (QBRs, meetings, reviews, ...) and their action items. */
@Injectable()
export class SupplierEngagementService {
  constructor(
    @InjectRepository(SupplierEngagement)
    private readonly repo: Repository<SupplierEngagement>,
  ) {}

  private company(companyId?: string): string {
    return companyOr(companyId, 'default');
  }

  findAll(companyId: string, filters?: { type?: string; status?: string; supplierId?: string }) {
    const qb = this.repo
      .createQueryBuilder('e')
      .where('e.companyId = :companyId', { companyId: this.company(companyId) })
      .orderBy('e.scheduledDate', 'DESC')
      .addOrderBy('e.createdAt', 'DESC');
    if (filters?.type) qb.andWhere('e.type IN (:...types)', { types: filters.type.split(',') });
    if (filters?.status)
      qb.andWhere('e.status IN (:...statuses)', { statuses: filters.status.split(',') });
    if (filters?.supplierId)
      qb.andWhere('e.supplierId = :supplierId', { supplierId: filters.supplierId });
    return qb.getMany();
  }

  async findOne(companyId: string, id: string): Promise<SupplierEngagement> {
    const e = await this.repo.findOne({ where: { id, companyId: this.company(companyId) } });
    if (!e) throw new NotFoundException(`Engagement ${id} not found`);
    return e;
  }

  async create(companyId: string, dto: CreateEngagementDto): Promise<SupplierEngagement> {
    if (dto.type !== 'event' && !dto.supplierId) {
      throw new BadRequestException('Choose the supplier for this engagement');
    }
    return this.repo.save(
      this.repo.create({
        ...dto,
        companyId: this.company(companyId),
        status: 'scheduled',
        createdBy: actor(),
      }),
    );
  }

  private assertScheduled(e: SupplierEngagement): void {
    if (e.status !== 'scheduled') {
      throw new BadRequestException(`The engagement is already ${e.status}`);
    }
  }

  async update(
    companyId: string,
    id: string,
    dto: UpdateEngagementDto,
  ): Promise<SupplierEngagement> {
    const e = await this.findOne(companyId, id);
    this.assertScheduled(e);
    Object.assign(e, dto);
    return this.repo.save(e);
  }

  async complete(
    companyId: string,
    id: string,
    dto: CompleteEngagementDto,
  ): Promise<SupplierEngagement> {
    const e = await this.findOne(companyId, id);
    this.assertScheduled(e);
    if (!dto.outcome?.trim()) throw new BadRequestException('Record the outcome of the engagement');
    if (SCORED_ENGAGEMENTS.includes(e.type) && (dto.score === undefined || dto.score === null)) {
      throw new BadRequestException(`A ${e.type} needs a score (0-100) to complete`);
    }
    e.status = 'completed';
    e.outcome = dto.outcome;
    if (dto.score !== undefined) e.score = dto.score;
    e.completedAt = new Date();
    e.completedBy = actor();
    return this.repo.save(e);
  }

  async cancel(companyId: string, id: string, reason: string): Promise<SupplierEngagement> {
    const e = await this.findOne(companyId, id);
    this.assertScheduled(e);
    if (!reason?.trim()) throw new BadRequestException('Give a reason for cancelling');
    e.status = 'cancelled';
    e.cancelReason = reason;
    return this.repo.save(e);
  }

  async addActionItem(
    companyId: string,
    id: string,
    dto: AddActionItemDto,
  ): Promise<SupplierEngagement> {
    const e = await this.findOne(companyId, id);
    if (e.status === 'cancelled') throw new BadRequestException('The engagement was cancelled');
    e.actionItems = [
      ...(e.actionItems ?? []),
      {
        id: randomUUID(),
        text: dto.text,
        owner: dto.owner ?? null,
        dueDate: dto.dueDate ?? null,
        done: false,
        doneAt: null,
      },
    ];
    return this.repo.save(e);
  }

  async setActionItem(
    companyId: string,
    id: string,
    itemId: string,
    done: boolean,
  ): Promise<SupplierEngagement> {
    const e = await this.findOne(companyId, id);
    const item = (e.actionItems ?? []).find((a) => a.id === itemId);
    if (!item) throw new NotFoundException(`Action item ${itemId} not found`);
    e.actionItems = e.actionItems.map((a) =>
      a.id === itemId ? { ...a, done, doneAt: done ? new Date().toISOString() : null } : a,
    );
    return this.repo.save(e);
  }
}
