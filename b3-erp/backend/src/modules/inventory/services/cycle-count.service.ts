import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { nextDocumentNumber, nextSequentialNumber } from '../../../common/numbering';
import { adjustmentTotals } from './stock-adjustment.service';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import {
  CycleCountPlan,
  CycleCountStatus,
  CycleCountItem,
} from '../entities/cycle-count-plan.entity';
import {
  StockAdjustment,
  StockAdjustmentLine,
  AdjustmentType,
  AdjustmentStatus,
} from '../entities/stock-adjustment.entity';
import { StockBalance } from '../entities/stock-balance.entity';

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

@Injectable()
export class CycleCountService {
  constructor(
    @InjectRepository(CycleCountPlan)
    private readonly planRepository: Repository<CycleCountPlan>,
    @InjectRepository(StockBalance)
    private readonly stockBalanceRepository: Repository<StockBalance>,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * List cycle count plans with derived progress/variance/accuracy metrics.
   * Read-only aggregation over the existing plan + items tables.
   */
  async findAll(filters?: {
    status?: string;
    search?: string;
    warehouseId?: string;
  }): Promise<any[]> {
    const plans = await this.planRepository.find({
      relations: ['items'],
      order: { scheduledDate: 'DESC' },
    });

    let mapped = plans.map((p) => this.toSummary(p));

    if (filters?.status && filters.status !== 'all') {
      mapped = mapped.filter((c) => c.status === filters.status);
    }
    if (filters?.warehouseId) {
      mapped = mapped.filter((c) => c.warehouseId === filters.warehouseId);
    }
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      mapped = mapped.filter(
        (c) =>
          (c.countNumber || '').toLowerCase().includes(q) ||
          (c.warehouse || '').toLowerCase().includes(q) ||
          (c.zone || '').toLowerCase().includes(q),
      );
    }
    return mapped;
  }

  /**
   * Fetch a single plan (with items) in the same summary shape.
   */
  async findOne(id: string): Promise<any> {
    const plan = await this.planRepository.findOne({
      where: { id },
      relations: ['items'],
    });
    if (!plan) {
      throw new NotFoundException('Plan not found');
    }
    const summary = this.toSummary(plan);
    summary.items = (plan.items || []).map((i) => ({
      id: i.id,
      itemId: i.itemId,
      itemCode: i.itemCode,
      itemName: i.itemName,
      systemQuantity: Number(i.systemQuantity),
      actualQuantity: i.actualQuantity != null ? Number(i.actualQuantity) : null,
      isCounted: i.isCounted,
      countedAt: i.countedAt,
      remarks: i.remarks,
    }));
    return summary;
  }

  /**
   * Map a plan + its items into the flat summary the UI dashboard consumes.
   */
  private toSummary(p: CycleCountPlan): any {
    const items = p.items || [];
    const itemsToCount = items.length;
    const itemsCounted = items.filter((i) => i.isCounted).length;
    const variancesFound = items.filter(
      (i) => i.isCounted && Number(i.actualQuantity) !== Number(i.systemQuantity),
    ).length;

    // Accuracy = counted items with no variance / counted items (percentage).
    const accurateCounted = items.filter(
      (i) => i.isCounted && Number(i.actualQuantity) === Number(i.systemQuantity),
    ).length;
    const accuracy =
      itemsCounted > 0 ? Math.round((accurateCounted / itemsCounted) * 1000) / 10 : 0;

    const statusMap: Record<string, string> = {
      [CycleCountStatus.SCHEDULED]: 'scheduled',
      [CycleCountStatus.IN_PROGRESS]: 'in-progress',
      [CycleCountStatus.COMPLETED]: p.adjustmentId ? 'reconciled' : 'completed',
      [CycleCountStatus.CANCELLED]: 'scheduled',
    };

    return {
      id: p.id,
      countNumber: p.planNumber,
      title: p.title,
      warehouse: p.warehouseName || '',
      warehouseId: p.warehouseId || null,
      zone: (Array.isArray(p.itemGroups) && p.itemGroups[0]) || '',
      countType: p.abcClass ? 'ABC' : 'Full',
      scheduledDate: p.scheduledDate,
      assignedTo: p.assignedTo || '',
      itemsToCount,
      itemsCounted,
      variancesFound,
      status: statusMap[p.status] || 'scheduled',
      accuracy,
    };
  }

  /**
   * Generate a cycle count plan based on warehouse and ABC classification.
   */
  async generatePlan(data: any): Promise<CycleCountPlan> {
    return await this.dataSource.transaction(async (manager) => {
      const planNumber = await nextSequentialNumber(manager, CycleCountPlan, 'planNumber', {
        prefix: `CCP-${new Date().getFullYear()}-`,
        width: 5,
      });

      const plan = manager.create(CycleCountPlan, {
        ...data,
        planNumber,
        status: CycleCountStatus.SCHEDULED,
      });

      const savedPlan = await manager.save(plan);

      // Fetch items matching criteria
      const query = manager
        .createQueryBuilder(StockBalance, 'balance')
        .where('balance.warehouseId = :warehouseId', { warehouseId: data.warehouseId });

      if (data.abcClass) {
        query.andWhere('balance.abcClassification = :abc', { abc: data.abcClass });
      }

      const balances = await query.getMany();

      const items = balances.map((b, index) =>
        manager.create(CycleCountItem, {
          planId: savedPlan.id,
          itemId: b.itemId,
          itemCode: b.itemCode,
          itemName: b.itemName,
          systemQuantity: b.availableQuantity,
          isCounted: false,
        }),
      );

      await manager.save(CycleCountItem, items);

      return savedPlan;
    });
  }

