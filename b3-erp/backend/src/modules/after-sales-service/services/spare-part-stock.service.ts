import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { PrismaService } from '../../prisma/prisma.service';
import { Item } from '../../core/entities/item.entity';
import { Warehouse, WarehouseStatus, WarehouseType } from '../../inventory/entities/warehouse.entity';
import { SparePart } from '../entities/spare-part.entity';

/** A catalog part as the pages see it: stock comes from the inventory ledger. */
export type CatalogPartView = Omit<SparePart, 'stockLevel'> & {
  /** On-hand quantity of the linked item over all warehouses; null when the part is not linked. */
  stockLevel: number | null;
  stockSource: 'inventory' | 'unlinked';
};

const isUuid = (s: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

/**
 * Links after-sales spare parts to inventory items and reads their stock from
 * the inventory balances (stock_balances), which the stock ledger keeps. The
 * old after_sales_spare_parts.stockLevel counter is no longer used.
 */
@Injectable()
export class SparePartStockService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectRepository(SparePart) private readonly parts: Repository<SparePart>,
    @InjectRepository(Item) private readonly items: Repository<Item>,
    @InjectRepository(Warehouse) private readonly warehouses: Repository<Warehouse>,
  ) {}

  /** Available quantity per item id, summed over warehouses (or in one warehouse). */
  async onHand(itemIds: string[], warehouseId?: string): Promise<Map<string, number>> {
    const ids = [...new Set(itemIds.filter(Boolean))];
    const out = new Map<string, number>(ids.map((id) => [id, 0]));
    if (!ids.length) return out;
    const rows = await this.prisma.stockBalance.findMany({
      where: { itemId: { in: ids }, ...(warehouseId ? { warehouseId } : {}) },
      select: { itemId: true, availableQuantity: true },
    });
    for (const r of rows) {
      out.set(r.itemId, (out.get(r.itemId) ?? 0) + Number(r.availableQuantity));
    }
    return out;
  }

  /** Catalog rows with their inventory stock (null for parts not linked to an item). */
  async withStock(parts: SparePart[]): Promise<CatalogPartView[]> {
    const stock = await this.onHand(parts.map((p) => p.itemId ?? ''));
    return parts.map((p) => {
      const { stockLevel: _legacy, ...rest } = p;
      return {
        ...rest,
        stockLevel: p.itemId ? (stock.get(p.itemId) ?? 0) : null,
        stockSource: p.itemId ? 'inventory' : 'unlinked',
      };
    });
  }

  /** Links a part to an inventory item (by id or code), or unlinks it with null. */
  async link(partId: string, item: { itemId?: string | null; itemCode?: string | null }) {
    const part = await this.parts.findOne({ where: { id: partId } });
    if (!part) throw new NotFoundException('Spare part not found');
    const key = item.itemId || item.itemCode;
    if (!key) {
      part.itemId = null;
      part.itemCode = null;
      part.itemName = null;
    } else {
      const found = await this.items.findOne({
        where: item.itemId ? { id: item.itemId } : { itemCode: item.itemCode! },
      });
      if (!found) throw new BadRequestException(`Item ${key} is not in the item master`);
      if (found.maintainStock === false) {
        throw new BadRequestException(`Item ${found.itemCode} does not maintain stock and cannot be issued`);
      }
      part.itemId = found.id;
      part.itemCode = found.itemCode;
      part.itemName = found.itemName;
    }
    const saved = await this.parts.save(part);
    return (await this.withStock([saved]))[0];
  }

  /**
   * The warehouse to issue from: the one named (id or code), else the
   * company's default store, which is its only active main warehouse, or its
   * only active warehouse.
   */
  async resolveWarehouse(ref?: string | null): Promise<Warehouse> {
    const wh = ref?.trim();
    if (wh) {
      const found = await this.warehouses.findOne({
        where: [...(isUuid(wh) ? [{ id: wh }] : []), { warehouseCode: wh }],
      });
      if (!found) throw new BadRequestException(`Warehouse ${wh} not found`);
      if (found.status && found.status !== WarehouseStatus.ACTIVE) {
        throw new BadRequestException(`Warehouse ${found.warehouseCode} is ${found.status}`);
      }
      return found;
    }
    const active = await this.warehouses.find({ where: { status: WarehouseStatus.ACTIVE } });
    const main = active.filter((w) => w.warehouseType === WarehouseType.MAIN);
    if (main.length === 1) return main[0];
    if (active.length === 1) return active[0];
    throw new BadRequestException(
      active.length
        ? 'Choose the warehouse to issue the parts from: the company has no single main warehouse'
        : 'The company has no active warehouse to issue the parts from',
    );
  }

  /** Stock unit of each item, by item id. */
  async uoms(itemIds: string[]): Promise<Map<string, string>> {
    const ids = [...new Set(itemIds.filter(Boolean))];
    const rows = ids.length ? await this.items.find({ where: { id: In(ids) } }) : [];
    return new Map(rows.map((i) => [i.id, i.baseUOM || 'PCS']));
  }

  /** The parts by id, for a set of ids. */
  async partsById(ids: string[]): Promise<Map<string, SparePart>> {
    const rows = ids.length ? await this.parts.find({ where: { id: In(ids) } }) : [];
    return new Map(rows.map((p) => [p.id, p]));
  }
}
