import { Injectable, NotFoundException } from '@nestjs/common';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateStockBalanceDto, UpdateStockBalanceDto, StockBalanceResponseDto } from '../dto';
import { EventBusService } from '../../workflow/services/event-bus.service';
import { StockEntryType } from '../entities/stock-entry.entity';
import { itemStockAnalytics, ledgerMoves, LedgerEntryInput, stockLedger } from './stock-ledger';
import {
  abcAnalysis,
  agingBuckets,
  belowReorder,
  valuationByCategory,
  type BalanceRow,
} from './stock-analytics';

@Injectable()
export class StockBalanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
  ) {}

  async create(createDto: CreateStockBalanceDto): Promise<StockBalanceResponseDto> {
    const totalQuantity = Number(createDto.availableQuantity);
    const balance = await this.prisma.stockBalance.create({
      data: {
        ...createDto,
        availableQuantity: totalQuantity,
        totalQuantity: totalQuantity,
        freeQuantity: totalQuantity,
        reservedQuantity: 0,
        stockValue: totalQuantity * (createDto.valuationRate || 0),
        lastUpdatedTime: new Date(),
      } as any,
    });

    return this.mapToResponseDto(balance);
  }

  async findAll(filters?: any): Promise<StockBalanceResponseDto[]> {
    const where: any = {};

    if (filters?.itemId) {
      where.itemId = filters.itemId;
    }

    if (filters?.warehouseId) {
      where.warehouseId = filters.warehouseId;
    }

    if (filters?.locationId) {
      where.locationId = filters.locationId;
    }

    const balances = await this.prisma.stockBalance.findMany({
      where,
      orderBy: { itemCode: 'asc' },
    });
    return balances.map((b) => this.mapToResponseDto(b));
  }

  async getRealTimeBalance(itemId: string, warehouseId: string): Promise<any> {
    const balances = await this.prisma.stockBalance.findMany({
      where: { itemId, warehouseId },
    });

    const totalAvailable = balances.reduce((sum, b) => sum + Number(b.availableQuantity), 0);
    const totalReserved = balances.reduce((sum, b) => sum + Number(b.reservedQuantity), 0);
    const totalFree = balances.reduce((sum, b) => sum + Number(b.freeQuantity), 0);

    return {
      itemId,
      warehouseId,
      totalAvailable,
      totalReserved,
      totalFree,
      locations: balances.map((b) => ({
        locationId: b.locationId,
        locationName: b.locationName,
        available: b.availableQuantity,
        reserved: b.reservedQuantity,
        free: b.freeQuantity,
      })),
    };
  }

  async getAgingReport(warehouseId?: string): Promise<any> {
    const balances = await this.prisma.stockBalance.findMany({
      where: warehouseId ? { warehouseId } : {},
    });
    return {
      reportDate: new Date(),
      warehouseId,
      agingBuckets: agingBuckets(balances as BalanceRow[]),
    };
  }

  async getABCAnalysis(warehouseId?: string): Promise<any> {
    const balances = await this.prisma.stockBalance.findMany({
      where: warehouseId ? { warehouseId } : {},
    });
    return { reportDate: new Date(), warehouseId, ...abcAnalysis(balances as BalanceRow[]) };
  }

  async getValuationReport(warehouseId?: string, asOfDate?: string): Promise<any> {
    const balances = await this.prisma.stockBalance.findMany({
      where: warehouseId ? { warehouseId } : {},
    });
    const totalValue = balances.reduce(
      (sum: number, b: any) => sum + (Number(b.stockValue) || 0),
      0,
    );
    return {
      reportDate: asOfDate || new Date(),
      warehouseId,
      totalValue,
      itemCount: new Set(balances.map((b: any) => b.itemId)).size,
      byCategory: valuationByCategory(balances as BalanceRow[]),
    };
  }

  /**
   * Items at or below their reorder level. A balance row with its own level is
   * judged on its own; every other item on its total stock against the level in
   * the item master, so an item with no stock at all is listed too.
   */
  async getReorderAnalysis(warehouseId?: string): Promise<any> {
    const own = await this.prisma.stockBalance.findMany({
      where: { reorderLevel: { gt: 0 }, ...(warehouseId ? { warehouseId } : {}) },
    });
    const byMaster = await this.stockAgainstItemMaster(warehouseId);
    const withOwnLevel = new Set(own.map((b) => b.itemId));
    const items = belowReorder([
      ...(own as BalanceRow[]),
      ...byMaster.filter((r) => !withOwnLevel.has(r.itemId as string)),
    ]);
    return {
      reportDate: new Date(),
      asOf: new Date(),
      warehouseId,
      itemCount: items.length,
      itemsBelowReorder: items,
    };
  }

  /** Total stock per stocked item with the levels of its master record. */
  private async stockAgainstItemMaster(warehouseId?: string): Promise<BalanceRow[]> {
    const companyId = TenantContext.companyId() ?? null;
    const warehouse = warehouseId ?? null;
    return this.prisma.$queryRaw<BalanceRow[]>`
      SELECT i.id::text AS "itemId", i."itemCode", i."itemName", i."baseUOM" AS uom,
             COALESCE(sum(b."availableQuantity"), 0) AS "availableQuantity",
             i."reorderLevel", i."reorderQuantity"
      FROM items i
      LEFT JOIN stock_balances b
        ON b."itemId" = i.id::text AND b."companyId" IS NOT DISTINCT FROM i."companyId"
       AND (${warehouse}::text IS NULL OR b."warehouseId" = ${warehouse}::text)
      WHERE i."companyId" IS NOT DISTINCT FROM ${companyId}
        AND i.status::text = 'Active' AND i."maintainStock" AND i."reorderLevel" > 0
      GROUP BY i.id
      HAVING ${warehouse}::text IS NULL OR count(b.id) > 0
      ORDER BY i."itemCode"
    `;
  }

  async findOne(id: string): Promise<StockBalanceResponseDto> {
    const balance = await this.prisma.stockBalance.findUnique({
      where: { id },
    });

    if (!balance) {
      throw new NotFoundException(`Stock balance with ID ${id} not found`);
    }

    return this.mapToResponseDto(balance);
  }

  /**
   * One balance row with its ledger (posted stock entries for the item in that
   * warehouse), the item's other balance rows and movement analytics.
   */
  async insights(id: string) {
    const balance = await this.prisma.stockBalance.findUnique({ where: { id } });
    if (!balance) {
      throw new NotFoundException(`Stock balance with ID ${id} not found`);
    }
    const [entries, locations] = await Promise.all([
      this.prisma.stockEntry.findMany({
        where: { isPosted: true, lines: { some: { itemId: balance.itemId } } },
        include: { lines: true },
      }),
      this.prisma.stockBalance.findMany({
        where: { itemId: balance.itemId },
        orderBy: { totalQuantity: 'desc' },
      }),
    ]);
    const ledgerInput = entries.map((e) => ({
      ...e,
      entryType: (StockEntryType as Record<string, string>)[e.entryType] ?? e.entryType,
    })) as unknown as LedgerEntryInput[];
    const scope = { itemId: balance.itemId, warehouseId: balance.warehouseId };
    const moves = ledgerMoves(ledgerInput, scope);
    const ledger = stockLedger(ledgerInput, scope);
    return {
      balance: this.mapToResponseDto(balance),
      ledger: { summary: ledger.summary, rows: ledger.entries.slice(-100).reverse() },
      locations: locations.map((l) => ({
        id: l.id,
        warehouseId: l.warehouseId,
        warehouseName: l.warehouseName,
        locationName: l.locationName,
        batchNumber: l.batchNumber,
        quantity: Number(l.totalQuantity),
        available: Number(l.availableQuantity),
        lastCycleCountDate: l.lastCycleCountDate,
        current: l.id === balance.id,
      })),
      analytics: itemStockAnalytics(
        moves,
        {
          quantity: Number(balance.totalQuantity),
          reorderLevel: balance.reorderLevel === null ? null : Number(balance.reorderLevel),
          valuationRate: Number(balance.valuationRate),
        },
        new Date(),
        ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
      ),
    };
  }

  async update(id: string, updateDto: UpdateStockBalanceDto): Promise<StockBalanceResponseDto> {
    const updated = await this.prisma.stockBalance.update({
      where: { id },
      data: {
        ...updateDto,
        lastUpdatedTime: new Date(),
      } as any,
    });

    // Check if stock is below reorder level and emit event
    await this.checkAndEmitStockEvents(updated);

    return this.mapToResponseDto(updated);
  }

  /**
   * Check stock levels and emit appropriate events
   */
  private async checkAndEmitStockEvents(balance: any): Promise<void> {
    const availableQty = Number(balance.availableQuantity);
    const reorderLevel = Number(balance.reorderLevel || 0);

    // Emit STOCK_OUT event if stock is zero
    if (availableQty <= 0) {
      await this.eventBus.emitStockOut({
        itemId: balance.itemId,
        itemCode: balance.itemCode,
        itemName: balance.itemName,
        warehouseId: balance.warehouseId,
        warehouseName: balance.warehouseName || '',
        locationId: balance.locationId,
        quantity: availableQty,
        unit: balance.uom,
        currentStock: availableQty,
        reorderLevel,
        userId: 'system',
      });
    }
    // Emit STOCK_LOW event if below reorder level
    else if (reorderLevel > 0 && availableQty <= reorderLevel) {
      await this.eventBus.emitStockLow({
        itemId: balance.itemId,
        itemCode: balance.itemCode,
        itemName: balance.itemName,
        warehouseId: balance.warehouseId,
        warehouseName: balance.warehouseName || '',
        locationId: balance.locationId,
        quantity: availableQty,
        unit: balance.uom,
        currentStock: availableQty,
        reorderLevel,
        userId: 'system',
      });
    }
  }

  /**
   * Adjust stock balance and emit events
   */
  async adjustBalance(
    itemId: string,
    warehouseId: string,
    quantityChange: number,
    adjustedBy: string,
    reason?: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // Pessimistic Locking with Raw SQL
      const balances: any[] = await tx.$queryRaw`
        SELECT * FROM "stock_balances" 
        WHERE "itemId" = ${itemId} AND "warehouseId" = ${warehouseId}
          AND "companyId" IS NOT DISTINCT FROM ${TenantContext.companyId() ?? null}
        FOR UPDATE
      `;

      if (balances.length > 0) {
        const balance = balances[0];
        const newAvailable = Number(balance.availableQuantity) + quantityChange;
        const newTotal = Number(balance.totalQuantity) + quantityChange;
        const newFree = Number(balance.freeQuantity) + quantityChange;

        const updated = await tx.stockBalance.update({
          where: { id: balance.id },
          data: {
            availableQuantity: newAvailable,
            totalQuantity: newTotal,
            freeQuantity: newFree,
            lastUpdatedTime: new Date(),
            updatedBy: adjustedBy,
          },
        });

        await this.checkAndEmitStockEvents(updated);
      }
    });
  }

  /**
   * Reserve stock for a specific requirement
   */
  async reserveStock(
    itemId: string,
    warehouseId: string,
    quantity: number,
    userId: string,
  ): Promise<{ success: boolean; shortage: number }> {
    return await this.prisma.$transaction(async (tx) => {
      // Pessimistic Locking
      const balances: any[] = await tx.$queryRaw`
        SELECT * FROM "stock_balances" 
        WHERE "itemId" = ${itemId} AND "warehouseId" = ${warehouseId}
          AND "companyId" IS NOT DISTINCT FROM ${TenantContext.companyId() ?? null}
        FOR UPDATE
      `;

      if (balances.length === 0) {
        return { success: false, shortage: quantity };
      }

      const balance = balances[0];
      const freeQty = Number(balance.freeQuantity);

      if (freeQty < quantity) {
        const shortage = quantity - freeQty;
        // Reserve what is available
        if (freeQty > 0) {
          await tx.stockBalance.update({
            where: { id: balance.id },
            data: {
              reservedQuantity: Number(balance.reservedQuantity) + freeQty,
              freeQuantity: 0,
              lastUpdatedTime: new Date(),
              updatedBy: userId,
            },
          });
        }
        return { success: false, shortage };
      }

      await tx.stockBalance.update({
        where: { id: balance.id },
        data: {
          reservedQuantity: Number(balance.reservedQuantity) + quantity,
          freeQuantity: Number(balance.freeQuantity) - quantity,
          lastUpdatedTime: new Date(),
          updatedBy: userId,
        },
      });

      return { success: true, shortage: 0 };
    });
  }

  /**
   * Release reserved stock
   */
  async releaseStock(itemId: string, warehouseId: string, quantity: number): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // Pessimistic Locking
      const balances: any[] = await tx.$queryRaw`
        SELECT * FROM "stock_balances" 
        WHERE "itemId" = ${itemId} AND "warehouseId" = ${warehouseId}
          AND "companyId" IS NOT DISTINCT FROM ${TenantContext.companyId() ?? null}
        FOR UPDATE
      `;

      if (balances.length > 0) {
        const balance = balances[0];
        const releaseQty = Math.min(Number(balance.reservedQuantity), quantity);

        await tx.stockBalance.update({
          where: { id: balance.id },
          data: {
            reservedQuantity: Number(balance.reservedQuantity) - releaseQty,
            freeQuantity: Number(balance.freeQuantity) + releaseQty,
            lastUpdatedTime: new Date(),
          },
        });
      }
    });
  }

  async remove(id: string): Promise<void> {
    await this.prisma.stockBalance.delete({
      where: { id },
    });
  }

  private mapToResponseDto(balance: any): StockBalanceResponseDto {
    return {
      ...balance,
    } as StockBalanceResponseDto;
  }
}
