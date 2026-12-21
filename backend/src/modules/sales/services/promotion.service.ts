import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PrismaService } from '../../prisma/prisma.service';
import { PriceListItem } from '../entities/price-list-item.entity';
import { Promotion } from '../entities/promotion.entity';
import { bookedOrders, endOfDay } from './sales-bookings';

export interface PromotionPerformance {
  from: string;
  to: string;
  orders: number;
  units: number;
  revenue: number;
  products: { code: string; name: string; units: number; revenue: number }[];
}

@Injectable()
export class PromotionService {
  constructor(
    @InjectRepository(Promotion)
    private readonly repo: Repository<Promotion>,
    @Optional() private readonly prisma?: PrismaService,
    @Optional()
    @InjectRepository(PriceListItem)
    private readonly priceList?: Repository<PriceListItem>,
  ) {}

  /**
   * Sales of the promoted products (or category) on booked orders dated within
   * the promotion's window, up to today.
   */
  async performance(id: string): Promise<PromotionPerformance> {
    const p = await this.findOne(id);
    const from = p.startDate ? new Date(p.startDate) : new Date(p.createdAt);
    const to = p.endDate && endOfDay(p.endDate) < new Date() ? endOfDay(p.endDate) : new Date();
    const codes = new Set((p.applicableProducts ?? []).filter(Boolean));
    if (!codes.size && p.category && this.priceList) {
      for (const it of await this.priceList.find({ where: { category: p.category } })) {
        if (it.productCode) codes.add(it.productCode);
      }
    }
    const orders = this.prisma && from <= to ? await bookedOrders(this.prisma, from, to) : [];
    const products = new Map<
      string,
      { code: string; name: string; units: number; revenue: number }
    >();
    let count = 0;
    for (const o of orders) {
      const lines = o.lines.filter((l) => !codes.size || codes.has(l.itemCode));
      if (!lines.length) continue;
      count += 1;
      for (const l of lines) {
        const r = products.get(l.itemCode) ?? {
          code: l.itemCode,
          name: l.itemName,
          units: 0,
          revenue: 0,
        };
        r.units += l.quantity;
        r.revenue += l.net;
        products.set(l.itemCode, r);
      }
    }
    const list = [...products.values()].sort((a, b) => b.revenue - a.revenue);
    return {
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
      orders: count,
      units: list.reduce((s, r) => s + r.units, 0),
      revenue: Math.round(list.reduce((s, r) => s + r.revenue, 0) * 100) / 100,
      products: list.map((r) => ({ ...r, revenue: Math.round(r.revenue * 100) / 100 })),
    };
  }

  async findAll(companyId?: string): Promise<Promotion[]> {
    const where = companyId ? { companyId } : {};
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<Promotion> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Promotion ${id} not found`);
    return row;
  }

  async create(data: Partial<Promotion>): Promise<Promotion> {
    const entity = this.repo.create(data);
    return this.repo.save(entity);
  }

  async update(id: string, data: Partial<Promotion>): Promise<Promotion> {
    const row = await this.findOne(id);
    Object.assign(row, data);
    return this.repo.save(row);
  }

  async remove(id: string): Promise<{ deleted: boolean }> {
    const row = await this.findOne(id);
    await this.repo.remove(row);
    return { deleted: true };
  }
}
