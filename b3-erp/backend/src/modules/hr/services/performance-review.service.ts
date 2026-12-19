import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PerformanceReview } from '../entities/performance-review.entity';
import { whereColumnsEqual } from '../../../common/query/safe-columns';
import { nextDocumentNumber } from '../../../common/numbering';

@Injectable()
export class PerformanceReviewService {
  constructor(
    @InjectRepository(PerformanceReview)
    private readonly repository: Repository<PerformanceReview>,
  ) {}

  async create(createDto: any): Promise<any> {
    // The review number is the server's (same series as review-cycle launches), never the client's.
    const reviewNumber = await nextDocumentNumber(this.repository, 'reviewNumber', {
      prefix: `PR-${new Date().getFullYear()}-`,
      width: 5,
    });
    const entity = this.repository.create({ ...createDto, reviewNumber });
    return await this.repository.save(entity);
  }

  async findAll(filters?: any): Promise<any[]> {
    const query = this.repository.createQueryBuilder('entity');
    
    whereColumnsEqual(query, filters);
    
    return await query.getMany();
  }

  async findOne(id: string): Promise<any> {
    const entity = await this.repository.findOne({ where: { id } });
    if (!entity) {
      throw new NotFoundException(`PerformanceReview with ID ${id} not found`);
    }
    return entity;
  }

  async update(id: string, updateDto: any): Promise<any> {
    const entity = await this.findOne(id);
    Object.assign(entity, updateDto);
    return await this.repository.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repository.remove(entity);
  }
}
