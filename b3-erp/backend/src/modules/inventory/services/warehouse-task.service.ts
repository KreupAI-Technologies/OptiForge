import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, MoreThan, Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateWarehouseTaskDto,
  ConfirmWarehouseTaskDto,
  WarehouseTaskQueryDto,
} from '../dto/warehouse-task.dto';
import { StockEntryType } from '../entities/stock-entry.entity';
import { LocationStatus, LocationType, StockLocation } from '../entities/stock-location.entity';
import {
  OPEN_TASK_STATUSES,
  WarehouseBinStock,
  WarehouseTask,
  WarehouseTaskPriority,
  WarehouseTaskStatus,
  WarehouseTaskType,
} from '../entities/warehouse-task.entity';
import {
  STOCK_MOVEMENT_POSTED_EVENT,
  StockMovementOutboxEntry,
  StockMovementOutboxStatus,
  StockMovementPostedEvent,
} from '../outbox/stock-movement-outbox.entity';
import { StockEntryService } from './stock-entry.service';

/** Location types goods are stored in (not handling areas). */
export const STORAGE_LOCATION_TYPES = [
  LocationType.BIN,
  LocationType.RACK,
  LocationType.SHELF,
  LocationType.PALLET,
  LocationType.FLOOR,
];
/** Sources whose posted receipts get putaway tasks. */
export const PUTAWAY_SOURCES = ['Goods Receipt'];
/** Reference type of the transfer entry a confirmed task posts. */
export const TASK_STOCK_REFERENCE = 'Warehouse Task';

export interface BinSuggestion {
  locationId: string;
  locationCode: string;
  zone: string | null;
  freeCapacity: number | null;
  reason: string;
}

const num = (v: unknown) => Number(v ?? 0) || 0;
const round4 = (n: number) => Math.round(n * 10_000) / 10_000;

/**
 * Putaway and pick tasks inside a warehouse (GAP-23). A goods receipt that
 * lands in stock (stock_movement_outbox -> Purchase Receipt entry) gets one
 * putaway task per line, with a suggested bin: the item's dedicated bin, a
 * bin that already holds it, free capacity in the item's zone, then any free
 * bin. Confirming a task posts a Material Transfer entry within the
 * warehouse (same rate in and out, so no ledger value) and moves the bin
 * quantities in warehouse_bin_stock and the locations' used capacity.
 */
@Injectable()
export class WarehouseTaskService {
  private readonly logger = new Logger(WarehouseTaskService.name);

  constructor(
    @InjectRepository(WarehouseTask) private readonly tasks: Repository<WarehouseTask>,
    @InjectRepository(WarehouseBinStock) private readonly binStock: Repository<WarehouseBinStock>,
    @InjectRepository(StockLocation) private readonly locations: Repository<StockLocation>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly prisma: PrismaService,
    private readonly stockEntries: StockEntryService,
  ) {}

  // ---------------------------------------------------------------- reads

  async findAll(q: WarehouseTaskQueryDto = {}): Promise<WarehouseTask[]> {
    const where: Record<string, unknown> = {};
    if (q.taskType) where.taskType = q.taskType;
    if (q.status) where.status = q.status === 'ACTIVE' ? In(OPEN_TASK_STATUSES) : q.status;
    if (q.warehouseId) where.warehouseId = q.warehouseId;
    if (q.assignedTo) where.assignedTo = q.assignedTo;
    return this.tasks.find({ where, order: { createdAt: 'DESC' }, take: 500 });
  }

  async findOne(id: string): Promise<WarehouseTask> {
    const task = await this.tasks.findOne({ where: { id } });
    if (!task) throw new NotFoundException(`Warehouse task ${id} not found`);
    return task;
  }

  /**
   * What is in stock per bin. Filter by location (one bin's contents) or item;
   * an unfiltered list is capped, so use binStockSummary for counts.
   */
  async binStockList(filters: { warehouseId?: string; locationId?: string; itemId?: string }) {
    const where: Record<string, unknown> = { quantity: MoreThan(0) };
    if (filters.warehouseId) where.warehouseId = filters.warehouseId;
    if (filters.locationId) where.locationId = filters.locationId;
    if (filters.itemId) where.itemId = filters.itemId;
    const narrowed = !!(filters.locationId || filters.itemId);
    return this.binStock.find({
      where,
      order: { updatedAt: 'DESC' },
      ...(narrowed ? {} : { take: 1000 }),
    });
  }

