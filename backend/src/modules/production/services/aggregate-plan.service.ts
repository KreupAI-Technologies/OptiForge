import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { requireFields } from '../../../common/validation/require-fields';
import { actorOr } from '../../../common/tenancy/tenant-context';
import { PlannedPeriod, planPeriods, planRemarks, planTotals } from './aggregate-plan-engine';
import { AggregatePlan, AggregatePlanStatus } from '../entities/aggregate-plan.entity';

@Injectable()
export class AggregatePlanService {
  constructor(
    @InjectRepository(AggregatePlan)
    private readonly aggregatePlanRepository: Repository<AggregatePlan>,
  ) {}

  async create(createDto: Partial<AggregatePlan>): Promise<AggregatePlan> {
    requireFields(createDto, 'planNumber');
    const existing = await this.aggregatePlanRepository.findOne({
      where: { planNumber: createDto.planNumber },
    });

    if (existing) {
      throw new BadRequestException(`Aggregate Plan ${createDto.planNumber} already exists`);
    }

    const plan = this.aggregatePlanRepository.create({
      ...createDto,
      createdBy: actorOr(createDto.createdBy),
    });
    return this.aggregatePlanRepository.save(this.worked(plan));
  }

  async findAll(filters?: {
    companyId?: string;
    status?: AggregatePlanStatus;
  }): Promise<AggregatePlan[]> {
    const query = this.aggregatePlanRepository.createQueryBuilder('plan');

    if (filters?.companyId) {
      query.andWhere('plan.companyId = :companyId', { companyId: filters.companyId });
    }

    if (filters?.status) {
      query.andWhere('plan.status = :status', { status: filters.status });
    }

    query.orderBy('plan.createdAt', 'DESC');
    return query.getMany();
  }

  async findOne(id: string): Promise<AggregatePlan> {
    const plan = await this.aggregatePlanRepository.findOne({ where: { id } });
    if (!plan) {
      throw new NotFoundException(`Aggregate Plan with ID ${id} not found`);
    }
    return plan;
  }

  async update(id: string, updateDto: Partial<AggregatePlan>): Promise<AggregatePlan> {
    const plan = await this.findOne(id);
    Object.assign(plan, updateDto);
    const months = updateDto.periodData !== undefined || updateDto.rates !== undefined;
    return this.aggregatePlanRepository.save(months ? this.worked(plan) : plan);
  }

  /** Works out the monthly split and the totals of a plan that has rates. */
  private worked(plan: AggregatePlan): AggregatePlan {
    if (!Array.isArray(plan.periodData) || !plan.periodData.length || !plan.rates) return plan;
    const periods = planPeriods(plan.periodData, plan.rates);
    plan.periodData = periods;
    return Object.assign(plan, planTotals(periods));
  }

  async remove(id: string): Promise<void> {
    const plan = await this.findOne(id);
    if (plan.status !== 'draft') {
      throw new BadRequestException('Only draft aggregate plans can be deleted');
    }
    await this.aggregatePlanRepository.remove(plan);
  }

  async optimize(id: string): Promise<any> {
    const plan = await this.findOne(id);

    const costs = (plan.costs ?? {}) as Record<string, number>;
    return {
      planId: plan.id,
      planningStrategy: plan.planningStrategy,
      totalCost: Number(costs.totalCost ?? costs.total) || 0,
      recommendations: planRemarks((plan.periodData ?? []) as Partial<PlannedPeriod>[]),
    };
  }
}
