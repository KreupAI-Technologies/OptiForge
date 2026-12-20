import { assertStatusFor } from '../../../common/approvals/edit-status';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';
import { HrPolicy } from '../entities/hr-policy.entity';

@Injectable()
export class HrPolicyService {
  constructor(
    @InjectRepository(HrPolicy)
    private readonly repo: Repository<HrPolicy>,
  ) {}

  async findAll(
    companyId: string,
    filters?: { category?: string; status?: string },
  ): Promise<HrPolicy[]> {
    const where: FindOptionsWhere<HrPolicy> = { companyId };
    if (filters?.category) where.category = filters.category;
    if (filters?.status) where.status = filters.status;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<HrPolicy> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Policy ${id} not found`);
    return entity;
  }

  async create(
    data: Partial<HrPolicy> & { companyId: string },
  ): Promise<HrPolicy> {
    // A new policy starts as a draft; publish it with its action.
    const { status: _s, publishedAt: _a, publishedBy: _b, ...rest } = data;
    return this.repo.save(this.repo.create({ ...rest, status: 'draft' }));
  }

  async update(id: string, data: Partial<HrPolicy>): Promise<HrPolicy> {
    const entity = await this.findOne(id);
    // Publishing is its own action; an edit keeps the policy's status.
    const { status: _s, publishedAt: _a, publishedBy: _b, ...rest } = data;
    Object.assign(entity, rest);
    return this.repo.save(entity);
  }

  async publish(id: string, publishedBy?: string): Promise<HrPolicy> {
    const entity = await this.findOne(id);
    assertStatusFor(entity.status, ['draft'], 'publish', 'policy');
    entity.status = 'published';
    entity.publishedAt = new Date();
    if (publishedBy) entity.publishedBy = publishedBy;
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repo.remove(entity);
  }
}