  /** Items and quantity held in each bin (every bin with stock, no cap). */
  async binStockSummary(warehouseId?: string) {
    const qb = this.binStock
      .createQueryBuilder('b')
      .select('b.locationId', 'locationId')
      .addSelect('COUNT(DISTINCT b.itemId)', 'items')
      .addSelect('SUM(b.quantity)', 'quantity')
      .where('b.quantity > 0')
      .groupBy('b.locationId');
    if (warehouseId) qb.andWhere('b.warehouseId = :warehouseId', { warehouseId });
    const rows: Array<{ locationId: string; items: string; quantity: string }> =
      await qb.getRawMany();
    return rows.map((r) => ({
      locationId: r.locationId,
      items: num(r.items),
      quantity: num(r.quantity),
    }));
  }

  /** The bin the system proposes for a task right now. */
  async suggestion(id: string): Promise<BinSuggestion | null> {
    const task = await this.findOne(id);
    return task.taskType === WarehouseTaskType.PICK
      ? this.suggestPickBin(this.tasks.manager, task.warehouseId, task.itemId, num(task.quantity))
      : this.suggestPutawayBin(
          this.tasks.manager,
          task.warehouseId,
          task.itemId,
          num(task.quantity),
        );
  }

  // ---------------------------------------------------------- suggestions

  private async storageContext(manager: EntityManager, warehouseId: string) {
    const locations = await manager.find(StockLocation, { where: { warehouseId } });
    const stock = await manager.find(WarehouseBinStock, { where: { warehouseId } });
    const held = new Map<string, WarehouseBinStock[]>();
    for (const s of stock.filter((r) => num(r.quantity) > 0)) {
      held.set(s.locationId, [...(held.get(s.locationId) ?? []), s]);
    }
    return { locations, held };
  }

  private freeCapacity(loc: StockLocation): number | null {
    return loc.maxCapacity == null ? null : num(loc.maxCapacity) - num(loc.currentCapacity);
  }

  /** Why the location can't take qty of the item, or null when it can. */
  private refusal(
    loc: StockLocation,
    itemId: string,
    qty: number,
    held: Map<string, WarehouseBinStock[]>,
  ): string | null {
    if (loc.status !== LocationStatus.ACTIVE) return `is ${loc.status}`;
    if (!STORAGE_LOCATION_TYPES.includes(loc.locationType)) {
      return `is a ${loc.locationType}, not a storage location`;
    }
    if (loc.isFixedLocation && loc.fixedItemId && loc.fixedItemId !== itemId) {
      return `is dedicated to ${loc.fixedItemName ?? 'another item'}`;
    }
    const others = (held.get(loc.id) ?? []).filter((s) => s.itemId !== itemId);
    if (others.length && !loc.isMixedItemAllowed) {
      return `already holds ${others[0].itemCode ?? 'another item'} and does not allow mixed items`;
    }
    const free = this.freeCapacity(loc);
    if (free != null && free < qty) return `has room for ${round4(Math.max(free, 0))} only`;
    return null;
  }

  async suggestPutawayBin(
    manager: EntityManager,
    warehouseId: string,
    itemId: string,
    qty: number,
  ): Promise<BinSuggestion | null> {
    const { locations, held } = await this.storageContext(manager, warehouseId);
    const ok = locations.filter((l) => !this.refusal(l, itemId, qty, held));
    const order = (a: StockLocation, b: StockLocation) =>
      a.putawaySequence - b.putawaySequence ||
      (this.freeCapacity(b) ?? Infinity) - (this.freeCapacity(a) ?? Infinity) ||
      a.locationCode.localeCompare(b.locationCode);
    const pick = (list: StockLocation[], reason: (l: StockLocation) => string) => {
      const l = [...list].sort(order)[0];
      return l
        ? {
            locationId: l.id,
            locationCode: l.locationCode,
            zone: l.zone ?? null,
            freeCapacity: this.freeCapacity(l),
            reason: reason(l),
          }
        : null;
    };
    const holdsItem = (l: StockLocation) => (held.get(l.id) ?? []).some((s) => s.itemId === itemId);
    const zones = new Set(
      locations
        .filter((l) => holdsItem(l) || (l.isFixedLocation && l.fixedItemId === itemId))
        .map((l) => l.zone)
        .filter((z): z is string => !!z),
    );
    return (
      pick(
        ok.filter((l) => l.isFixedLocation && l.fixedItemId === itemId),
        () => 'Dedicated bin for this item',
      ) ??
      pick(ok.filter(holdsItem), () => 'Already holds this item') ??
      pick(
        ok.filter((l) => l.zone && zones.has(l.zone)),
        (l) => `Free capacity in the item's zone (${l.zone})`,
      ) ??
      pick(ok, () => 'Free capacity in the warehouse')
    );
  }

