import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, In, Repository } from 'typeorm';
import { PerformanceGoal } from '../entities/performance-goal.entity';
import { PRIVATE_PERFORMANCE_RECORDS } from '../performance/feedback.service';

const isPrivate = (t?: string | null) => !!t && PRIVATE_PERFORMANCE_RECORDS.includes(t);
const PRIVATE_MSG = 'Feedback is read and written through /hr/performance/feedback';

@Injectable()
export class PerformanceGoalService {
  constructor(
    @InjectRepository(PerformanceGoal)
    private readonly repo: Repository<PerformanceGoal>,
  ) {}

  async findAll(
    companyId: string,
    recordType?: string,
  ): Promise<PerformanceGoal[]> {
    if (isPrivate(recordType)) throw new ForbiddenException(PRIVATE_MSG);
    const where: Record<string, any> = { companyId, recordType: recordType || Not(In(PRIVATE_PERFORMANCE_RECORDS)) };
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<PerformanceGoal> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity || isPrivate(entity.recordType))
      throw new NotFoundException(`Performance goal ${id} not found`);
    return entity;
  }

  async create(
    data: Partial<PerformanceGoal> & { companyId: string; recordType: string },
  ): Promise<PerformanceGoal> {
    if (isPrivate(data.recordType)) throw new ForbiddenException(PRIVATE_MSG);
    const entity = this.repo.create(data);
    return this.repo.save(entity);
  }

  async update(
    id: string,
    data: Partial<PerformanceGoal>,
  ): Promise<PerformanceGoal> {
    const entity = await this.findOne(id);
    if (isPrivate(data.recordType)) throw new ForbiddenException(PRIVATE_MSG);
    Object.assign(entity, data);
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repo.remove(entity);
  }
}