  /**
   * Start the counting process.
   */
  async startCounting(id: string): Promise<CycleCountPlan> {
    const plan = await this.planRepository.findOne({ where: { id } });
    if (!plan) {
      throw new NotFoundException('Plan not found');
    }

    plan.status = CycleCountStatus.IN_PROGRESS;
    return await this.planRepository.save(plan);
  }

  /**
   * Persist recorded physical counts without completing/reconciling the plan.
   * Marks counted items and keeps the plan In Progress so counting can resume.
   */
  async saveCounts(
    id: string,
    results: { itemId: string; actualQty: number }[],
  ): Promise<CycleCountPlan> {
    return await this.dataSource.transaction(async (manager) => {
      const plan = await manager.findOne(CycleCountPlan, {
        where: { id },
        relations: ['items'],
      });
      if (!plan) {
        throw new NotFoundException('Plan not found');
      }

      for (const item of plan.items) {
        const result = results.find((r) => r.itemId === item.itemId);
        if (result) {
          item.actualQuantity = result.actualQty;
          item.isCounted = true;
          item.countedAt = new Date();
        }
      }
      await manager.save(CycleCountItem, plan.items);

      if (plan.status === CycleCountStatus.SCHEDULED) {
        plan.status = CycleCountStatus.IN_PROGRESS;
        await manager.save(CycleCountPlan, plan);
      }
      return plan;
    });
  }

  /**
   * Record count results and reconcile.
   */
  async completeAndReconcile(
    id: string,
    results: { itemId: string; actualQty: number }[],
  ): Promise<CycleCountPlan> {
    return await this.dataSource.transaction(async (manager) => {
      const plan = await manager.findOne(CycleCountPlan, {
        where: { id },
        relations: ['items'],
      });
      if (!plan) {
        throw new NotFoundException('Plan not found');
      }
      if (plan.status === CycleCountStatus.COMPLETED) {
        throw new BadRequestException(`Cycle count ${plan.planNumber} is already completed`);
      }

      // Update item counts
      for (const item of plan.items) {
        const result = results.find((r) => r.itemId === item.itemId);
        if (result) {
          item.actualQuantity = result.actualQty;
          item.isCounted = true;
          item.countedAt = new Date();
        }
      }
      await manager.save(CycleCountItem, plan.items);

      // Counted items whose physical count differs from the system become a
      // Cycle Count adjustment, submitted for approval; approving and posting
      // it moves the stock (StockAdjustmentService.post).
      const discrepancies = plan.items.filter(
        (i) => i.isCounted && Number(i.actualQuantity) !== Number(i.systemQuantity),
      );

      if (discrepancies.length > 0 && !plan.adjustmentId) {
        const balances = await manager.find(StockBalance, {
          where: {
            warehouseId: plan.warehouseId || '',
            itemId: In(discrepancies.map((d) => d.itemId)),
          },
        });
        const rate = new Map(balances.map((b) => [b.itemId, Number(b.valuationRate) || 0]));
        const lines = discrepancies.map((i, index) => {
          const system = Number(i.systemQuantity);
          const physical = Number(i.actualQuantity);
          const qty = physical - system;
          const r = rate.get(i.itemId) ?? 0;
          const balance = balances.find((b) => b.itemId === i.itemId);
          return {
            lineNumber: index + 1,
            itemId: i.itemId,
            itemCode: i.itemCode,
            itemName: i.itemName,
            uom: balance?.uom || 'Nos',
            systemQuantity: system,
            physicalQuantity: physical,
            adjustmentQuantity: qty,
            valuationRate: r,
            adjustmentValue: round2(qty * r),
            systemValue: round2(system * r),
            physicalValue: round2(physical * r),
            variancePercentage: system > 0 ? round2((qty / system) * 100) : 0,
            countedAt: i.countedAt,
          };
        });

        const adjustmentNumber = await nextDocumentNumber(
          manager,
          StockAdjustment,
          'adjustmentNumber',
          { format: (n) => `ADJ-${new Date().getFullYear()}-${String(n).padStart(6, '0')}` },
        );
        const savedAdj = await manager.save(
          StockAdjustment,
          manager.create(StockAdjustment, {
            adjustmentNumber,
            adjustmentType: AdjustmentType.CYCLE_COUNT,
            status: AdjustmentStatus.SUBMITTED,
            adjustmentDate: new Date(),
            warehouseId: plan.warehouseId || '',
            warehouseName: plan.warehouseName || plan.warehouseId || '',
            referenceType: 'Cycle Count Plan',
            referenceId: plan.id,
            referenceNumber: plan.planNumber,
            isCycleCount: true,
            countDate: new Date(),
            createdBy: TenantContext.current()?.userId,
            reason: `Cycle count ${plan.planNumber} variance`,
            ...adjustmentTotals(lines),
          } as any),
        );
        await manager.save(
          StockAdjustmentLine,
          lines.map((l) =>
            manager.create(StockAdjustmentLine, { ...l, stockAdjustmentId: savedAdj.id } as any),
          ),
        );
        plan.adjustmentId = savedAdj.id;
      }

      plan.status = CycleCountStatus.COMPLETED;
      return await manager.save(CycleCountPlan, plan);
    });
  }
}