  async suggestPickBin(
    manager: EntityManager,
    warehouseId: string,
    itemId: string,
    qty: number,
  ): Promise<BinSuggestion | null> {
    const { locations, held } = await this.storageContext(manager, warehouseId);
    const qtyIn = (l: StockLocation) =>
      num((held.get(l.id) ?? []).find((s) => s.itemId === itemId)?.quantity);
    const l = locations
      .filter((x) => x.status === LocationStatus.ACTIVE && qtyIn(x) >= qty)
      .sort((a, b) => a.pickingSequence - b.pickingSequence || qtyIn(a) - qtyIn(b))[0];
    return l
      ? {
          locationId: l.id,
          locationCode: l.locationCode,
          zone: l.zone ?? null,
          freeCapacity: this.freeCapacity(l),
          reason: `Holds ${round4(qtyIn(l))}`,
        }
      : null;
  }

  private async areaOf(manager: EntityManager, warehouseId: string, types: LocationType[]) {
    const found = await manager.find(StockLocation, {
      where: { warehouseId, locationType: In(types), status: LocationStatus.ACTIVE },
      order: { putawaySequence: 'ASC', locationCode: 'ASC' },
    });
    return found.sort((a, b) => types.indexOf(a.locationType) - types.indexOf(b.locationType))[0];
  }

  // ------------------------------------------------------- task creation

  /** Putaway tasks for a receipt that has been posted to stock (idempotent). */
  @OnEvent(STOCK_MOVEMENT_POSTED_EVENT)
  async onMovementPosted(event: StockMovementPostedEvent): Promise<void> {
    if (!PUTAWAY_SOURCES.includes(event.sourceType)) return;
    try {
      await TenantContext.run(
        { companyId: event.companyId, userId: 'system', username: 'system', isSystemAdmin: false },
        () => this.createPutawayTasks(event.stockEntryId, event.sourceType, event.sourceId),
      );
    } catch (err: any) {
      // The sync endpoint picks the receipt up later.
      this.logger.warn(
        `Putaway tasks for ${event.sourceType} ${event.sourceId}: ${err?.message ?? err}`,
      );
    }
  }

  /**
   * Creates the putaway tasks of posted receipts that have none yet (e.g.
   * when the app stopped between posting and creating them).
   */
  async syncPutawayTasks(): Promise<{ created: number }> {
    const posted = await this.dataSource.getRepository(StockMovementOutboxEntry).find({
      where: { status: StockMovementOutboxStatus.POSTED, sourceType: In(PUTAWAY_SOURCES) },
      order: { postedAt: 'DESC' },
      take: 200,
    });
    let created = 0;
    for (const row of posted.filter((r) => r.stockEntryId)) {
      created += (await this.createPutawayTasks(row.stockEntryId!, row.sourceType, row.sourceId))
        .length;
    }
    return { created };
  }

