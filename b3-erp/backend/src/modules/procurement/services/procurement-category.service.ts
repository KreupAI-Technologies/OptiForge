import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProcurementCategory } from '../entities/procurement-category.entity';
import { POStatus, PurchaseOrder } from '../entities/purchase-order.entity';
import { SavingsInitiative } from '../entities/savings-initiative.entity';
import { SourcingStrategy } from '../entities/sourcing-strategy.entity';
import { categoryOverview } from './category-insights';
import {
  AssignCategorySuppliersDto,
  SetCategoryBudgetDto,
} from '../dto/procurement-category.dto';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Purchase orders that commit spend (approved onwards, not cancelled). */
const COMMITTED_PO_STATUSES: POStatus[] = [
  POStatus.APPROVED,
  POStatus.IN_PROGRESS,
  POStatus.PARTIALLY_RECEIVED,
  POStatus.FULLY_RECEIVED,
  POStatus.CLOSED,
];

export interface CategoryAnalytics {
  category: ProcurementCategory;
  budgetUtilizationPct: number;
  savingsAchievementPct: number;
  /** Committed purchase-order spend with the assigned suppliers, this calendar year. */
  supplierSpendYtd: number;
  purchaseOrderCount: number;
  supplierSpend: Array<{
    vendorId: string;
    vendorName: string;
    role: string;
    allocationPct: number | null;
    spend: number;
    orders: number;
    sharePct: number;
  }>;
  savingsInitiatives: Array<{
    id: string;
    title: string;
    status: string;
    targetSavings: number;
    actualSavings: number;
  }>;
  sourcingStrategies: Array<{
    id: string;
    name: string;
    strategyType: string;
    status: string;
    progress: number;
  }>;
}

@Injectable()
export class ProcurementCategoryService {
  constructor(
    @InjectRepository(ProcurementCategory)
    private categoryRepository: Repository<ProcurementCategory>,
    @InjectRepository(PurchaseOrder)
    private purchaseOrders: Repository<PurchaseOrder>,
    @InjectRepository(SavingsInitiative)
    private savingsInitiatives: Repository<SavingsInitiative>,
    @InjectRepository(SourcingStrategy)
    private sourcingStrategies: Repository<SourcingStrategy>,
  ) {}

  async create(
    companyId: string,
    data: Partial<ProcurementCategory>,
  ): Promise<ProcurementCategory> {
    const entity = this.categoryRepository.create({ ...data, companyId });
    return this.categoryRepository.save(entity);
  }

  async findAll(
    companyId: string,
    filters?: { priority?: string; status?: string },
  ): Promise<ProcurementCategory[]> {
    const query = this.categoryRepository
      .createQueryBuilder('category')
      .where('category.companyId = :companyId', { companyId })
      .orderBy('category.name', 'ASC');

    if (filters?.priority) {
      query.andWhere('category.priority = :priority', {
        priority: filters.priority,
      });
    }
    if (filters?.status) {
      query.andWhere('category.status = :status', { status: filters.status });
    }
    return query.getMany();
  }

  /** Live spend, budget use and savings for every category (see category-insights.ts). */
  async overview(companyId: string, now: Date = new Date()) {
    const categories = await this.findAll(companyId);
    const vendorIds = Array.from(
      new Set(categories.flatMap((c) => (c.supplierAssignments ?? []).map((a) => a.vendorId))),
    );
    const [orders, initiatives] = await Promise.all([
      vendorIds.length
        ? this.purchaseOrders
            .createQueryBuilder('po')
            .select(['po.vendorId', 'po.totalAmount', 'po.exchangeRate', 'po.status', 'po.poDate'])
            .where('po.companyId = :companyId', { companyId })
            .andWhere('po.vendorId IN (:...vendorIds)', { vendorIds })
            .andWhere('po.status IN (:...statuses)', { statuses: COMMITTED_PO_STATUSES })
            .getMany()
        : Promise.resolve([]),
      this.savingsInitiatives.find({ where: { companyId } }),
    ]);
    return categoryOverview(categories, orders, initiatives, now, MONTHS);
  }

  async findOne(companyId: string, id: string): Promise<ProcurementCategory> {
    const entity = await this.categoryRepository.findOne({
      where: { id, companyId },
    });
    if (!entity) {
      throw new NotFoundException(`Category with ID ${id} not found`);
    }
    return entity;
  }

  async update(
    companyId: string,
    id: string,
    data: Partial<ProcurementCategory>,
  ): Promise<ProcurementCategory> {
    const entity = await this.findOne(companyId, id);
    Object.assign(entity, data);
    return this.categoryRepository.save(entity);
  }

  async delete(companyId: string, id: string): Promise<void> {
    const entity = await this.findOne(companyId, id);
    await this.categoryRepository.remove(entity);
  }

