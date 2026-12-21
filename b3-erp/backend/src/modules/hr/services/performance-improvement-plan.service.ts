import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PerformanceImprovementPlan } from '../entities/performance-improvement-plan.entity';

/** Where a PIP may go next: a draft starts, an open plan ends in an outcome or is extended once more. */
export const PIP_TRANSITIONS: Record<string, string[]> = {
  draft: ['active', 'terminated'],
  active: ['extended', 'passed', 'failed', 'terminated'],
  extended: ['extended', 'passed', 'failed', 'terminated'],
};

@Injectable()
export class PerformanceImprovementPlanService {
  constructor(
    @InjectRepository(PerformanceImprovementPlan)
    private readonly repo: Repository<PerformanceImprovementPlan>,
  ) {}

  async findAll(
    companyId: string,
    filters?: { employeeId?: string; managerId?: string; status?: string },
  ): Promise<PerformanceImprovementPlan[]> {
    const where: Record<string, any> = { companyId };
    if (filters?.employeeId) where.employeeId = filters.employeeId;
    if (filters?.managerId) where.managerId = filters.managerId;
    if (filters?.status) where.status = filters.status;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<PerformanceImprovementPlan> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`PIP ${id} not found`);
    return entity;
  }

  async create(
    data: Partial<PerformanceImprovementPlan> & { companyId: string },
  ): Promise<PerformanceImprovementPlan> {
    if (data.startDate && data.endDate && data.endDate < data.startDate)
      throw new BadRequestException('The plan ends before it starts');
    const entity = this.repo.create({
      progress: 0,
      ...data,
      status: data.status === 'draft' ? 'draft' : 'active',
    });
    return this.repo.save(entity);
  }

  async update(
    id: string,
    data: Partial<PerformanceImprovementPlan>,
  ): Promise<PerformanceImprovementPlan> {
    const entity = await this.findOne(id);
    Object.assign(entity, data);
    return this.repo.save(entity);
  }

  /**
   * Status transition — review outcome. Accepts one of:
   * active | extended | passed | failed | terminated.
   */
  async transition(
    id: string,
    status: string,
    reviewNotes?: string,
  ): Promise<PerformanceImprovementPlan> {
    const entity = await this.findOne(id);
    const allowed = PIP_TRANSITIONS[entity.status] ?? [];
    if (!allowed.includes(status)) {
      throw new BadRequestException(
        `A ${entity.status} plan cannot become ${status}${allowed.length ? ` (allowed: ${allowed.join(', ')})` : ''}`,
      );
    }
    if (['passed', 'failed', 'terminated', 'extended'].includes(status) && !reviewNotes?.trim()) {
      throw new BadRequestException('Record the review notes behind this outcome');
    }
    if (status === 'active' && (!entity.startDate || !entity.endDate)) {
      throw new BadRequestException('Set the plan start and end dates before starting it');
    }
    entity.status = status;
    if (reviewNotes !== undefined) {
      entity.reviewNotes = reviewNotes;
      if (['passed', 'failed', 'terminated'].includes(status)) entity.outcome = reviewNotes;
    }
    if (status === 'passed') entity.progress = 100;
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repo.remove(entity);
  }
}