  async createPutawayTasks(
    stockEntryId: string,
    sourceType: string,
    sourceId: string,
  ): Promise<WarehouseTask[]> {
    const entry = await this.prisma.stockEntry.findFirst({
      where: { id: stockEntryId },
      include: { lines: true },
    });
    if (!entry || !entry.isPosted) return [];
    const lines = entry.lines.filter((l) => l.toLocationId && num(l.quantity) > 0);
    if (!lines.length) return [];
    const existing = await this.tasks.find({
      where: { sourceType, sourceLineId: In(lines.map((l) => l.id)) },
    });
    const done = new Set(existing.map((t) => t.sourceLineId));
    const todo = lines.filter((l) => !done.has(l.id));
    if (!todo.length) return [];

    try {
      return await this.dataSource.transaction(async (m) => {
        const out: WarehouseTask[] = [];
        for (const line of todo) {
          const [warehouseId, binId] = line.toLocationId!.split(':');
          const qty = num(line.quantity);
          const receiving = binId
            ? await m.findOne(StockLocation, { where: { id: binId, warehouseId } })
            : await this.areaOf(m, warehouseId, [LocationType.RECEIVING, LocationType.STAGING]);
          const s = await this.suggestPutawayBin(m, warehouseId, line.itemId, qty);
          const task = await m.save(
            m.create(WarehouseTask, {
              taskNumber: await this.nextNumber(m),
              taskType: WarehouseTaskType.PUTAWAY,
              status: WarehouseTaskStatus.OPEN,
              priority: WarehouseTaskPriority.MEDIUM,
              warehouseId,
              itemId: line.itemId,
              itemCode: line.itemCode,
              itemName: line.itemName,
              uom: line.uom,
              quantity: qty,
              fromLocationId: receiving?.id ?? null,
              fromLocationCode: receiving?.locationCode ?? null,
              suggestedLocationId: s?.locationId ?? null,
              suggestedLocationCode: s?.locationCode ?? null,
              suggestionReason: s?.reason ?? 'No storage location with enough free capacity',
              sourceType,
              sourceId,
              sourceLineId: line.id,
              sourceReference: entry.referenceNumber ?? entry.entryNumber,
              dueAt: new Date(Date.now() + 24 * 3_600_000),
              createdBy: TenantContext.current()?.username ?? 'system',
            }),
          );
          // The goods now sit in the receiving area.
          if (receiving) await this.addToBin(m, receiving, line, qty);
          out.push(task);
        }
        return out;
      });
    } catch (err: any) {
      // Another process created them first.
      if (err?.code === '23505') return [];
      throw err;
    }
  }

  async create(dto: CreateWarehouseTaskDto): Promise<WarehouseTask> {
    return this.dataSource.transaction(async (m) => {
      const qty = num(dto.quantity);
      let from: StockLocation | null = null;
      if (dto.fromLocationId) {
        from = await this.locationIn(m, dto.warehouseId, dto.fromLocationId);
      }
      const s =
        dto.taskType === WarehouseTaskType.PICK
          ? await this.suggestPickBin(m, dto.warehouseId, dto.itemId, qty)
          : await this.suggestPutawayBin(m, dto.warehouseId, dto.itemId, qty);
      let to: StockLocation | null = null;
      if (dto.toLocationId) to = await this.locationIn(m, dto.warehouseId, dto.toLocationId);
      if (dto.taskType === WarehouseTaskType.PICK && !to) {
        to = await this.areaOf(m, dto.warehouseId, [LocationType.STAGING, LocationType.DISPATCH]);
      }
      if (dto.taskType === WarehouseTaskType.PUTAWAY && !from) {
        from = await this.areaOf(m, dto.warehouseId, [
          LocationType.RECEIVING,
          LocationType.STAGING,
        ]);
      }
      return m.save(
        m.create(WarehouseTask, {
          taskNumber: await this.nextNumber(m),
          taskType: dto.taskType,
          status: dto.assignedTo ? WarehouseTaskStatus.ASSIGNED : WarehouseTaskStatus.OPEN,
          priority: dto.priority ?? WarehouseTaskPriority.MEDIUM,
          warehouseId: dto.warehouseId,
          itemId: dto.itemId,
          itemCode: dto.itemCode ?? null,
          itemName: dto.itemName ?? null,
          uom: dto.uom ?? null,
          quantity: qty,
          // A pick starts from the bin the system proposes unless one is given.
          fromLocationId:
            from?.id ?? (dto.taskType === WarehouseTaskType.PICK ? (s?.locationId ?? null) : null),
          fromLocationCode:
            from?.locationCode ??
            (dto.taskType === WarehouseTaskType.PICK ? (s?.locationCode ?? null) : null),
          toLocationId: dto.taskType === WarehouseTaskType.PICK ? (to?.id ?? null) : null,
          toLocationCode:
            dto.taskType === WarehouseTaskType.PICK ? (to?.locationCode ?? null) : null,
          suggestedLocationId: s?.locationId ?? null,
          suggestedLocationCode: s?.locationCode ?? null,
          suggestionReason:
            s?.reason ??
            (dto.taskType === WarehouseTaskType.PICK
              ? 'No bin holds enough of this item'
              : 'No storage location with enough free capacity'),
          sourceType: dto.sourceType ?? 'Manual',
          sourceId: dto.sourceId ?? null,
          sourceReference: dto.sourceReference ?? null,
          assignedTo: dto.assignedTo ?? null,
          dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
          remarks: dto.remarks ?? null,
          createdBy: TenantContext.current()?.username ?? null,
        }),
      );
    });
  }

  // ------------------------------------------------------------ lifecycle

