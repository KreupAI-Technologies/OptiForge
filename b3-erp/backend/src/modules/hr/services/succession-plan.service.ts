import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SuccessionPlan } from '../entities/succession-plan.entity';
import {
  isPosition,
  positionRows,
  sanitizePlanPatch,
  successionAnalytics,
  successionBench,
  successionCoverage,
} from './succession-insights';

@Injectable()
export class SuccessionPlanService {
  constructor(
    @InjectRepository(SuccessionPlan)
    private readonly repo: Repository<SuccessionPlan>,
  ) {}

  async findAll(
    companyId: string,
    recordType?: string,
  ): Promise<SuccessionPlan[]> {
    const where: Record<string, any> = { companyId };
    if (recordType) where.recordType = recordType;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<SuccessionPlan> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Succession plan ${id} not found`);
    return entity;
  }

  async create(
    data: Partial<SuccessionPlan> & { companyId: string; recordType: string },
  ): Promise<SuccessionPlan> {
    const entity = this.repo.create(data);
    return this.repo.save(entity);
  }

  async update(
    id: string,
    data: Partial<SuccessionPlan>,
  ): Promise<SuccessionPlan> {
    const entity = await this.findOne(id);
    Object.assign(entity, data);
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repo.remove(entity);
  }

  /** Rows the succession reports are computed from (company scoped). */
  private rows(companyId: string): Promise<SuccessionPlan[]> {
    return this.repo.find({ where: { companyId } });
  }

  /** GET /hr/succession-plans/analytics (reports/analytics). */
  async analytics(companyId: string) {
    return successionAnalytics(await this.rows(companyId));
  }

  /** GET /hr/succession-plans/coverage (reports/coverage), per department. */
  async coverage(companyId: string) {
    return successionCoverage(await this.rows(companyId));
  }

  /** GET /hr/succession-plans/bench-strength (reports/bench-strength), per plan. */
  async benchStrength(companyId: string) {
    return successionBench(await this.rows(companyId));
  }

  /** GET /hr/succession-plans/positions: plans with status, risk and profile. */
  async positions(companyId: string) {
    return positionRows(await this.rows(companyId));
  }

  /**
   * PATCH /hr/succession-plans/:id/plan: validated partial update of a plan,
   * merged into its data (the generic PUT replaces data wholesale).
   */
  async patchPlan(id: string, patch: Record<string, any>) {
    const entity = await this.findOne(id);
    if (!isPosition(entity)) throw new BadRequestException('Only succession plans can be edited here');
    let clean: Record<string, any>;
    try {
      clean = sanitizePlanPatch(patch);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    entity.data = { ...(entity.data ?? {}), ...clean };
    if (clean.positionTitle) entity.title = clean.positionTitle;
    await this.repo.save(entity);
    return positionRows([entity])[0];
  }
}
