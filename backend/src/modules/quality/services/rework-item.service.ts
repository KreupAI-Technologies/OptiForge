import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ReworkItem, ReworkStatus } from '../entities/rework-item.entity';
import { nextDocumentNumber } from '../../../common/numbering';

@Injectable()
export class ReworkItemService {
  constructor(
    @InjectRepository(ReworkItem)
    private readonly repo: Repository<ReworkItem>,
  ) {}

  async create(data: Partial<ReworkItem>): Promise<ReworkItem> {
    const reworkCode =
      data.reworkCode ||
      (await nextDocumentNumber(this.repo, 'reworkCode', {
        format: (next) => `RW-${new Date().getFullYear()}-${next.toString().padStart(4, '0')}`,
      }));
    const entity = this.repo.create({
      ...data,
      reworkCode,
      status: data.status ?? ReworkStatus.PENDING,
    });
    return this.repo.save(entity);
  }

  async findAll(filters?: {
    status?: string;
    priority?: string;
    projectId?: string;
  }): Promise<ReworkItem[]> {
    const query = this.repo.createQueryBuilder('rework');

    if (filters?.status) {
      query.andWhere('rework.status = :status', { status: filters.status });
    }
    if (filters?.priority) {
      query.andWhere('rework.priority = :priority', {
        priority: filters.priority,
      });
    }
    if (filters?.projectId) {
      query.andWhere('rework.projectId = :projectId', {
        projectId: filters.projectId,
      });
    }

    query.orderBy('rework.createdAt', 'DESC');
    return query.getMany();
  }

  async findOne(id: string): Promise<ReworkItem> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) {
      throw new NotFoundException(`Rework item with ID ${id} not found`);
    }
    return entity;
  }

  async update(id: string, data: Partial<ReworkItem>): Promise<ReworkItem> {
    const entity = await this.findOne(id);
    // Each trip into rework (the first, or after a failed re-inspection) is one iteration.
    const reworkStarts =
      data.status === ReworkStatus.IN_REWORK && entity.status !== ReworkStatus.IN_REWORK;
    Object.assign(entity, data);
    if (reworkStarts) entity.iterations = (entity.iterations || 0) + 1;
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repo.remove(entity);
  }
}