  async assign(id: string, assignedTo: string): Promise<WarehouseTask> {
    const task = await this.requireOpen(id, 'assigned');
    task.assignedTo = assignedTo;
    if (task.status === WarehouseTaskStatus.OPEN) task.status = WarehouseTaskStatus.ASSIGNED;
    return this.tasks.save(task);
  }

  async start(id: string): Promise<WarehouseTask> {
    const task = await this.requireOpen(id, 'started');
    task.status = WarehouseTaskStatus.IN_PROGRESS;
    task.startedAt = new Date();
    task.assignedTo = task.assignedTo ?? TenantContext.current()?.username ?? null;
    return this.tasks.save(task);
  }

  async cancel(id: string, reason?: string): Promise<WarehouseTask> {
    const task = await this.requireOpen(id, 'cancelled');
    task.status = WarehouseTaskStatus.CANCELLED;
    if (reason) task.remarks = [task.remarks, `Cancelled: ${reason}`].filter(Boolean).join('\n');
    return this.tasks.save(task);
  }

  private async requireOpen(id: string, action: string): Promise<WarehouseTask> {
    const task = await this.findOne(id);
    if (!OPEN_TASK_STATUSES.includes(task.status)) {
      throw new BadRequestException(
        `Task ${task.taskNumber} is ${task.status} and cannot be ${action}`,
      );
    }
    return task;
  }

  /**
   * Carries out the task: putaway into dto.locationId (or the suggested bin),
   * pick from dto.locationId (or the task's source bin) to its staging
   * area. Posts the transfer entry once (reused if a confirm is retried) and
   * moves the bin quantities in the same transaction that completes the task.
   */
  async confirm(id: string, dto: ConfirmWarehouseTaskDto = {}): Promise<WarehouseTask> {
    const actor = TenantContext.current()?.username ?? 'system';
    return this.dataSource.transaction(async (m) => {
      const task = await m.findOne(WarehouseTask, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!task) throw new NotFoundException(`Warehouse task ${id} not found`);
      if (!OPEN_TASK_STATUSES.includes(task.status)) {
        throw new BadRequestException(
          `Task ${task.taskNumber} is ${task.status} and cannot be confirmed`,
        );
      }
      const qty = num(task.quantity);
      const isPick = task.taskType === WarehouseTaskType.PICK;
      let from: StockLocation | null;
      let to: StockLocation | null;
      if (isPick) {
        const fromId = dto.locationId ?? task.fromLocationId ?? task.suggestedLocationId;
        if (!fromId) throw new BadRequestException('Choose the bin to pick from');
        from = await this.locationIn(m, task.warehouseId, fromId);
        const inBin = await m.findOne(WarehouseBinStock, {
          where: { locationId: from.id, itemId: task.itemId },
        });
        if (num(inBin?.quantity) < qty) {
          throw new BadRequestException(
            `${from.locationCode} holds ${round4(num(inBin?.quantity))} of ${task.itemCode ?? task.itemId}, ${qty} needed`,
          );
        }
        to = task.toLocationId
          ? await this.locationIn(m, task.warehouseId, task.toLocationId)
          : await this.areaOf(m, task.warehouseId, [LocationType.STAGING, LocationType.DISPATCH]);
        if (!to) {
          throw new BadRequestException(
            'Set up a staging or dispatch location in this warehouse to pick to',
          );
        }
      } else {
        const toId = dto.locationId ?? task.suggestedLocationId;
        if (!toId) throw new BadRequestException('Choose the bin to put the goods away in');
        to = await this.locationIn(m, task.warehouseId, toId);
        const { held } = await this.storageContext(m, task.warehouseId);
        const why = this.refusal(to, task.itemId, qty, held);
        if (why) throw new BadRequestException(`${to.locationCode} ${why}`);
        from = task.fromLocationId
          ? await m.findOne(StockLocation, { where: { id: task.fromLocationId } })
          : null;
      }
      if (from && to && from.id === to.id) {
        throw new BadRequestException('The goods are already in that location');
      }

      const stockEntryId = await this.postTransfer(task, from, to, qty, actor);

      const line = {
        itemId: task.itemId,
        itemCode: task.itemCode,
        itemName: task.itemName,
        uom: task.uom,
      };
      if (from) await this.addToBin(m, from, line, -qty);
      await this.addToBin(m, to, line, qty);

      task.fromLocationId = from?.id ?? null;
      task.fromLocationCode = from?.locationCode ?? task.fromLocationCode;
      task.toLocationId = to.id;
      task.toLocationCode = to.locationCode;
      task.stockEntryId = stockEntryId;
      task.status = WarehouseTaskStatus.COMPLETED;
      task.completedAt = new Date();
      task.completedBy = actor;
      task.startedAt = task.startedAt ?? task.completedAt;
      if (dto.remarks) task.remarks = [task.remarks, dto.remarks].filter(Boolean).join('\n');
      return m.save(task);
    });
  }

