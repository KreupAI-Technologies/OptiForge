import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import {
  CostApprovalDecisionDto,
  CostApprovalRequestDto,
  CostEntryDto,
} from '../dto/project-cost.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { ProjectCostEntity } from '../entities/project-cost.entity';
import { companyOr } from '../../../common/tenancy/tenant-context';

const actor = () =>
  TenantContext.current()?.username ?? TenantContext.current()?.userId ?? 'system';

@Injectable()
export class ProjectCostingService {
  constructor(
    @InjectRepository(ProjectCostEntity)
    private readonly repo: Repository<ProjectCostEntity>,
  ) {}

  async findAll(
    companyId = companyOr(undefined, 'default'),
    status?: string,
  ): Promise<ProjectCostEntity[]> {
    const where: any = { companyId };
    if (status) where.status = status;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<ProjectCostEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Project cost ${id} not found`);
    return row;
  }

  /**
   * Read-modify-save under a row write lock, so concurrent postings and
   * approval decisions on one cost sheet apply one after another instead of
   * the later save overwriting the earlier one.
   */
  private locked<T>(
    id: string,
    fn: (row: ProjectCostEntity, m: EntityManager) => Promise<T>,
  ): Promise<T> {
    return this.repo.manager.transaction(async (m) => {
      const row = await m
        .getRepository(ProjectCostEntity)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!row) throw new NotFoundException(`Project cost ${id} not found`);
      return fn(row, m);
    });
  }

  async create(data: Partial<ProjectCostEntity>): Promise<ProjectCostEntity> {
    const costBreakdown = Array.isArray(data.costBreakdown) ? data.costBreakdown : [];
    const row = this.repo.create({
      companyId: companyOr(undefined, 'default'),
      ...data,
      costBreakdown,
    });
    return this.repo.save(row);
  }

  async update(id: string, data: Partial<ProjectCostEntity>): Promise<ProjectCostEntity> {
    return this.locked(id, async (row, m) => {
      const { id: _id, createdAt, updatedAt, ...rest } = data as any;
      Object.assign(row, rest);
      return m.getRepository(ProjectCostEntity).save(row);
    });
  }

  /**
   * Posts a cost against the project: actual cost and the category's actual
   * grow by the amount, and variance / profit are recomputed.
   */
  async addEntry(id: string, input: CostEntryDto): Promise<ProjectCostEntity> {
    const amount = Number(input.amount);
    if (!(amount > 0)) throw new BadRequestException('The amount must be more than zero');
    const category = input.category?.trim();
    if (!category) throw new BadRequestException('Choose a cost category');
    return this.locked(id, async (row, m) => {
      row.entries = [
        ...(row.entries ?? []),
        {
          id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
          category,
          description: input.description,
          amount,
          date: input.date || new Date().toISOString().slice(0, 10),
          vendor: input.vendor,
          invoiceNumber: input.invoiceNumber,
          notes: input.notes,
          by: actor(),
          at: new Date().toISOString(),
        },
      ];
      const breakdown: any[] = Array.isArray(row.costBreakdown) ? row.costBreakdown : [];
      let line = breakdown.find((b) => String(b.category).toLowerCase() === category.toLowerCase());
      if (!line) {
        line = {
          category,
          budgeted: 0,
          actual: 0,
          variance: 0,
          variancePercent: 0,
          status: 'On Budget',
        };
        breakdown.push(line);
      }
      line.actual = Number(line.actual ?? 0) + amount;
      line.variance = Number(line.budgeted ?? 0) - line.actual;
      line.variancePercent =
        Number(line.budgeted) > 0
          ? Math.round((line.variance / Number(line.budgeted)) * 1000) / 10
          : 0;
      line.status =
        line.variance < 0 ? 'Over Budget' : line.variance === 0 ? 'On Budget' : 'Under Budget';
      row.costBreakdown = breakdown;
      row.actualCost = Number(row.actualCost ?? 0) + amount;
      const budget = Number(row.totalBudget ?? 0);
      // Raise the forecast to the actual cost first, so variance is measured
      // against the forecast that gets saved.
      if (Number(row.forecastedCost ?? 0) < row.actualCost) row.forecastedCost = row.actualCost;
      row.variance = budget - Number(row.forecastedCost || row.actualCost);
      row.variancePercent = budget > 0 ? Math.round((row.variance / budget) * 1000) / 10 : 0;
      row.actualProfit = budget - row.actualCost;
      row.profitMargin = budget > 0 ? Math.round((row.actualProfit / budget) * 1000) / 10 : 0;
      return m.getRepository(ProjectCostEntity).save(row);
    });
  }

  async requestApproval(id: string, input: CostApprovalRequestDto): Promise<ProjectCostEntity> {
    return this.locked(id, async (row, m) => {
      if (row.approvalStatus === 'pending')
        throw new ConflictException('This cost sheet is already waiting for approval');
      row.approvalStatus = 'pending';
      row.submittedBy = actor();
      row.approver = input.approver.trim();
      row.approvalComments = input.comments?.trim() || (null as any);
      row.approvedBy = null as any;
      row.approvedAt = null as any;
      return m.getRepository(ProjectCostEntity).save(row);
    });
  }

  async decide(id: string, input: CostApprovalDecisionDto): Promise<ProjectCostEntity> {
    return this.locked(id, async (row, m) => {
      if (row.approvalStatus !== 'pending')
        throw new ConflictException('Nothing is waiting for approval');
      assertNotOwnRecord({ submittedBy: row.submittedBy } as Record<string, unknown>);
      if (input.decision === 'rejected' && !input.comments?.trim())
        throw new BadRequestException('Say why it is rejected');
      row.approvalStatus = input.decision;
      row.approvedBy = actor();
      row.approvedAt = new Date();
      if (input.comments?.trim()) row.approvalComments = input.comments.trim();
      return m.getRepository(ProjectCostEntity).save(row);
    });
  }

  async remove(id: string): Promise<void> {
    const result = await this.repo.delete(id);
    if (result.affected === 0) throw new NotFoundException(`Project cost ${id} not found`);
  }
}
