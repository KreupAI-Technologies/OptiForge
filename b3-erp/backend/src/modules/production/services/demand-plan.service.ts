import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { DemandPlan, DemandPlanStatus } from '../entities/demand-plan.entity';
import { forecast, FitResult, MIN_HISTORY, monthLabels, StatMethod } from './forecasting';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';

const actor = () => {
  const ctx = TenantContext.current();
  return ctx?.username || ctx?.userId || 'system';
};

/** Months of history a forecast looks back over, ending the month before the plan starts. */
const HISTORY_MONTHS = 36;
/** Stock movements that count as demand (the same definition reorder planning uses). */
const DEMAND_ENTRY_TYPES = ['Material Issue', 'Sales Issue', 'Production Issue'];

@Injectable()
export class DemandPlanService {
  constructor(
    @InjectRepository(DemandPlan)
    private readonly demandPlanRepository: Repository<DemandPlan>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async create(createDto: Partial<DemandPlan>): Promise<DemandPlan> {
    if (createDto.planNumber) {
      const existing = await this.demandPlanRepository.findOne({
        where: { planNumber: createDto.planNumber },
      });
      if (existing) {
        throw new BadRequestException(`Demand Plan ${createDto.planNumber} already exists`);
      }
    }
    if (!createDto.name?.trim()) {
      throw new BadRequestException('A demand plan needs a name');
    }
    const start = createDto.startDate ? new Date(createDto.startDate) : null;
    if (!start || Number.isNaN(start.getTime())) {
      throw new BadRequestException('A demand plan needs a valid start date');
    }
    const horizon = Math.max(1, Math.min(60, Number(createDto.planningHorizonMonths) || 12));
    // End = last day of the horizon's final month.
    const end =
      createDto.endDate ??
      new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + horizon, 0));
    const planNumber =
      createDto.planNumber ||
      (await nextDocumentNumber(this.demandPlanRepository, 'planNumber', {
        format: (n) => `DP-${new Date().getFullYear()}-${String(n).padStart(4, '0')}`,
      }));

