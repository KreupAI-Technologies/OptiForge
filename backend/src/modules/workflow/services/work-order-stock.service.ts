import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PrismaService } from '../../prisma/prisma.service';
import { StockEntryService } from '../../inventory/services/stock-entry.service';
import { StockBalanceService } from '../../inventory/services/stock-balance.service';
import { StockEntryType } from '../../inventory/entities/stock-entry.entity';
import { WorkOrder } from '../../production/entities/work-order.entity';
import { WorkOrderItem, WorkOrderItemType } from '../../production/entities/work-order-item.entity';
import { BOM } from '../../production/entities/bom.entity';
import { BOMItem } from '../../production/entities/bom-item.entity';
import { Item } from '../../core/entities/item.entity';
import { EventBusService } from './event-bus.service';
import { NotificationService } from './notification.service';
import {
  finishedGoodsRate,
  goodQuantity,
  IssueLine,
  linesFromBom,
  pendingIssues,
} from './work-order-stock';

/** stock_entries.referenceType for movements made for a work order. */
export const WORK_ORDER_REF = 'Work Order';

interface Reservation {
  itemId: string;
  warehouseId: string;
  quantity: number;
}

const errorText = (e: unknown) => (e as { message?: string })?.message ?? String(e);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const today = () => new Date().toISOString().slice(0, 10);

/**
 * The stock a work order moves, from its own component lines and
 * warehouses: components reserved when it is created, issued when it is
 * released, finished goods received (at the issued material cost) when it
 * is completed. These used to post entries for an invented item "FG-CODE"
 * into a warehouse "WH-MAIN", issue entries with no lines, and release
 * reservations nobody had made.
 */
@Injectable()
export class WorkOrderStockService {
  private readonly logger = new Logger(WorkOrderStockService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly prisma: PrismaService,
    private readonly stockEntries: StockEntryService,
    private readonly balances: StockBalanceService,
    private readonly eventBus: EventBusService,
    private readonly notifications: NotificationService,
  ) {}

  private async load(
    workOrderId: string,
  ): Promise<{ wo: WorkOrder; items: WorkOrderItem[] } | null> {
    const wo = await this.dataSource
      .getRepository(WorkOrder)
      .findOne({ where: { id: workOrderId } });
    if (!wo) return null;
    const repo = this.dataSource.getRepository(WorkOrderItem);
    let items = await repo.find({ where: { workOrderId }, order: { sequenceNumber: 'ASC' } });
    if (!items.length && wo.bomId) {
      // Component lines are copied from the BOM the first time stock moves.
      const bom = await this.dataSource.getRepository(BOM).findOne({ where: { id: wo.bomId } });
      const bomLines = bom
        ? await this.dataSource.getRepository(BOMItem).find({ where: { bomId: bom.id } })
        : [];
      const lines = linesFromBom(bom?.quantity ?? 1, bomLines as any, wo.plannedQuantity);
      if (lines.length) {
        await repo.save(
          lines.map((l) =>
            repo.create({ ...l, workOrderId, itemType: WorkOrderItemType.REQUIRED }),
          ),
        );
        items = await repo.find({ where: { workOrderId }, order: { sequenceNumber: 'ASC' } });
      }
    }
    return { wo, items };
  }

  private reservations(wo: WorkOrder): Reservation[] {
    const r = (wo.customFields as Record<string, unknown> | null)?.materialReservations;
    return Array.isArray(r) ? (r as Reservation[]) : [];
  }

  private async saveReservations(wo: WorkOrder, list: Reservation[]): Promise<void> {
    const customFields = { ...(wo.customFields ?? {}), materialReservations: list };
    await this.dataSource.getRepository(WorkOrder).update({ id: wo.id }, { customFields });
    wo.customFields = customFields;
  }

  private async alert(wo: WorkOrder, title: string, message: string): Promise<void> {
    for (const team of ['production_planning', 'warehouse']) {
      await this.notifications
        .notifyTeam(team, { title, message, priority: 'high', data: { workOrderId: wo.id } })
        .catch(() => undefined);
    }
  }