  /** Posts the within-warehouse transfer for a task (once per task). */
  private async postTransfer(
    task: WarehouseTask,
    from: StockLocation | null,
    to: StockLocation,
    qty: number,
    actor: string,
  ): Promise<string> {
    const existing = await this.prisma.stockEntry.findFirst({
      where: { referenceType: TASK_STOCK_REFERENCE, referenceId: task.id },
      select: { id: true, isPosted: true },
    });
    if (existing?.isPosted) return existing.id;
    return this.prisma.$transaction(
      async (tx) => {
        const id =
          existing?.id ??
          (
            await this.stockEntries.createIn(tx, {
              entryType: StockEntryType.MATERIAL_TRANSFER,
              postingDate: new Date().toISOString().slice(0, 10),
              referenceType: TASK_STOCK_REFERENCE,
              referenceId: task.id,
              referenceNumber: task.taskNumber,
              fromWarehouseId: task.warehouseId,
              toWarehouseId: task.warehouseId,
              remarks: `${task.taskType === WarehouseTaskType.PICK ? 'Pick' : 'Putaway'} ${task.taskNumber}: ${from?.locationCode ?? 'unbinned'} -> ${to.locationCode}`,
              createdBy: actor,
              lines: [
                {
                  itemId: task.itemId,
                  itemCode: task.itemCode ?? task.itemId,
                  itemName: task.itemName ?? task.itemCode ?? task.itemId,
                  quantity: qty,
                  uom: task.uom ?? 'Nos',
                  rate: 0,
                  fromLocationId: `${task.warehouseId}:${from?.id ?? ''}`,
                  toLocationId: `${task.warehouseId}:${to.id}`,
                },
              ],
            } as any)
          ).id;
        await tx.stockEntry.update({ where: { id }, data: { status: 'SUBMITTED' as any } });
        await this.stockEntries.postIn(tx, id);
        return id;
      },
      { timeout: 60_000 },
    );
  }

  // -------------------------------------------------------------- helpers

  private async locationIn(m: EntityManager, warehouseId: string, id: string) {
    const loc = await m.findOne(StockLocation, { where: { id } });
    if (!loc || loc.warehouseId !== warehouseId) {
      throw new BadRequestException(`Location ${id} is not in this warehouse`);
    }
    return loc;
  }

  /** Adds (or with a negative qty removes) stock in a location. */
  private async addToBin(
    m: EntityManager,
    loc: StockLocation,
    line: {
      itemId: string;
      itemCode?: string | null;
      itemName?: string | null;
      uom?: string | null;
    },
    qty: number,
  ) {
    const row = await m.findOne(WarehouseBinStock, {
      where: { locationId: loc.id, itemId: line.itemId },
      lock: { mode: 'pessimistic_write' },
    });
    const newQty = round4(Math.max(num(row?.quantity) + qty, 0));
    const applied = newQty - num(row?.quantity);
    if (row) {
      await m.update(WarehouseBinStock, { id: row.id }, { quantity: newQty });
    } else if (newQty > 0) {
      await m.save(
        m.create(WarehouseBinStock, {
          warehouseId: loc.warehouseId,
          locationId: loc.id,
          itemId: line.itemId,
          itemCode: line.itemCode ?? null,
          itemName: line.itemName ?? null,
          uom: line.uom ?? null,
          quantity: newQty,
        }),
      );
    }
    const used = round4(Math.max(num(loc.currentCapacity) + applied, 0));
    const max = loc.maxCapacity == null ? 0 : num(loc.maxCapacity);
    await m.update(
      StockLocation,
      { id: loc.id },
      {
        currentCapacity: used,
        utilizationPercentage:
          max > 0 ? Math.min(Math.round((used / max) * 10_000) / 100, 999.99) : 0,
      },
    );
    loc.currentCapacity = used;
  }

  private nextNumber(m: EntityManager) {
    return nextDocumentNumber(m, WarehouseTask, 'taskNumber', {
      prefix: `WT-${new Date().getFullYear()}-`,
      width: 5,
    });
  }
}