  /**
   * Replaces the category's supplier assignments. At most one primary
   * supplier, no vendor twice, and allocations may not exceed 100%.
   */
  async assignSuppliers(
    companyId: string,
    id: string,
    dto: AssignCategorySuppliersDto,
  ): Promise<ProcurementCategory> {
    const entity = await this.findOne(companyId, id);
    const ids = dto.suppliers.map((s) => s.vendorId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('A supplier can be assigned only once');
    }
    if (dto.suppliers.filter((s) => s.role === 'primary').length > 1) {
      throw new BadRequestException('Only one primary supplier per category');
    }
    const total = dto.suppliers.reduce((sum, s) => sum + (s.allocationPct ?? 0), 0);
    if (total > 100.0001) {
      throw new BadRequestException(`Allocations add up to ${total}%, more than 100%`);
    }
    entity.supplierAssignments = dto.suppliers.map((s) => ({
      vendorId: s.vendorId,
      vendorName: s.vendorName,
      role: s.role,
      allocationPct: s.allocationPct,
    }));
    entity.suppliers = dto.suppliers.length;
    return this.categoryRepository.save(entity);
  }

  async setBudget(
    companyId: string,
    id: string,
    dto: SetCategoryBudgetDto,
  ): Promise<ProcurementCategory> {
    const entity = await this.findOne(companyId, id);
    entity.budget = dto.budget;
    if (dto.savingsTarget !== undefined) entity.savingsTarget = dto.savingsTarget;
    return this.categoryRepository.save(entity);
  }

  /**
   * Category performance from real records: committed purchase-order spend
   * with the assigned suppliers this year, plus the savings initiatives and
   * sourcing strategies filed under the category's name.
   */
  async analytics(
    companyId: string,
    id: string,
    now: Date = new Date(),
  ): Promise<CategoryAnalytics> {
    const category = await this.findOne(companyId, id);
    const assignments = category.supplierAssignments ?? [];
    const vendorIds = assignments.map((a) => a.vendorId);
    const yearStart = `${now.getUTCFullYear()}-01-01`;

    const rows: Array<{ vendorId: string; vendorName: string; spend: string; orders: string }> =
      vendorIds.length
        ? await this.purchaseOrders
            .createQueryBuilder('po')
            .select('po.vendorId', 'vendorId')
            .addSelect('MAX(po.vendorName)', 'vendorName')
            .addSelect(
              'SUM(po.totalAmount * COALESCE(NULLIF(po.exchangeRate, 0), 1))',
              'spend',
            )
            .addSelect('COUNT(*)', 'orders')
            .where('po.companyId = :companyId', { companyId })
            .andWhere('po.vendorId IN (:...vendorIds)', { vendorIds })
            .andWhere('po.status IN (:...statuses)', { statuses: COMMITTED_PO_STATUSES })
            .andWhere('po.poDate >= :yearStart', { yearStart })
            .groupBy('po.vendorId')
            .getRawMany()
        : [];
    const byVendor = new Map(rows.map((r) => [r.vendorId, r]));
    const supplierSpendYtd = rows.reduce((sum, r) => sum + Number(r.spend || 0), 0);
    const purchaseOrderCount = rows.reduce((sum, r) => sum + Number(r.orders || 0), 0);
    const round = (n: number) => Math.round(n * 100) / 100;

    const supplierSpend = assignments
      .map((a) => {
        const r = byVendor.get(a.vendorId);
        const spend = Number(r?.spend ?? 0);
        return {
          vendorId: a.vendorId,
          vendorName: a.vendorName || r?.vendorName || a.vendorId,
          role: a.role,
          allocationPct: a.allocationPct ?? null,
          spend: round(spend),
          orders: Number(r?.orders ?? 0),
          sharePct: supplierSpendYtd ? round((spend / supplierSpendYtd) * 100) : 0,
        };
      })
      .sort((a, b) => b.spend - a.spend);

    const [initiatives, strategies] = await Promise.all([
      this.savingsInitiatives.find({
        where: { companyId, category: category.name },
        order: { createdAt: 'DESC' },
        take: 50,
      }),
      this.sourcingStrategies.find({
        where: { companyId, category: category.name },
        order: { createdAt: 'DESC' },
        take: 50,
      }),
    ]);

    const budget = Number(category.budget) || 0;
    const target = Number(category.savingsTarget) || 0;
    return {
      category,
      budgetUtilizationPct: budget ? round((supplierSpendYtd / budget) * 100) : 0,
      // Achieved savings = the category's savings initiatives (not the stored column).
      savingsAchievementPct: target
        ? round(
            (initiatives
              .filter((i) => String(i.status).toLowerCase() !== 'cancelled')
              .reduce((n, i) => n + (Number(i.actualSavings) || 0), 0) /
              target) *
              100,
          )
        : 0,
      supplierSpendYtd: round(supplierSpendYtd),
      purchaseOrderCount,
      supplierSpend,
      savingsInitiatives: initiatives.map((i) => ({
        id: i.id,
        title: i.title,
        status: i.status,
        targetSavings: Number(i.targetSavings),
        actualSavings: Number(i.actualSavings),
      })),
      sourcingStrategies: strategies.map((s) => ({
        id: s.id,
        name: s.name,
        strategyType: s.strategyType,
        status: s.status,
        progress: s.progress,
      })),
    };
  }
}
