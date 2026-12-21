import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { nextPurchaseRequisitionNumber } from '../../../common/numbering';
import { Item, ItemStatus } from '../../core/entities/item.entity';
import {
  PRPriority,
  PRStatus,
  PRType,
  PurchaseRequisition,
} from '../../procurement/entities/purchase-requisition.entity';

export type ReorderMethod = 'eoq' | 'min_max' | 'fixed_period' | 'demand_based';
export type ReorderStatus = 'suggested' | 'approved' | 'ordered' | 'received' | 'cancelled';

export interface InventoryItem {
  id: string;
  itemCode: string;
  itemName: string;
  category: string;
  unit: string;
  currentStock: number;
  reservedStock: number;
  availableStock: number;
  reorderPoint: number;
  minimumStock: number;
  maximumStock: number;
  safetyStock: number;
  leadTimeDays: number;
  unitCost: number;
  orderingCost: number;
  holdingCostPercent: number;
  annualDemand: number;
  /** Std deviation of monthly issues / mean monthly issues, last 12 months. */
  demandVariability: number | null;
  reorderQuantity: number;
  minimumOrderQuantity: number;
  reorderMethod: ReorderMethod;
  lastReorderDate?: string;
  preferredVendorId?: string;
  preferredVendorName?: string;
}

export interface ReorderSuggestion {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  currentStock: number;
  reorderPoint: number;
  suggestedQuantity: number;
  eoqQuantity?: number;
  minimumOrderQuantity?: number;
  unitCost: number;
  totalCost: number;
  vendorId?: string;
  vendorName?: string;
  leadTimeDays: number;
  expectedDeliveryDate: string;
  status: ReorderStatus;
  priority: 'low' | 'medium' | 'high' | 'critical';
  reason: string;
  createdAt: string;
  approvedAt?: string;
  approvedBy?: string;
  purchaseRequisitionId?: string;
  category?: string;
  uom?: string;
  minimumStock?: number;
  maximumStock?: number;
}

export type SuggestionPriority = ReorderSuggestion['priority'];

export interface RaiseRequisitionOptions {
  requester?: { id?: string; username?: string };
  quantity?: number;
  priority?: SuggestionPriority;
  requiredBy?: string;
  notes?: string;
}

export interface EOQCalculation {
  itemId: string;
  annualDemand: number;
  orderingCost: number;
  holdingCostPerUnit: number;
  eoq: number | null;
  numberOfOrders: number | null;
  totalOrderingCost: number;
  totalHoldingCost: number;
  totalCost: number;
  reorderPoint: number;
}

export interface StockAnalysis {
  itemId: string;
  itemCode: string;
  itemName: string;
  currentStock: number;
  daysOfStock: number;
  stockoutRisk: 'low' | 'medium' | 'high' | 'critical';
  turnoverRatio: number;
  averageDailyDemand: number;
  demandVariability: number | null;
  suggestedSafetyStock: number | null;
}