    const plan = this.demandPlanRepository.create({
      ...createDto,
      planNumber,
      planningHorizonMonths: horizon,
      endDate: end,
      status: createDto.status ?? 'draft',
      createdBy: createDto.createdBy || actor(),
    });
    return this.demandPlanRepository.save(plan);
  }

  async findAll(filters?: {
    companyId?: string;
    status?: DemandPlanStatus;
    productId?: string;
  }): Promise<DemandPlan[]> {
    const query = this.demandPlanRepository.createQueryBuilder('plan');

    if (filters?.companyId) {
      query.andWhere('plan.companyId = :companyId', { companyId: filters.companyId });
    }

    if (filters?.status) {
      query.andWhere('plan.status = :status', { status: filters.status });
    }

    if (filters?.productId) {
      query.andWhere('plan.productId = :productId', { productId: filters.productId });
    }

    query.orderBy('plan.createdAt', 'DESC');
    return query.getMany();
  }

  async findOne(id: string): Promise<DemandPlan> {
    const plan = await this.demandPlanRepository.findOne({ where: { id } });
    if (!plan) {
      throw new NotFoundException(`Demand Plan with ID ${id} not found`);
    }
    return plan;
  }

  async update(id: string, updateDto: Partial<DemandPlan>): Promise<DemandPlan> {
    const plan = await this.findOne(id);
    Object.assign(plan, updateDto);
    return this.demandPlanRepository.save(plan);
  }

  async remove(id: string): Promise<void> {
    const plan = await this.findOne(id);
    if (plan.status !== 'draft') {
      throw new BadRequestException('Only draft demand plans can be deleted');
    }
    await this.demandPlanRepository.remove(plan);
  }

  /**
   * Forecasts each item on the plan from its real monthly demand (posted or
   * submitted material, sales and production issues) using the plan's method.
   *
   * This used to return the planner's own quantities with ±10% random noise
   * and a random confidence. Now: history comes from stock entries over the
   * 36 months before the plan starts, the forecast covers the plan's horizon,
   * bounds come from the in-sample error at the plan's confidence level, and
   * the in-sample accuracy (MAPE, bias, RMSE) is saved on the plan. An item
   * with too little history for the method is reported, not invented.
   * `manual` plans keep the planner's quantities.
   */
  async runForecast(id: string): Promise<any> {
    const plan = await this.findOne(id);
    const items = uniqueItems(plan.demandItems ?? []);
    if (!items.length) {
      throw new BadRequestException('The demand plan has no items to forecast');
    }
    const horizon = Math.max(1, Math.min(60, Number(plan.planningHorizonMonths) || 12));
    const start = new Date(plan.startDate);
    if (Number.isNaN(start.getTime())) {
      throw new BadRequestException('The demand plan has no valid start date');
    }
    const labels = monthLabels(start, horizon);

    if (plan.forecastMethod === 'manual') {
      return {
        planId: plan.id,
        forecastMethod: plan.forecastMethod,
        horizonMonths: horizon,
        items: items.map((i) => ({
          itemId: i.itemId,
          itemCode: i.itemCode,
          itemName: i.itemName,
          forecastResults: (plan.demandItems ?? [])
            .filter((d) => d.itemId === i.itemId)
            .map((d) => ({ period: d.period, forecast: Number(d.forecastQuantity) || 0 })),
        })),
        forecastResults: [],
        note: "Manual plan: quantities are the planner's own.",
      };
    }

    const method = plan.forecastMethod as StatMethod;
    if (!(method in MIN_HISTORY)) {
      throw new BadRequestException(`Unknown forecast method ${plan.forecastMethod}`);
    }
    const histories = await this.monthlyDemand(
      items.map((i) => i.itemId),
      start,
    );

    const results = items.map((i) => {
      const history = trimLeadingZeros(histories.get(i.itemId) ?? []);
      let fit: FitResult | null = null;
      let error: string | null = null;
      try {
        fit = forecast(method, history, labels, Number(plan.confidenceLevel) || 95);
      } catch (e) {
        error = (e as Error).message;
      }
      return {
        itemId: i.itemId,
        itemCode: i.itemCode,
        itemName: i.itemName,
        historyMonths: history.length,
        forecastResults: fit?.points ?? [],
        totalForecast: fit ? round(fit.points.reduce((a, p) => a + p.forecast, 0)) : null,
        accuracy: fit?.accuracy ?? null,
        seasonalFactors: fit?.seasonalFactors ?? null,
        error,
      };
    });

    // Save the accuracy of this run on the plan, one row per item.
    const runPeriod = labels[0];
    plan.forecastAccuracy = results
      .filter((r) => r.accuracy)
      .map((r) => ({
        period: `${runPeriod} ${r.itemCode}`,
        mape: r.accuracy!.mape ?? 0,
        bias: r.accuracy!.bias,
        rmse: r.accuracy!.rmse,
      }));
    const seasonal = results.find((r) => r.seasonalFactors);
    if (seasonal?.seasonalFactors) {
      plan.seasonalFactors = seasonal.seasonalFactors.map((factor, m) => ({
        period: String(m + 1).padStart(2, '0'),
        factor,
      }));
    }
    await this.demandPlanRepository.save(plan);

    // Plan-level series: the item forecasts summed per period.
    const forecastResults = labels.map((period, k) => {
      const pts = results.map((r) => r.forecastResults[k]).filter(Boolean);
      return {
        period,
        forecastedDemand: round(pts.reduce((a, p) => a + p.forecast, 0)),
        lowerBound: round(pts.reduce((a, p) => a + p.lowerBound, 0)),
        upperBound: round(pts.reduce((a, p) => a + p.upperBound, 0)),
      };
    });

    return {
      planId: plan.id,
      forecastMethod: plan.forecastMethod,
      horizonMonths: horizon,
      confidenceLevel: Number(plan.confidenceLevel) || 95,
      forecastResults,
      items: results,
    };
  }

  /** Monthly demand per item for the HISTORY_MONTHS before `before`, oldest first, zero-filled. */
  private async monthlyDemand(itemIds: string[], before: Date): Promise<Map<string, number[]>> {
    const from = new Date(
      Date.UTC(before.getUTCFullYear(), before.getUTCMonth() - HISTORY_MONTHS, 1),
    );
    const to = new Date(Date.UTC(before.getUTCFullYear(), before.getUTCMonth(), 1));
    const rows: Array<{ itemId: string; month: string; qty: string }> = await this.dataSource.query(
      `SELECT l."itemId"::text AS "itemId",
              to_char(date_trunc('month', e."postingDate"), 'YYYY-MM') AS month,
              SUM(COALESCE(l."stockQuantity", l.quantity)) AS qty
         FROM stock_entry_lines l
         JOIN stock_entries e ON e.id = l."stockEntryId"
        WHERE l."itemId"::text = ANY($1)
          AND e."entryType"::text = ANY($2)
          AND e.status::text IN ('Submitted', 'Posted')
          AND e."postingDate" >= $3 AND e."postingDate" < $4
        GROUP BY 1, 2`,
      [itemIds, DEMAND_ENTRY_TYPES, from, to],
    );
    const labels = monthLabels(from, HISTORY_MONTHS);
    const out = new Map<string, number[]>();
    for (const id of itemIds) {
      out.set(
        id,
        labels.map(() => 0),
      );
    }
    for (const r of rows) {
      const k = labels.indexOf(r.month);
      if (k >= 0) {
        out.get(r.itemId)![k] += Number(r.qty) || 0;
      }
    }
    return out;
  }
}

function uniqueItems(rows: NonNullable<DemandPlan['demandItems']>) {
  const seen = new Map<string, { itemId: string; itemCode: string; itemName: string }>();
  for (const r of rows) {
    if (r?.itemId && !seen.has(r.itemId)) {
      seen.set(r.itemId, { itemId: r.itemId, itemCode: r.itemCode, itemName: r.itemName });
    }
  }
  return [...seen.values()];
}

/** History starts at the item's first month with demand, so a new item isn't a run of zeros. */
function trimLeadingZeros(series: number[]): number[] {
  const first = series.findIndex((v) => v > 0);
  return first < 0 ? [] : series.slice(first);
}

function round(v: number): number {
  return Math.round(v * 100) / 100;
}
