import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { PrismaService } from '../../prisma/prisma.service';
import { nextDocumentNumberPrisma } from '../../../common/numbering';
import { Item } from '../../core/entities/item.entity';
import { Warehouse } from '../entities/warehouse.entity';
import { StockEntryType } from '../entities/stock-entry.entity';
import { StockEntryService } from './stock-entry.service';

interface KitComponentLine {
  itemCode: string;
  itemName?: string;
  quantity: number;
  uom?: string;
}

const COMPANY = 'default-company-id';

@Injectable()
export class KittingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stockEntries: StockEntryService,
    @InjectRepository(Item) private readonly items: Repository<Item>,
    @InjectRepository(Warehouse) private readonly warehouses: Repository<Warehouse>,
  ) {}

  /** The item master row for an output item picked by id or code. */
  private async outputItem(data: any): Promise<Record<string, string | null> | undefined> {
    if (data.outputItemId === undefined && data.outputItemCode === undefined) return undefined;
    const key = data.outputItemId || data.outputItemCode;
    if (!key) return { outputItemId: null, outputItemCode: null, outputItemName: null };
    const item = await this.items.findOne({
      where: data.outputItemId ? { id: data.outputItemId } : { itemCode: data.outputItemCode },
    });
    if (!item) throw new BadRequestException(`Output item ${key} is not in the item master`);
    return { outputItemId: item.id, outputItemCode: item.itemCode, outputItemName: item.itemName };
  }

  // ---- Kits ----
  async findAllKits(filters?: { status?: string; search?: string }) {
    const where: any = { companyId: COMPANY };
    if (filters?.status) where.status = filters.status;
    if (filters?.search) {
      where.OR = [
        { kitName: { contains: filters.search, mode: 'insensitive' } },
        { kitNumber: { contains: filters.search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.inventoryKit.findMany({ where, orderBy: { createdAt: 'desc' } });
  }

  async findKit(id: string) {
    const row = await this.prisma.inventoryKit.findUnique({ where: { id } });
    if (!row) throw new NotFoundException(`Kit ${id} not found`);
    return row;
  }

  async createKit(data: any) {
    const components = data.components ?? [];
    const kitNumber =
      data.kitNumber ??
      (await nextDocumentNumberPrisma(this.prisma, 'InventoryKit', 'kitNumber', {
        prefix: 'KIT-',
        width: 5,
      }));
    return this.prisma.inventoryKit.create({
      data: {
        kitNumber,
        kitName: data.kitName,
        category: data.category ?? null,
        components,
        componentCount: data.componentCount ?? (Array.isArray(components) ? components.length : 0),
        outputQuantity: data.outputQuantity ?? 1,
        outputUOM: data.outputUOM ?? null,
        ...((await this.outputItem(data)) ?? {}),
        status: data.status ?? 'active',
        createdBy: data.createdBy ?? null,
        companyId: COMPANY,
      },
    });
  }

  async updateKit(id: string, data: any) {
    await this.findKit(id);
    return this.prisma.inventoryKit.update({
      where: { id },
      data: {
        kitNumber: data.kitNumber,
        kitName: data.kitName,
        category: data.category,
        components: data.components,
        componentCount: data.componentCount,
        outputQuantity: data.outputQuantity,
        outputUOM: data.outputUOM,
        ...((await this.outputItem(data)) ?? {}),
        status: data.status,
      },
    });
  }

  async removeKit(id: string) {
    await this.findKit(id);
    await this.prisma.inventoryKit.delete({ where: { id } });
    return { success: true };
  }

  // ---- Kitting orders (assembly / disassembly) ----
  async findAllOrders(orderType?: string, filters?: { status?: string; search?: string }) {
    const where: any = { companyId: COMPANY };
    if (orderType) where.orderType = orderType;
    if (filters?.status) where.status = filters.status;
    if (filters?.search) {
      where.OR = [
        { orderNumber: { contains: filters.search, mode: 'insensitive' } },
        { kitName: { contains: filters.search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.kittingOrder.findMany({ where, orderBy: { orderDate: 'desc' } });
  }

  async findOrder(id: string) {
    const row = await this.prisma.kittingOrder.findUnique({ where: { id } });
    if (!row) throw new NotFoundException(`Kitting order ${id} not found`);
    return row;
  }

  async createOrder(data: any) {
    return this.prisma.kittingOrder.create({
      data: {
        orderNumber:
          data.orderNumber ??
          (await nextDocumentNumberPrisma(this.prisma, 'KittingOrder', 'orderNumber', {
            prefix: data.orderType === 'disassembly' ? 'DIS-' : 'ASM-',
            width: 5,
          })),
        orderType: data.orderType ?? 'assembly',
        orderDate: data.orderDate ? new Date(data.orderDate) : new Date(),
        kitNumber: data.kitNumber ?? null,
        kitName: data.kitName ?? null,
        quantityOrdered: data.quantityOrdered ?? 0,
        quantityDone: data.quantityDone ?? 0,
        handledBy: data.handledBy ?? null,
        warehouse: data.warehouse ?? null,
        reason: data.reason ?? null,
        status: data.status ?? 'pending',
        priority: data.priority ?? 'normal',
        expectedDate: data.expectedDate ? new Date(data.expectedDate) : null,
        companyId: COMPANY,
      },
    });
  }

  async updateOrder(id: string, data: any) {
    await this.findOrder(id);
    return this.prisma.kittingOrder.update({
      where: { id },
      data: {
        status: data.status,
        priority: data.priority,
        quantityDone: data.quantityDone,
        handledBy: data.handledBy,
        warehouse: data.warehouse,
        reason: data.reason,
        startDate: data.startDate ? new Date(data.startDate) : undefined,
        completionDate: data.completionDate ? new Date(data.completionDate) : undefined,
        expectedDate: data.expectedDate ? new Date(data.expectedDate) : undefined,
      },
    });
  }

  async removeOrder(id: string) {
    await this.findOrder(id);
    await this.prisma.kittingOrder.delete({ where: { id } });
    return { success: true };
  }

  /**
   * Moves an order through its lifecycle: pending -> in-progress (start /
   * approve) -> completed, with on-hold and cancelled on the side.
   *
   * Completing moves stock in the order's warehouse through one posted
   * Repack stock entry: an assembly issues the kit's components (per kit x
   * quantity done) and receives the kit's output item; a disassembly does
   * the reverse. The received stock carries the value issued. The order is
   * claimed (status completed) in a conditional update first, so two
   * completions can't both move stock, and the stock entry is keyed to the
   * order, so a retried completion posts it once; a failed post puts the
   * order back to in-progress.
   */
  async transitionOrder(id: string, action: KittingAction, quantityDone?: number) {
    const order = await this.findOrder(id);
    const allowed: Record<KittingAction, string[]> = {
      start: ['pending', 'on-hold'],
      hold: ['pending', 'in-progress'],
      complete: ['in-progress'],
      cancel: ['pending', 'in-progress', 'on-hold'],
    };
    const refuse = (status: string) =>
      new BadRequestException(
        `Order ${order.orderNumber} is ${status} and cannot be ${{ start: 'started', hold: 'put on hold', complete: 'completed', cancel: 'cancelled' }[action]}`,
      );
    if (!allowed[action].includes(order.status)) throw refuse(order.status);
    const now = new Date();
    const data: Record<string, unknown> = {
      status: { start: 'in-progress', hold: 'on-hold', complete: 'completed', cancel: 'cancelled' }[
        action
      ],
    };
    if (action === 'start' && !order.startDate) data.startDate = now;
    if (action !== 'complete') {
      return this.prisma.kittingOrder.update({ where: { id }, data });
    }

    const done = quantityDone ?? order.quantityOrdered;
    if (!(done > 0) || done > order.quantityOrdered) {
      throw new BadRequestException(`Quantity done must be between 0 and ${order.quantityOrdered}`);
    }
    // Work out the movement before claiming, so a bad kit leaves the order as is.
    const plan = await this.stockPlan(order, done);

    const claimed = await this.prisma.kittingOrder.updateMany({
      where: { id, status: 'in-progress' },
      data: { status: 'completed', quantityDone: done, completionDate: now },
    });
    if (!claimed.count) throw refuse((await this.findOrder(id)).status);
    try {
      const entry = await this.stockEntries.postForSource({
        entryType: StockEntryType.REPACK,
        postingDate: now.toISOString().slice(0, 10),
        referenceType: 'Kitting Order',
        referenceId: order.id,
        referenceNumber: order.orderNumber,
        fromWarehouseId: plan.warehouseId,
        toWarehouseId: plan.warehouseId,
        remarks: `${order.orderType === 'disassembly' ? 'Disassembly' : 'Assembly'} of ${done} x kit ${order.kitNumber}`,
        lines: [
          ...plan.issue.map((l) => ({ ...l, rate: 0, fromLocationId: plan.warehouseId })),
          ...plan.receive.map((l) => ({ ...l, rate: 0, toLocationId: plan.warehouseId })),
        ],
      } as any);
      const updated = await this.prisma.kittingOrder.update({
        where: { id },
        data: { stockEntryId: entry.id },
      });
      if (order.orderType === 'assembly') {
        await this.prisma.inventoryKit.updateMany({
          where: { kitNumber: order.kitNumber! },
          data: { assemblyCount: { increment: 1 }, lastAssembled: now },
        });
      }
      return updated;
    } catch (err) {
      await this.prisma.kittingOrder.updateMany({
        where: { id, status: 'completed', stockEntryId: null },
        data: { status: 'in-progress', quantityDone: order.quantityDone, completionDate: null },
      });
      throw err;
    }
  }

  /**
   * The lines a completion issues and receives, with item ids from the item
   * master, and the order's warehouse (by id, code or name).
   */
  private async stockPlan(
    order: { kitNumber: string | null; orderType: string; warehouse: string | null },
    done: number,
  ) {
    if (!order.kitNumber) throw new BadRequestException('The order has no kit');
    const kit = await this.prisma.inventoryKit.findFirst({ where: { kitNumber: order.kitNumber } });
    if (!kit) throw new BadRequestException(`Kit ${order.kitNumber} not found`);
    if (!kit.outputItemId) {
      throw new BadRequestException(
        `Kit ${kit.kitNumber} has no output item; set the item it makes before completing an order`,
      );
    }
    const components = ((kit.components as unknown as KitComponentLine[]) ?? []).filter(
      (c) => c?.itemCode && Number(c.quantity) > 0,
    );
    if (!components.length) throw new BadRequestException(`Kit ${kit.kitNumber} has no components`);
    if (!order.warehouse) throw new BadRequestException('Set the warehouse the kit is made in');
    const wh = order.warehouse.trim();
    const warehouse = await this.warehouses.findOne({
      where: [...(isUuid(wh) ? [{ id: wh }] : []), { warehouseCode: wh }, { warehouseName: wh }],
    });
    if (!warehouse) throw new BadRequestException(`Warehouse ${wh} not found`);

    const codes = [...new Set(components.map((c) => c.itemCode))];
    const found = await this.items.find({ where: { itemCode: In(codes) } });
    const byCode = new Map(found.map((i) => [i.itemCode, i]));
    const missing = codes.filter((c) => !byCode.has(c));
    if (missing.length) {
      throw new BadRequestException(`Not in the item master: ${missing.join(', ')}`);
    }
    // A kit's component quantities make outputQuantity units of the kit.
    const runs = done;
    const componentLines = components.map((c) => {
      const item = byCode.get(c.itemCode)!;
      return {
        itemId: item.id,
        itemCode: item.itemCode,
        itemName: item.itemName,
        quantity: Number(c.quantity) * runs,
        uom: c.uom || item.baseUOM || 'Nos',
      };
    });
    const outputLine = {
      itemId: kit.outputItemId,
      itemCode: kit.outputItemCode ?? kit.outputItemId,
      itemName: kit.outputItemName ?? kit.kitName,
      quantity: Number(kit.outputQuantity || 1) * runs,
      uom: kit.outputUOM || 'Nos',
    };
    const assembly = order.orderType !== 'disassembly';
    return {
      warehouseId: warehouse.id,
      issue: assembly ? componentLines : [outputLine],
      receive: assembly ? [outputLine] : componentLines,
    };
  }
}

const isUuid = (s: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

export type KittingAction = 'start' | 'hold' | 'complete' | 'cancel';