@Injectable()
export class ReorderManagementService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
  ) {}

  // ---- data ---------------------------------------------------------------

  /**
   * Stock-managed, active items from the item master, with on-hand and
   * reserved stock summed over stock_balances and demand taken from posted
   * issue entries (material, sales, production) in the last 365 days.
   * (This used to be a fixed list of eight invented items.)
   */
  private async loadItems(itemId?: string): Promise<InventoryItem[]> {
    const qb = this.dataSource
      .getRepository(Item)
      .createQueryBuilder('i')
      .leftJoin(
        (sq) =>
          sq
            .select('sb."itemId"', 'itemId')
            .addSelect('SUM(sb."availableQuantity")', 'available')
            .addSelect('SUM(sb."reservedQuantity")', 'reserved')
            .from('stock_balances', 'sb')
            .groupBy('sb."itemId"'),
        'bal',
        'bal."itemId"::text = i.id::text',
      )
      .leftJoin(
        (sq) =>
          sq
            .select('m."itemId"', 'itemId')
            .addSelect('SUM(m.qty)', 'annual')
            // Mean and spread over all 12 months of the window, months with
            // no issues counting as zero (AVG/STDDEV over the issue months
            // alone would call a once-a-year item perfectly steady).
            .addSelect('SUM(m.qty) / 12.0', 'mean')
            .addSelect(
              'SQRT(GREATEST(SUM(m.qty * m.qty) / 12.0 - POWER(SUM(m.qty) / 12.0, 2), 0))',
              'sd',
            )
            .from(
              `(SELECT l."itemId", date_trunc('month', e."postingDate") AS month, SUM(l.quantity) AS qty
                  FROM stock_entry_lines l
                  JOIN stock_entries e ON e.id = l."stockEntryId"
                 WHERE e."entryType" IN ('Material Issue', 'Sales Issue', 'Production Issue')
                   AND e.status IN ('Submitted', 'Posted')
                   AND e."postingDate" >= (CURRENT_DATE - INTERVAL '365 days')
                 GROUP BY 1, 2)`,
              'm',
            )
            .groupBy('m."itemId"'),
        'dem',
        'dem."itemId"::text = i.id::text',
      )
      .select([
        'i.id AS id',
        'i."itemCode" AS "itemCode"',
        'i."itemName" AS "itemName"',
        'i.category AS category',
        'i."baseUOM" AS unit',
        'i."reorderLevel" AS "reorderLevel"',
        'i."reorderQuantity" AS "reorderQuantity"',
        'i."minimumOrderQuantity" AS "minimumOrderQuantity"',
        'i."maximumStock" AS "maximumStock"',
        'i."safetyStock" AS "safetyStock"',
        'i."leadTimeDays" AS "leadTimeDays"',
        `COALESCE(NULLIF(i."averageCost", 0), NULLIF(i."lastPurchasePrice", 0), i."standardCost", 0) AS "unitCost"`,
        'COALESCE(bal.available, 0) AS available',
        'COALESCE(bal.reserved, 0) AS reserved',
        'COALESCE(dem.annual, 0) AS annual',
        'dem.mean AS mean',
        'dem.sd AS sd',
      ])
      .where('i.status = :status', { status: ItemStatus.ACTIVE })
      .andWhere('i."maintainStock" = true');
    if (itemId) {
      qb.andWhere('i.id = :itemId', { itemId });
    }

    const rows: any[] = await qb.getRawMany();
    return rows.map((r) => {
      const num = (v: unknown) => Number(v) || 0;
      const available = num(r.available);
      const reserved = num(r.reserved);
      const mean = r.mean === null ? null : num(r.mean);
      const maximumStock = num(r.maximumStock);
      const annualDemand = num(r.annual);
      return {
        id: r.id,
        itemCode: r.itemCode,
        itemName: r.itemName,
        category: r.category || 'Uncategorised',
        unit: r.unit || '',
        currentStock: available,
        reservedStock: reserved,
        availableStock: Math.max(0, available - reserved),
        reorderPoint: num(r.reorderLevel),
        minimumStock: num(r.safetyStock),
        maximumStock,
        safetyStock: num(r.safetyStock),
        leadTimeDays: num(r.leadTimeDays),
        unitCost: num(r.unitCost),
        orderingCost: this.orderingCost,
        holdingCostPercent: this.holdingCostPercent,
        annualDemand,
        demandVariability: mean ? Math.round((num(r.sd) / mean) * 100) / 100 : null,
        reorderQuantity: num(r.reorderQuantity),
        minimumOrderQuantity: num(r.minimumOrderQuantity),
        reorderMethod: maximumStock > 0 ? 'min_max' : annualDemand > 0 ? 'eoq' : 'fixed_period',
      } as InventoryItem;
    });
  }

  private async loadItem(itemId: string): Promise<InventoryItem> {
    const [item] = await this.loadItems(itemId);
    if (!item) {
      throw new NotFoundException(`Item ${itemId} not found or not stock-managed`);
    }
    return item;
  }

  /** Cost of placing one order (currency units), for EOQ. Configurable. */
  private get orderingCost(): number {
    return Number(this.config.get('REORDER_ORDERING_COST', 1000)) || 1000;
  }

  /** Annual holding cost as % of unit cost, for EOQ. Configurable. */
  private get holdingCostPercent(): number {
    return Number(this.config.get('REORDER_HOLDING_COST_PERCENT', 20)) || 20;
  }

  // ---- calculations -------------------------------------------------------

  async calculateEOQ(itemId: string): Promise<EOQCalculation> {
    return this.eoqFor(await this.loadItem(itemId));
  }

  private eoqFor(item: InventoryItem): EOQCalculation {
    const D = item.annualDemand;
    const S = item.orderingCost;
    const H = item.unitCost * (item.holdingCostPercent / 100);
    const dailyDemand = D / 365;
    const reorderPoint = Math.ceil(dailyDemand * item.leadTimeDays + item.safetyStock);

    // EOQ needs demand history and a unit cost; without them say so.
    if (D <= 0 || H <= 0) {
      return {
        itemId: item.id,
        annualDemand: D,
        orderingCost: S,
        holdingCostPerUnit: H,
        eoq: null,
        numberOfOrders: null,
        totalOrderingCost: 0,
        totalHoldingCost: 0,
        totalCost: 0,
        reorderPoint,
      };
    }
    const eoq = Math.ceil(Math.sqrt((2 * D * S) / H));
    const numberOfOrders = D / eoq;
    const totalOrderingCost = numberOfOrders * S;
    const totalHoldingCost = (eoq / 2) * H;
    return {
      itemId: item.id,
      annualDemand: D,
      orderingCost: S,
      holdingCostPerUnit: H,
      eoq,
      numberOfOrders: Math.round(numberOfOrders * 10) / 10,
      totalOrderingCost: Math.round(totalOrderingCost),
      totalHoldingCost: Math.round(totalHoldingCost),
      totalCost: Math.round(totalOrderingCost + totalHoldingCost),
      reorderPoint,
    };
  }

  /** Items at or below their reorder level. Suggestion id = item id. */
  async generateReorderSuggestions(): Promise<ReorderSuggestion[]> {
    const items = await this.loadItems();
    return items
      .filter((i) => i.reorderPoint > 0 && i.availableStock <= i.reorderPoint)
      .map((i) => this.suggestionFor(i))
      .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
  }

  private suggestionFor(item: InventoryItem, quantity?: number): ReorderSuggestion {
    const eoq = this.eoqFor(item).eoq;
    const qty = quantity ?? this.calculateSuggestedQuantity(item, eoq);
    const priority = this.calculatePriority(item);
    return {
      id: item.id,
      itemId: item.id,
      itemCode: item.itemCode,
      itemName: item.itemName,
      currentStock: item.availableStock,
      reorderPoint: item.reorderPoint,
      suggestedQuantity: qty,
      eoqQuantity: eoq ?? undefined,
      minimumOrderQuantity: item.minimumOrderQuantity || undefined,
      unitCost: item.unitCost,
      totalCost: Math.round(qty * item.unitCost * 100) / 100,
      leadTimeDays: item.leadTimeDays,
      expectedDeliveryDate: this.calculateExpectedDelivery(item.leadTimeDays),
      status: 'suggested',
      priority,
      reason: this.getReorderReason(item, priority),
      createdAt: new Date().toISOString(),
      vendorId: item.preferredVendorId,
      vendorName: item.preferredVendorName,
      category: item.category,
      uom: item.unit,
      minimumStock: item.minimumStock,
      maximumStock: item.maximumStock,
    };
  }

  /**
   * Confirms the quantity for a suggestion. Nothing is stored here: the
   * purchase requisition created next is the record of the decision.
   */
  async approveSuggestion(
    suggestionId: string,
    approvedBy: string,
    quantity?: number,
  ): Promise<ReorderSuggestion> {
    const item = await this.loadItem(suggestionId);
    if (quantity !== undefined && !(Number(quantity) > 0)) {
      throw new BadRequestException('Quantity must be greater than zero');
    }
    return {
      ...this.suggestionFor(item, quantity === undefined ? undefined : Number(quantity)),
      status: 'approved',
      approvedAt: new Date().toISOString(),
      approvedBy,
    };
  }

  /**
   * Open replenishment requisitions (draft, submitted or approved), one entry
   * per item line, so screens can show which low items are already on order.
   */
  async openReplenishmentLines(): Promise<
    Array<{ itemId: string; prId: string; prNumber: string; status: string; quantity: number }>
  > {
    const prs = await this.dataSource
      .getRepository(PurchaseRequisition)
      .createQueryBuilder('pr')
      .where('pr.status IN (:...open)', {
        open: [PRStatus.DRAFT, PRStatus.SUBMITTED, PRStatus.APPROVED],
      })
      .andWhere(`pr.purpose LIKE 'Replenishment:%'`)
      .orderBy('pr.createdAt', 'DESC')
      .take(1000)
      .getMany();
    return prs.flatMap((pr) =>
      (pr.items ?? []).map((line) => ({
        itemId: line.itemId,
        prId: pr.id,
        prNumber: pr.prNumber,
        status: pr.status,
        quantity: Number(line.quantity) || 0,
      })),
    );
  }

  /** Creates a real draft purchase requisition for the item. */
  async createPurchaseRequisition(
    suggestionId: string,
    requester?: { id?: string; username?: string },
    quantity?: number,
  ): Promise<string> {
    return (await this.raiseRequisition(suggestionId, { requester, quantity })).prId;
  }

  /**
   * A draft replenishment requisition for an item, or the one already open
   * for it (created = false). Idempotent per item: a retried call (lost
   * response, double click, the low-stock event and the schedule together)
   * returns the open requisition instead of ordering the quantity again.
   */
  async raiseRequisition(
    itemId: string,
    opts: RaiseRequisitionOptions = {},
  ): Promise<{
    prId: string;
    prNumber: string;
    created: boolean;
    quantity: number;
    totalCost: number;
  }> {
    const item = await this.loadItem(itemId);
    const { quantity, requester } = opts;
    if (quantity !== undefined && !(Number(quantity) > 0)) {
      throw new BadRequestException('Quantity must be greater than zero');
    }
    const s = this.suggestionFor(item, quantity === undefined ? undefined : Number(quantity));
    if (!(s.suggestedQuantity > 0)) {
      throw new BadRequestException('Nothing to order for this item');
    }
    const priority = opts.priority ?? s.priority;
    const requiredBy = opts.requiredBy || s.expectedDeliveryDate;
    const reason = opts.notes?.trim() || s.reason;
    const today = new Date().toISOString().substring(0, 10);
    return this.dataSource.transaction(async (m) => {
      // The item row lock serialises concurrent calls for the same item.
      await m
        .getRepository(Item)
        .createQueryBuilder('i')
        .setLock('pessimistic_write')
        .where('i.id = :id', { id: item.id })
        .getOne();
      const open = await m
        .getRepository(PurchaseRequisition)
        .createQueryBuilder('pr')
        .where('pr.status IN (:...open)', {
          open: [PRStatus.DRAFT, PRStatus.SUBMITTED, PRStatus.APPROVED],
        })
        .andWhere(`pr.purpose LIKE 'Replenishment:%'`)
        .andWhere('pr.items::jsonb @> :line::jsonb', {
          line: JSON.stringify([{ itemId: item.id }]),
        })
        .getOne();
      if (open) {
        const line = (open.items ?? []).find((l: any) => l.itemId === item.id) as any;
        return {
          prId: open.id,
          prNumber: open.prNumber,
          created: false,
          quantity: Number(line?.quantity) || 0,
          totalCost: Number(line?.estimatedTotal) || 0,
        };
      }
      const prNumber = await nextPurchaseRequisitionNumber(m);
      const pr = await m.save(
        m.create(PurchaseRequisition, {
          prNumber,
          prDate: today,
          requiredByDate: requiredBy,
          status: PRStatus.DRAFT,
          priority: PR_PRIORITY[priority],
          prType: priority === 'critical' ? PRType.EMERGENCY : PRType.STANDARD,
          requesterId: requester?.id ?? 'system',
          requesterName: requester?.username ?? 'Reorder management',
          items: [
            {
              lineNumber: 1,
              itemId: item.id,
              itemCode: item.itemCode,
              itemName: item.itemName,
              description: item.itemName,
              uom: item.unit,
              quantity: s.suggestedQuantity,
              estimatedUnitPrice: item.unitCost,
              estimatedTotal: s.totalCost,
              requiredDate: requiredBy,
              specification: '',
              accountCode: '',
              notes: reason,
            },
          ],
          totalAmount: s.totalCost,
          purpose: `Replenishment: ${reason}`,
        } as any),
      );
      return {
        prId: (pr as PurchaseRequisition).id,
        prNumber,
        created: true,
        quantity: s.suggestedQuantity,
        totalCost: s.totalCost,
      };
    });
  }

  async getStockAnalysis(): Promise<StockAnalysis[]> {
    const items = await this.loadItems();
    const z = 1.65; // 95% service level
    return items
      .map((item) => {
        const avgDailyDemand = item.annualDemand / 365;
        const daysOfStock = avgDailyDemand > 0 ? item.availableStock / avgDailyDemand : 999;
        const stockValue = item.currentStock * item.unitCost;
        const turnoverRatio = stockValue > 0 ? (item.annualDemand * item.unitCost) / stockValue : 0;
        let stockoutRisk: StockAnalysis['stockoutRisk'];
        if (avgDailyDemand <= 0) {
          stockoutRisk = 'low';
        } else if (daysOfStock <= item.leadTimeDays) {
          stockoutRisk = 'critical';
        } else if (daysOfStock <= item.leadTimeDays * 1.5) {
          stockoutRisk = 'high';
        } else if (daysOfStock <= item.leadTimeDays * 2) {
          stockoutRisk = 'medium';
        } else {
          stockoutRisk = 'low';
        }
        const suggestedSafetyStock =
          item.demandVariability === null
            ? null
            : Math.ceil(z * item.demandVariability * avgDailyDemand * Math.sqrt(item.leadTimeDays));
        return {
          itemId: item.id,
          itemCode: item.itemCode,
          itemName: item.itemName,
          currentStock: item.currentStock,
          daysOfStock: Math.round(daysOfStock),
          stockoutRisk,
          turnoverRatio: Math.round(turnoverRatio * 10) / 10,
          averageDailyDemand: Math.round(avgDailyDemand * 10) / 10,
          demandVariability: item.demandVariability,
          suggestedSafetyStock,
        };
      })
      .sort((a, b) => PRIORITY_ORDER[a.stockoutRisk] - PRIORITY_ORDER[b.stockoutRisk]);
  }

  async getReorderReport(): Promise<{
    itemsBelowReorderPoint: number;
    totalReorderValue: number;
    byPriority: Record<string, number>;
    byCategory: Record<string, { count: number; value: number }>;
    pendingSuggestions: ReorderSuggestion[];
  }> {
    const items = new Map((await this.loadItems()).map((i) => [i.id, i]));
    const pendingSuggestions = [...items.values()]
      .filter((i) => i.reorderPoint > 0 && i.availableStock <= i.reorderPoint)
      .map((i) => this.suggestionFor(i));
    const byPriority: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    const byCategory: Record<string, { count: number; value: number }> = {};
    let totalValue = 0;
    for (const s of pendingSuggestions) {
      byPriority[s.priority]++;
      totalValue += s.totalCost;
      const cat = items.get(s.itemId)?.category ?? 'Uncategorised';
      byCategory[cat] ??= { count: 0, value: 0 };
      byCategory[cat].count++;
      byCategory[cat].value += s.totalCost;
    }
    return {
      itemsBelowReorderPoint: pendingSuggestions.length,
      totalReorderValue: Math.round(totalValue * 100) / 100,
      byPriority,
      byCategory,
      pendingSuggestions,
    };
  }

  /** Writes reorder settings to the item master. */
  async updateReorderParameters(
    itemId: string,
    params: Partial<{
      reorderPoint: number;
      minimumStock: number;
      maximumStock: number;
      safetyStock: number;
      reorderQuantity: number;
      leadTimeDays: number;
    }>,
  ): Promise<InventoryItem> {
    const changes: Partial<Item> = {};
    const nonNegative = (name: string, v: unknown) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0) {
        throw new BadRequestException(`${name} must be a number >= 0`);
      }
      return n;
    };
    if (params.reorderPoint !== undefined) {
      changes.reorderLevel = nonNegative('reorderPoint', params.reorderPoint);
    }
    if (params.maximumStock !== undefined) {
      changes.maximumStock = nonNegative('maximumStock', params.maximumStock);
    }
    // The item master has one floor value; minimumStock and safetyStock both set it.
    const floor = params.safetyStock ?? params.minimumStock;
    if (floor !== undefined) {
      changes.safetyStock = nonNegative('safetyStock', floor);
    }
    if (params.reorderQuantity !== undefined) {
      changes.reorderQuantity = nonNegative('reorderQuantity', params.reorderQuantity);
    }
    if (params.leadTimeDays !== undefined) {
      changes.leadTimeDays = Math.round(nonNegative('leadTimeDays', params.leadTimeDays));
    }
    await this.loadItem(itemId);
    if (Object.keys(changes).length) {
      await this.dataSource.getRepository(Item).update(itemId, changes);
    }
    return this.loadItem(itemId);
  }

  async optimizeReorderParameters(itemId: string): Promise<{
    current: Partial<InventoryItem>;
    suggested: Partial<InventoryItem> | null;
    costSavings: number | null;
    basis: string;
  }> {
    const item = await this.loadItem(itemId);
    const current = {
      reorderPoint: item.reorderPoint,
      safetyStock: item.safetyStock,
      minimumStock: item.minimumStock,
      maximumStock: item.maximumStock,
    };
    const eoq = this.eoqFor(item).eoq;
    if (eoq === null || item.demandVariability === null) {
      return {
        current,
        suggested: null,
        costSavings: null,
        basis:
          'Not enough issue history in the last 12 months (or no unit cost) to suggest values.',
      };
    }
    const avgDailyDemand = item.annualDemand / 365;
    const safety = Math.ceil(
      1.65 * item.demandVariability * avgDailyDemand * Math.sqrt(item.leadTimeDays),
    );
    const reorderPoint = Math.ceil(avgDailyDemand * item.leadTimeDays + safety);
    const H = item.unitCost * (item.holdingCostPercent / 100);
    const costSavings = Math.max(0, (item.currentStock / 2) * H - (eoq / 2) * H);
    return {
      current,
      suggested: {
        reorderPoint,
        safetyStock: safety,
        minimumStock: safety,
        maximumStock: reorderPoint + eoq,
      },
      costSavings: Math.round(costSavings),
      basis: `Last 12 months of issues (${item.annualDemand} ${item.unit}), 95% service level, ordering cost ${item.orderingCost}, holding ${item.holdingCostPercent}%/year.`,
    };
  }

  // ---- helpers ------------------------------------------------------------

  private calculateSuggestedQuantity(item: InventoryItem, eoq: number | null): number {
    let qty: number;
    switch (item.reorderMethod) {
      case 'min_max':
        qty = item.maximumStock - item.availableStock;
        break;
      case 'eoq':
        qty = eoq ?? item.reorderQuantity;
        break;
      default:
        // No demand history and no max level: use the item's reorder quantity,
        // or bring stock back to twice the reorder level.
        qty = item.reorderQuantity || item.reorderPoint * 2 - item.availableStock;
    }
    qty = Math.max(qty, item.minimumOrderQuantity || 0);
    return Math.max(0, Math.ceil(qty));
  }

  private calculatePriority(item: InventoryItem): ReorderSuggestion['priority'] {
    if (item.reorderPoint <= 0) {
      return 'low';
    }
    const stockRatio = item.availableStock / item.reorderPoint;
    if (stockRatio <= 0.25) {
      return 'critical';
    }
    if (stockRatio <= 0.5) {
      return 'high';
    }
    if (stockRatio <= 0.75) {
      return 'medium';
    }
    return 'low';
  }

  private getReorderReason(item: InventoryItem, priority: string): string {
    if (priority === 'critical') {
      return `Stock critically low (${item.availableStock} units). Immediate reorder required.`;
    }
    if (item.availableStock <= item.safetyStock) {
      return `Stock at safety level. Risk of stockout within ${item.leadTimeDays} days.`;
    }
    return `Stock below reorder point of ${item.reorderPoint} units.`;
  }

  private calculateExpectedDelivery(leadTimeDays: number): string {
    const date = new Date();
    date.setDate(date.getDate() + leadTimeDays);
    return date.toISOString().split('T')[0];
  }
}

const PRIORITY_ORDER: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

const PR_PRIORITY: Record<ReorderSuggestion['priority'], PRPriority> = {
  critical: PRPriority.URGENT,
  high: PRPriority.HIGH,
  medium: PRPriority.MEDIUM,
  low: PRPriority.LOW,
};