  /** Holds the components' free stock for the order; what could not be held is reported as a shortage. */
  async reserve(
    workOrderId: string,
    userId: string,
  ): Promise<{
    reserved: Reservation[];
    shortages: Array<{ itemId: string; itemCode: string; shortage: number }>;
  }> {
    const loaded = await this.load(workOrderId);
    if (!loaded) return { reserved: [], shortages: [] };
    const { wo, items } = loaded;
    if (this.reservations(wo).length) return { reserved: this.reservations(wo), shortages: [] };
    const { issue } = pendingIssues(items, wo.sourceWarehouseId);
    if (!issue.length) return { reserved: [], shortages: [] };

    const reserved: Reservation[] = [];
    const shortages: Array<{ itemId: string; itemCode: string; shortage: number }> = [];
    for (const line of issue) {
      const r = await this.balances.reserveStock(
        line.itemId,
        line.warehouseId,
        line.quantity,
        userId,
      );
      const held = Math.max(line.quantity - r.shortage, 0);
      if (held > 0)
        reserved.push({ itemId: line.itemId, warehouseId: line.warehouseId, quantity: held });
      if (!r.success)
        shortages.push({ itemId: line.itemId, itemCode: line.itemCode, shortage: r.shortage });
    }
    await this.saveReservations(wo, reserved);

    if (shortages.length) {
      await this.eventBus.emitReservationShortage({
        workOrderId: wo.id,
        workOrderNumber: wo.workOrderNumber,
        shortages,
        userId,
      } as any);
    } else {
      await this.eventBus.emitStockReserved({
        workOrderId: wo.id,
        workOrderNumber: wo.workOrderNumber,
        reservationId: `WO-${wo.workOrderNumber}`,
        items: reserved,
        userId,
      } as any);
    }
    return { reserved, shortages };
  }

  /** Returns held stock to free (part of a line, or all of the order's holds). */
  private async release(wo: WorkOrder, issued?: IssueLine[]): Promise<void> {
    const left: Reservation[] = [];
    for (const r of this.reservations(wo)) {
      const used = issued
        ? issued
            .filter((l) => l.itemId === r.itemId && l.warehouseId === r.warehouseId)
            .reduce((s, l) => s + l.quantity, 0)
        : r.quantity;
      const release = Math.min(r.quantity, used);
      if (release > 0) await this.balances.releaseStock(r.itemId, r.warehouseId, release);
      if (r.quantity - release > 0) left.push({ ...r, quantity: r.quantity - release });
    }
    await this.saveReservations(wo, left);
  }

  /** Issues what each component line still needs, one Production Issue per warehouse. */
  async issue(
    workOrderId: string,
    userId: string,
  ): Promise<{ posted: string[]; failed: string[] }> {
    const loaded = await this.load(workOrderId);
    if (!loaded) return { posted: [], failed: [] };
    const { wo, items } = loaded;
    const { issue, noWarehouse } = pendingIssues(items, wo.sourceWarehouseId);
    const posted: string[] = [];
    const failed: string[] = [];
    if (noWarehouse.length) {
      failed.push(...noWarehouse);
      await this.alert(
        wo,
        'Materials not issued',
        `Work Order ${wo.workOrderNumber}: no warehouse for ${noWarehouse.join(', ')}. Set the source warehouse and issue them manually.`,
      );
    }

    const byWarehouse = new Map<string, IssueLine[]>();
    for (const l of issue)
      byWarehouse.set(l.warehouseId, [...(byWarehouse.get(l.warehouseId) ?? []), l]);
    for (const [warehouseId, lines] of byWarehouse) {
      // Held stock is not free to issue: release this order's holds first.
      await this.release(wo, lines);
      let entryId: string | undefined;
      try {
        const entry = await this.stockEntries.create({
          entryType: StockEntryType.PRODUCTION_ISSUE,
          postingDate: today(),
          referenceType: WORK_ORDER_REF,
          referenceId: wo.id,
          referenceNumber: wo.workOrderNumber,
          fromWarehouseId: warehouseId,
          remarks: `Components for Work Order ${wo.workOrderNumber}`,
          createdBy: userId,
          lines: lines.map((l, i) => ({
            lineNumber: i + 1,
            itemId: l.itemId,
            itemCode: l.itemCode,
            itemName: l.itemName,
            quantity: l.quantity,
            uom: l.uom,
          })),
        } as any);
        entryId = entry.id;
        await this.stockEntries.submit(entry.id);
        await this.stockEntries.post(entry.id);
        const repo = this.dataSource.getRepository(WorkOrderItem);
        for (const l of lines) {
          const item = items.find((i) => i.id === l.workOrderItemId)!;
          const issuedQuantity = Number(item.issuedQuantity || 0) + l.quantity;
          await repo.update(
            { id: item.id },
            {
              issuedQuantity,
              pendingQuantity: Math.max(Number(item.requiredQuantity) - issuedQuantity, 0),
              isMaterialIssued: issuedQuantity >= Number(item.requiredQuantity),
              issuedAt: new Date(),
              issuedBy: userId,
              materialIssueId: entry.entryNumber,
            },
          );
        }
        posted.push(entry.entryNumber);
      } catch (e) {
        if (entryId) await this.stockEntries.cancel(entryId).catch(() => undefined);
        failed.push(...lines.map((l) => l.itemCode));
        await this.alert(
          wo,
          'Materials not issued',
          `Work Order ${wo.workOrderNumber}: components could not be issued (${errorText(e)}). Issue them manually once stock is there.`,
        );
      }
    }
    return { posted, failed };
  }

