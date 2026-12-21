import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateSalesTargetDto, UpdateSalesTargetDto } from '../dto/sales-target.dto';
import { PriceListItem } from '../entities/price-list-item.entity';
import { SalesTarget } from '../entities/sales-target.entity';
import { BookedOrder, bookedOrders, endOfDay } from './sales-bookings';

export interface TargetContribution {
  orderId: string;
  orderNumber: string;
  orderDate: string;
  customerName: string;
  salesPerson: string;
  region: string;
  value: number;
}

const DAY = 86_400_000;
const round2 = (v: number) => Math.round(v * 100) / 100;
const iso = (d: Date | string | null | undefined) =>
  d ? new Date(d).toISOString().slice(0, 10) : '';
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Sales targets measured against booked sales orders (confirmed onward, net of
 * tax) in the target's date range: all orders for a team target, the sales
 * person's (or, with none named, the author's) for an individual one, a price-list category's lines, or a region's
 * orders. Achievement, progress, status and days left are computed on every
 * read, never typed in.
 */
@Injectable()
export class SalesTargetService {
  constructor(
    @InjectRepository(SalesTarget)
    private readonly repo: Repository<SalesTarget>,
    @InjectRepository(PriceListItem)
    private readonly priceList: Repository<PriceListItem>,
    private readonly prisma: PrismaService,
  ) {}

  async findAll(): Promise<SalesTarget[]> {
    const rows = await this.repo.find({ order: { startDate: 'DESC', createdAt: 'DESC' } });
    return Promise.all(rows.map((r) => this.measure(r)));
  }

  async findOne(id: string): Promise<SalesTarget> {
    return this.measure(await this.get(id));
  }

  /** The orders (or order lines, for a category target) counted towards the target. */
  async contributions(id: string): Promise<TargetContribution[]> {
    const t = await this.get(id);
    return (await this.contributing(t)).sort((a, b) => b.value - a.value);
  }

  async create(dto: CreateSalesTargetDto): Promise<SalesTarget> {
    this.check(dto);
    const row = this.repo.create({
      ...dto,
      startDate: new Date(dto.startDate),
      endDate: new Date(dto.endDate),
      achieved: 0,
      progress: 0,
    } as Partial<SalesTarget>);
    return this.measure(await this.repo.save(row));
  }

  async update(id: string, dto: UpdateSalesTargetDto): Promise<SalesTarget> {
    const row = await this.get(id);
    const merged = {
      ...row,
      ...dto,
      startDate: dto.startDate ? new Date(dto.startDate) : row.startDate,
      endDate: dto.endDate ? new Date(dto.endDate) : row.endDate,
    };
    this.check({
      ...merged,
      startDate: iso(merged.startDate),
      endDate: iso(merged.endDate),
    } as CreateSalesTargetDto);
    return this.measure(await this.repo.save(merged));
  }

  async remove(id: string): Promise<{ deleted: boolean }> {
    await this.repo.remove(await this.get(id));
    return { deleted: true };
  }

  private async get(id: string): Promise<SalesTarget> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Sales target ${id} not found`);
    return row;
  }

  private check(
    t: Pick<
      CreateSalesTargetDto,
      'type' | 'startDate' | 'endDate' | 'assignedTo' | 'category' | 'region'
    >,
  ) {
    if (!t.startDate || !t.endDate || new Date(t.endDate) < new Date(t.startDate)) {
      throw new BadRequestException('The target period must end on or after its start');
    }
    if (t.type === 'individual' && !t.assignedTo?.trim()) {
      throw new BadRequestException(
        'An individual target needs the sales person it is assigned to',
      );
    }
    if (t.type === 'category' && !t.category?.trim()) {
      throw new BadRequestException('A category target needs the product category');
    }
    if (t.type === 'regional' && !t.region?.trim()) {
      throw new BadRequestException('A regional target needs the region');
    }
  }

  private async contributing(t: SalesTarget): Promise<TargetContribution[]> {
    if (!t.startDate || !t.endDate) return [];
    const orders = await bookedOrders(this.prisma, new Date(t.startDate), endOfDay(t.endDate));
    const row = (o: BookedOrder, value: number): TargetContribution => ({
      orderId: o.id,
      orderNumber: o.orderNumber,
      orderDate: iso(o.orderDate),
      customerName: o.customerName,
      salesPerson: o.salesPerson || o.createdBy,
      region: o.region,
      value: round2(value),
    });
    switch (t.type) {
      case 'individual':
        return orders
          .filter((o) => same(o.salesPerson || o.createdBy, t.assignedTo ?? ''))
          .map((o) => row(o, o.net));
      case 'regional':
        return orders
          .filter((o) => o.region && same(o.region, t.region ?? ''))
          .map((o) => row(o, o.net));
      case 'category': {
        const codes = new Set(
          (await this.priceList.find({ where: { category: t.category } }))
            .map((p) => p.productCode)
            .filter(Boolean),
        );
        return orders
          .map((o) =>
            row(
              o,
              o.lines.filter((l) => codes.has(l.itemCode)).reduce((s, l) => s + l.net, 0),
            ),
          )
          .filter((c) => c.value > 0);
      }
      default:
        return orders.map((o) => row(o, o.net));
    }
  }

  /** Fills achieved, progress, status and days remaining from the booked orders. */
  private async measure(t: SalesTarget): Promise<SalesTarget> {
    const achieved = round2((await this.contributing(t)).reduce((s, c) => s + c.value, 0));
    const target = Number(t.target) || 0;
    const progress = target > 0 ? round2((achieved / target) * 100) : 0;
    const now = Date.now();
    const start = t.startDate ? new Date(t.startDate).getTime() : now;
    const end = t.endDate ? endOfDay(t.endDate).getTime() : now;
    const daysRemaining = Math.max(0, Math.ceil((end - now) / DAY));
    // Where the target should be by now, if sales came in evenly over the period.
    const expected =
      end > start ? Math.min(1, Math.max(0, (now - start) / (end - start))) * 100 : 100;
    let status: string;
    if (progress >= 100) status = 'exceeded';
    else if (now > end) status = 'behind';
    else if (progress >= expected * 0.9) status = 'on-track';
    else if (progress >= expected * 0.7) status = 'at-risk';
    else status = 'behind';
    return Object.assign(t, { achieved, progress, status, daysRemaining });
  }
}
