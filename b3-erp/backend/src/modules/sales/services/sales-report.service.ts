import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { PrismaService } from '../../prisma/prisma.service';
import { GenerateSalesReportDto, ReportType } from '../dto/sales-report.dto';
import { SalesReport } from '../entities/sales-report.entity';
import { BookedOrder, bookedOrders, endOfDay } from './sales-bookings';

type Row = Record<string, string | number>;
type Table = NonNullable<SalesReport['data']>;

const TITLES: Record<ReportType, string> = {
  sales: 'Sales orders',
  product: 'Sales by product',
  customer: 'Sales by customer',
  salesperson: 'Sales by sales person',
  region: 'Sales by region',
};
const round2 = (v: number) => Math.round(v * 100) / 100;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const inr = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`;

/**
 * Sales reports generated from the booked orders in a date range and kept
 * with their table, so they can be previewed and downloaded again later.
 */
@Injectable()
export class SalesReportService {
  constructor(
    @InjectRepository(SalesReport)
    private readonly repo: Repository<SalesReport>,
    private readonly prisma: PrismaService,
  ) {}

  /** Reports without their tables. */
  async findAll(): Promise<SalesReport[]> {
    const rows = await this.repo.find({ order: { createdAt: 'DESC' } });
    return rows.map((r) => ({ ...r, data: null }));
  }

  async findOne(id: string): Promise<SalesReport> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Sales report ${id} not found`);
    return row;
  }

  async generate(dto: GenerateSalesReportDto): Promise<SalesReport> {
    const from = new Date(dto.fromDate);
    const to = endOfDay(dto.toDate);
    if (to < from) throw new BadRequestException('The report must end on or after its start');
    const orders = await bookedOrders(this.prisma, from, to);
    const data = this.table(dto.type, orders);
    const revenue = orders.reduce((s, o) => s + o.net, 0);
    const period = `${iso(from)} to ${dto.toDate.slice(0, 10)}`;
    const bytes = Buffer.byteLength(JSON.stringify(data.rows));
    return this.repo.save(
      this.repo.create({
        name: dto.name?.trim() || `${TITLES[dto.type]}, ${period}`,
        type: dto.type,
        description: `${TITLES[dto.type]} from booked orders (confirmed onward), net of tax.`,
        period,
        fromDate: from,
        toDate: new Date(dto.toDate),
        generatedDate: new Date(),
        generatedBy: TenantContext.current()?.username ?? 'system',
        fileSize: bytes > 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${bytes} B`,
        format: 'CSV',
        status: 'ready',
        keyMetrics: [
          { label: 'Net sales', value: inr(revenue) },
          { label: 'Orders', value: String(orders.length) },
          { label: 'Rows', value: String(data.rows.length) },
        ],
        data,
      }),
    );
  }

  async remove(id: string): Promise<{ deleted: boolean }> {
    await this.repo.remove(await this.findOne(id));
    return { deleted: true };
  }

  private table(type: ReportType, orders: BookedOrder[]): Table {
    if (type === 'sales') {
      return {
        columns: [
          { key: 'orderNumber', label: 'Order' },
          { key: 'orderDate', label: 'Date' },
          { key: 'customer', label: 'Customer' },
          { key: 'salesPerson', label: 'Sales person' },
          { key: 'region', label: 'Region' },
          { key: 'status', label: 'Status' },
          { key: 'net', label: 'Net value' },
          { key: 'total', label: 'Total incl. tax' },
        ],
        rows: orders.map((o) => ({
          orderNumber: o.orderNumber,
          orderDate: iso(o.orderDate),
          customer: o.customerName,
          salesPerson: o.salesPerson || o.createdBy,
          region: o.region,
          status: o.status,
          net: round2(o.net),
          total: round2(o.total),
        })),
      };
    }
    if (type === 'product') {
      const map = new Map<string, Row & { units: number; revenue: number; orders: number }>();
      for (const o of orders) {
        for (const l of o.lines) {
          const key = l.itemCode || l.itemName;
          const r = map.get(key) ?? {
            code: l.itemCode,
            name: l.itemName,
            units: 0,
            revenue: 0,
            orders: 0,
          };
          r.units += l.quantity;
          r.revenue += l.net;
          r.orders += 1;
          map.set(key, r);
        }
      }
      return {
        columns: [
          { key: 'code', label: 'Product code' },
          { key: 'name', label: 'Product' },
          { key: 'orders', label: 'Order lines' },
          { key: 'units', label: 'Units' },
          { key: 'revenue', label: 'Net sales' },
          { key: 'avgPrice', label: 'Average price' },
        ],
        rows: [...map.values()]
          .sort((a, b) => b.revenue - a.revenue)
          .map((r) => ({
            ...r,
            revenue: round2(r.revenue),
            avgPrice: r.units ? round2(r.revenue / r.units) : 0,
          })),
      };
    }
    const keyOf: Record<Exclude<ReportType, 'sales' | 'product'>, (o: BookedOrder) => string> = {
      customer: (o) => o.customerName || 'Unknown',
      salesperson: (o) => o.salesPerson || o.createdBy || 'Unassigned',
      region: (o) => o.region || 'Unspecified',
    };
    const label = { customer: 'Customer', salesperson: 'Sales person', region: 'Region' }[type];
    const map = new Map<string, { orders: number; revenue: number }>();
    for (const o of orders) {
      const k = keyOf[type](o);
      const r = map.get(k) ?? { orders: 0, revenue: 0 };
      r.orders += 1;
      r.revenue += o.net;
      map.set(k, r);
    }
    const total = orders.reduce((s, o) => s + o.net, 0);
    return {
      columns: [
        { key: 'name', label },
        { key: 'orders', label: 'Orders' },
        { key: 'revenue', label: 'Net sales' },
        { key: 'avgOrder', label: 'Average order' },
        { key: 'share', label: 'Share %' },
      ],
      rows: [...map.entries()]
        .sort((a, b) => b[1].revenue - a[1].revenue)
        .map(([name, r]) => ({
          name,
          orders: r.orders,
          revenue: round2(r.revenue),
          avgOrder: r.orders ? round2(r.revenue / r.orders) : 0,
          share: total ? round2((r.revenue / total) * 100) : 0,
        })),
    };
  }
}