  /** Receives the good output into the finished-goods warehouse, once per order. */
  async receive(
    workOrderId: string,
    userId: string,
  ): Promise<{ entryNumber?: string; skipped?: string }> {
    const loaded = await this.load(workOrderId);
    if (!loaded) return { skipped: 'work order not found' };
    const { wo } = loaded;
    const done = await this.prisma.stockEntry.findFirst({
      where: {
        referenceType: WORK_ORDER_REF,
        referenceId: wo.id,
        entryType: 'PRODUCTION_RECEIPT' as any,
        status: { not: 'CANCELLED' as any },
      },
    });
    if (done) return { skipped: `already received in ${done.entryNumber}` };
    // Holds left over (components never issued) go back to free stock.
    if (this.reservations(wo).length) await this.release(wo);
    const quantity = goodQuantity(wo);
    if (quantity <= 0) return { skipped: 'no good quantity' };
    if (!wo.targetWarehouseId) {
      await this.alert(
        wo,
        'Finished goods not received',
        `Work Order ${wo.workOrderNumber} is complete but has no finished-goods warehouse. Receive ${quantity} ${wo.uom} of ${wo.itemCode} manually.`,
      );
      return { skipped: 'no finished-goods warehouse' };
    }
    const issues = await this.prisma.stockEntry.findMany({
      where: {
        referenceType: WORK_ORDER_REF,
        referenceId: wo.id,
        entryType: 'PRODUCTION_ISSUE' as any,
        isPosted: true,
      },
      // Line amounts carry the rate the stock left at; the header total is the draft's.
      select: { lines: { select: { amount: true } } },
    });
    const issuedValue = issues.reduce(
      (s, e) => s + e.lines.reduce((t, l) => t + Number(l.amount || 0), 0),
      0,
    );
    const item = UUID.test(wo.itemId ?? '')
      ? await this.dataSource
          .getRepository(Item)
          .findOne({ where: { id: wo.itemId } })
          .catch(() => null)
      : null;
    const { rate, basis } = finishedGoodsRate(
      issuedValue,
      quantity,
      Number(item?.standardCost) || 0,
    );

    let entryId: string | undefined;
    try {
      const entry = await this.stockEntries.create({
        entryType: StockEntryType.PRODUCTION_RECEIPT,
        postingDate: today(),
        referenceType: WORK_ORDER_REF,
        referenceId: wo.id,
        referenceNumber: wo.workOrderNumber,
        toWarehouseId: wo.targetWarehouseId,
        remarks: `Output of Work Order ${wo.workOrderNumber} (cost basis: ${basis})`,
        createdBy: userId,
        lines: [
          {
            lineNumber: 1,
            itemId: wo.itemId,
            itemCode: wo.itemCode,
            itemName: wo.itemName,
            quantity,
            uom: wo.uom,
            rate,
          },
        ],
      } as any);
      entryId = entry.id;
      await this.stockEntries.submit(entry.id);
      await this.stockEntries.post(entry.id);
      return { entryNumber: entry.entryNumber };
    } catch (e) {
      if (entryId) await this.stockEntries.cancel(entryId).catch(() => undefined);
      await this.alert(
        wo,
        'Finished goods not received',
        `Work Order ${wo.workOrderNumber}: the receipt failed (${errorText(e)}). Receive ${quantity} ${wo.uom} of ${wo.itemCode} manually.`,
      );
      return { skipped: errorText(e) };
    }
  }
}
