import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProcurementBudget } from '../entities/procurement-budget.entity';
import { UpdateProcurementBudgetDto } from '../dto/procurement-budget.dto';
import { TenantContext } from '../../../common/tenancy/tenant-context';

export interface UpsertBudgetDto {
  companyId: string;
  fiscalYear?: string;
  name: string;
  budgetType?: string;
  budget?: number;
  spent?: number;
  committed?: number;
  available?: number;
}

export interface BudgetSummary {
  overview: {
    totalBudget: number;
    allocated: number;
    spent: number;
    committed: number;
    available: number;
    utilizationRate: number;
    savingsAchieved: number;
  };
  departmentBudgets: {
    name: string;
    budget: number;
    spent: number;
    committed: number;
    available: number;
  }[];
  categoryBudgets: {
    category: string;
    budget: number;
    spent: number;
    variance: number;
  }[];
}

@Injectable()
export class ProcurementBudgetService {
  constructor(
    @InjectRepository(ProcurementBudget)
    private readonly repo: Repository<ProcurementBudget>,
  ) {}

  async findAll(
    companyId: string,
    budgetType?: string,
    fiscalYear?: string,
  ): Promise<ProcurementBudget[]> {
    const where: Record<string, any> = { companyId };
    if (budgetType) where.budgetType = budgetType;
    if (fiscalYear) where.fiscalYear = fiscalYear;
    return this.repo.find({ where, order: { name: 'ASC' } });
  }

  async create(dto: UpsertBudgetDto): Promise<ProcurementBudget> {
    const entity = this.repo.create(dto);
    entity.available =
      (Number(entity.budget) || 0) - (Number(entity.spent) || 0) - (Number(entity.committed) || 0);
    return this.repo.save(entity);
  }

  /** Name, type, year and amount; committed and spent stay as purchase orders left them. */
  async update(id: string, dto: UpdateProcurementBudgetDto): Promise<ProcurementBudget> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) {
      throw new NotFoundException(`Budget ${id} not found`);
    }
    if (dto.name !== undefined) row.name = dto.name;
    if (dto.budgetType !== undefined) row.budgetType = dto.budgetType;
    if (dto.fiscalYear !== undefined) row.fiscalYear = dto.fiscalYear;
    if (dto.budget !== undefined) {
      const from = Number(row.budget) || 0;
      if (from !== dto.budget) {
        const change = {
          date: new Date().toISOString(),
          by: TenantContext.current()?.username ?? 'system',
          from,
          to: dto.budget,
          reason: dto.adjustmentReason?.trim() ?? '',
        };
        row.details = {
          ...row.details,
          adjustments: [...(row.details?.adjustments ?? []), change],
        };
      }
      row.budget = dto.budget;
    }
    row.available =
      (Number(row.budget) || 0) - (Number(row.spent) || 0) - (Number(row.committed) || 0);
    return this.repo.save(row);
  }

  async remove(id: string): Promise<{ deleted: boolean }> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) return { deleted: false };
    if ((Number(row.committed) || 0) > 0) {
      throw new BadRequestException(
        'This budget has commitments from open purchase orders; close or cancel them first',
      );
    }
    await this.repo.remove(row);
    return { deleted: true };
  }

  /**
   * Aggregates budget rows for a company into the overview + department +
   * category breakdown shape the budget dashboard renders. Pure aggregation
   * over the existing procurement_budgets table (no new storage).
   */
  async getSummary(companyId: string, fiscalYear?: string): Promise<BudgetSummary> {
    const rows = await this.findAll(companyId, undefined, fiscalYear);

    const num = (v: unknown): number => Number(v) || 0;

    let totalBudget = 0;
    let totalSpent = 0;
    let totalCommitted = 0;
    let totalAvailable = 0;

    const departmentBudgets: BudgetSummary['departmentBudgets'] = [];
    const categoryBudgets: BudgetSummary['categoryBudgets'] = [];

    for (const r of rows) {
      const budget = num(r.budget);
      const spent = num(r.spent);
      const committed = num(r.committed);
      const available = num(r.available) || budget - spent - committed;

      totalBudget += budget;
      totalSpent += spent;
      totalCommitted += committed;
      totalAvailable += available;

      if ((r.budgetType || 'department') === 'category') {
        categoryBudgets.push({
          category: r.name,
          budget,
          spent,
          variance: budget - spent,
        });
      } else {
        departmentBudgets.push({
          name: r.name,
          budget,
          spent,
          committed,
          available,
        });
      }
    }

    const utilizationRate = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0;
    const savingsAchieved = Math.max(totalBudget - totalSpent - totalCommitted - totalAvailable, 0);

    return {
      overview: {
        totalBudget,
        allocated: totalBudget,
        spent: totalSpent,
        committed: totalCommitted,
        available: totalAvailable,
        utilizationRate,
        savingsAchieved,
      },
      departmentBudgets,
      categoryBudgets,
    };
  }
}
