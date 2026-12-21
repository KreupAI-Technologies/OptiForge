import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Customer } from '../../core/entities/customer.entity';
import { Item } from '../../core/entities/item.entity';
import { PrismaService } from '../../prisma/prisma.service';
import { PriceListItem } from '../entities/price-list-item.entity';
import { Quotation, QuotationStatus } from '../entities/quotation.entity';
import { BookedOrder, bookedOrders } from './sales-bookings';

export interface SalesAnalyticsDashboard {
  currentStats: {
    revenue: number;
    revenueGrowth: number;
    orders: number;
    ordersGrowth: number;
    avgOrderValue: number;
    avgOrderGrowth: number;
    customers: number;
    customersGrowth: number;
    conversionRate: number;
    conversionGrowth: number;
  };
  monthlySales: { month: string; revenue: number; orders: number; avgOrder: number }[];
  categoryData: {
    category: string;
    revenue: number;
    orders: number;
    growth: number;
    color: string;
  }[];
  topProducts: {
    name: string;
    code: string;
    revenue: number;
    units: number;
    avgPrice: number;
  }[];
  regionalData: {
    region: string;
    revenue: number;
    growth: number;
    orders: number;
    color: string;
  }[];
}

export interface ProductAnalyticsRow {
  code: string;
  name: string;
  category: string;
  unitsSold: number;
  revenue: number;
  avgPrice: number;
  stockLevel: number;
  reorderPoint: number;
  margin: number;
  rating: number;
  reviews: number;
  returns: number;
  returnRate: number;
  trend: number;
  topRegion: string;
  topCustomerType: string;
}

export interface CustomerAnalyticsRow {
  code: string;
  /** The customer master record, when the orders carry one. */
  customerId?: string;
  name: string;
  type: string;
  region: string;
  totalRevenue: number;
  totalOrders: number;
  avgOrderValue: number;
  lastOrderDate: string;
  status: string;
  trend: number;
}

export interface ForecastRow {
  period: string;
  predicted: number;
  actual: number;
  orders: number;
  /** True for months still ahead: predicted only. */
  isForecast: boolean;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const COLORS = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ef4444',
  '#06b6d4',
  '#ec4899',
  '#84cc16',
];
const DAY = 86_400_000;
const r0 = (v: number) => Math.round(v);
const pct = (now: number, before: number) =>
  before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : 0;
const monthKey = (d: Date) =>
  `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
const monthLabel = (key: string) => `${MONTHS[Number(key.slice(5)) - 1]} ${key.slice(2, 4)}`;
const sum = (os: BookedOrder[]) => os.reduce((s, o) => s + o.net, 0);

/** Last `count` month keys, oldest first, ending with the current month. */
function lastMonths(count: number, now = new Date()): string[] {
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    out.push(monthKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))));
  }
  return out;
}

/**
 * Sales analytics from booked sales orders (confirmed onward, not cancelled),
 * valued net of tax. Conversion is quotations won over quotations decided.
 * (It used to count accepted quotations as revenue.)
 */
@Injectable()
export class SalesAnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectRepository(Quotation)
    private readonly quotationRepo: Repository<Quotation>,
    @InjectRepository(PriceListItem)
    private readonly priceList: Repository<PriceListItem>,
    @InjectRepository(Customer)
    private readonly customers: Repository<Customer>,
    @InjectRepository(Item)
    private readonly items: Repository<Item>,
  ) {}

  /** Year to date against the same span last year, the last 12 months, and the mix. */
  async getDashboard(): Promise<SalesAnalyticsDashboard> {
    const now = new Date();
    const yearStart = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    const lastYearStart = new Date(Date.UTC(now.getUTCFullYear() - 1, 0, 1));
    const lastYearSameDay = new Date(now.getTime() - 365 * DAY);
    const twelveMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
    const all = await bookedOrders(
      this.prisma,
      lastYearStart < twelveMonthsAgo ? lastYearStart : twelveMonthsAgo,
    );
    const ytd = all.filter((o) => o.orderDate >= yearStart);
    const prior = all.filter((o) => o.orderDate >= lastYearStart && o.orderDate <= lastYearSameDay);

    const stats = (os: BookedOrder[]) => {
      const revenue = sum(os);
      return {
        revenue,
        orders: os.length,
        avg: os.length ? revenue / os.length : 0,
        customers: new Set(os.map((o) => o.customerId || o.customerName)).size,
      };
    };
    const a = stats(ytd);
    const b = stats(prior);
    const [convNow, convBefore] = await Promise.all([
      this.conversion(yearStart, now),
      this.conversion(lastYearStart, lastYearSameDay),
    ]);

    const months = lastMonths(12, now);
    const monthly = new Map(months.map((m) => [m, { revenue: 0, orders: 0 }]));
    for (const o of all) {
      const m = monthly.get(monthKey(o.orderDate));
      if (m) {
        m.revenue += o.net;
        m.orders += 1;
      }
    }

    const categories = await this.categoryByCode();
    const catNow = new Map<string, { revenue: number; orders: Set<string> }>();
    const catBefore = new Map<string, number>();
    const products = new Map<
      string,
      { name: string; code: string; revenue: number; units: number }
    >();
    for (const o of [...ytd, ...prior]) {
      const current = o.orderDate >= yearStart;
      for (const l of o.lines) {
        const cat = categories.get(l.itemCode) || 'Uncategorised';
        if (current) {
          const c = catNow.get(cat) ?? { revenue: 0, orders: new Set<string>() };
          c.revenue += l.net;
          c.orders.add(o.id);
          catNow.set(cat, c);
          const key = l.itemCode || l.itemName;
          const p = products.get(key) ?? {
            name: l.itemName || key,
            code: l.itemCode,
            revenue: 0,
            units: 0,
          };
          p.revenue += l.net;
          p.units += l.quantity;
          products.set(key, p);
        } else {
          catBefore.set(cat, (catBefore.get(cat) ?? 0) + l.net);
        }
      }
    }
    const regNow = new Map<string, { revenue: number; orders: number }>();
    const regBefore = new Map<string, number>();
    for (const o of ytd) {
      const k = o.region || 'Unspecified';
      const c = regNow.get(k) ?? { revenue: 0, orders: 0 };
      c.revenue += o.net;
      c.orders += 1;
      regNow.set(k, c);
    }
    for (const o of prior) {
      const k = o.region || 'Unspecified';
      regBefore.set(k, (regBefore.get(k) ?? 0) + o.net);
    }

    return {
      currentStats: {
        revenue: r0(a.revenue),
        revenueGrowth: pct(a.revenue, b.revenue),
        orders: a.orders,
        ordersGrowth: pct(a.orders, b.orders),
        avgOrderValue: r0(a.avg),
        avgOrderGrowth: pct(a.avg, b.avg),
        customers: a.customers,
        customersGrowth: pct(a.customers, b.customers),
        conversionRate: convNow,
        conversionGrowth: Math.round((convNow - convBefore) * 10) / 10,
      },
      monthlySales: months.map((m) => {
        const v = monthly.get(m)!;
        return {
          month: monthLabel(m),
          revenue: r0(v.revenue),
          orders: v.orders,
          avgOrder: v.orders ? r0(v.revenue / v.orders) : 0,
        };
      }),
      categoryData: [...catNow.entries()]
        .sort((x, y) => y[1].revenue - x[1].revenue)
        .map(([category, v], i) => ({
          category,
          revenue: r0(v.revenue),
          orders: v.orders.size,
          growth: pct(v.revenue, catBefore.get(category) ?? 0),
          color: COLORS[i % COLORS.length],
        })),
      topProducts: [...products.values()]
        .sort((x, y) => y.revenue - x.revenue)
        .slice(0, 5)
        .map((p) => ({
          name: p.name,
          code: p.code,
          revenue: r0(p.revenue),
          units: r0(p.units),
          avgPrice: p.units ? r0(p.revenue / p.units) : 0,
        })),
      regionalData: [...regNow.entries()]
        .sort((x, y) => y[1].revenue - x[1].revenue)
        .map(([region, v], i) => ({
          region,
          revenue: r0(v.revenue),
          orders: v.orders,
          growth: pct(v.revenue, regBefore.get(region) ?? 0),
          color: COLORS[i % COLORS.length],
        })),
    };
  }

  /** Products sold over the last 12 months, with the 90-day trend and stock. */
  async getProducts(): Promise<ProductAnalyticsRow[]> {
    const now = Date.now();
    const orders = await bookedOrders(this.prisma, new Date(now - 365 * DAY));
    const categories = await this.categoryByCode();
    const map = new Map<
      string,
      {
        code: string;
        name: string;
        revenue: number;
        units: number;
        recent: number;
        before: number;
        regions: Map<string, number>;
      }
    >();
    for (const o of orders) {
      const age = now - o.orderDate.getTime();
      for (const l of o.lines) {
        const key = l.itemCode || l.itemName;
        if (!key) continue;
        const p = map.get(key) ?? {
          code: l.itemCode || key,
          name: l.itemName || key,
          revenue: 0,
          units: 0,
          recent: 0,
          before: 0,
          regions: new Map(),
        };
        p.revenue += l.net;
        p.units += l.quantity;
        if (age <= 90 * DAY) p.recent += l.net;
        else if (age <= 180 * DAY) p.before += l.net;
        if (o.region) p.regions.set(o.region, (p.regions.get(o.region) ?? 0) + l.net);
        map.set(key, p);
      }
    }
    const codes = [...map.values()].map((p) => p.code).filter(Boolean);
    const stock = new Map<string, Item>();
    if (codes.length) {
      for (const it of await this.items
        .createQueryBuilder('i')
        .where('i."itemCode" IN (:...codes)', { codes })
        .getMany()) {
        stock.set(it.itemCode, it);
      }
    }
    return [...map.values()]
      .sort((x, y) => y.revenue - x.revenue)
      .map((p) => {
        const item = stock.get(p.code);
        const cost = item ? Number(item.averageCost) || Number(item.standardCost) || 0 : 0;
        const avgPrice = p.units ? p.revenue / p.units : 0;
        const topRegion = [...p.regions.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? '';
        return {
          code: p.code,
          name: p.name,
          category: categories.get(p.code) || 'Uncategorised',
          unitsSold: r0(p.units),
          revenue: r0(p.revenue),
          avgPrice: r0(avgPrice),
          stockLevel: item ? Number(item.currentStock) || 0 : 0,
          reorderPoint: item ? Number(item.reorderLevel) || 0 : 0,
          margin: cost && avgPrice ? Math.round(((avgPrice - cost) / avgPrice) * 1000) / 10 : 0,
          rating: 0,
          reviews: 0,
          returns: 0,
          returnRate: 0,
          trend: pct(p.recent, p.before),
          topRegion,
          topCustomerType: '',
        };
      });
  }

  /** Customers by booked sales over the last 12 months, with their 90-day trend. */
  async getCustomers(): Promise<CustomerAnalyticsRow[]> {
    const now = Date.now();
    const orders = await bookedOrders(this.prisma, new Date(now - 365 * DAY));
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        revenue: number;
        orders: number;
        last: number;
        recent: number;
        before: number;
        region: string;
      }
    >();
    for (const o of orders) {
      const key = o.customerId || o.customerName;
      if (!key) continue;
      const c = map.get(key) ?? {
        id: o.customerId,
        name: o.customerName || key,
        revenue: 0,
        orders: 0,
        last: 0,
        recent: 0,
        before: 0,
        region: '',
      };
      const t = o.orderDate.getTime();
      c.revenue += o.net;
      c.orders += 1;
      if (t > c.last) {
        c.last = t;
        c.region = o.region || c.region;
      }
      if (now - t <= 90 * DAY) c.recent += o.net;
      else if (now - t <= 180 * DAY) c.before += o.net;
      map.set(key, c);
    }
    const ids = [...map.values()].map((c) => c.id).filter(Boolean);
    const masters = new Map<string, Customer>();
    if (ids.length) {
      for (const c of await this.customers
        .createQueryBuilder('c')
        .where('c.id::text IN (:...ids)', { ids })
        .getMany()) {
        masters.set(c.id, c);
      }
    }
    return [...map.values()]
      .sort((x, y) => y.revenue - x.revenue)
      .map((c) => {
        const m = c.id ? masters.get(c.id) : undefined;
        return {
          code: m?.customerCode || c.id || c.name,
          customerId: c.id || undefined,
          name: c.name,
          type: m?.customerType ? String(m.customerType) : '',
          region: c.region,
          totalRevenue: r0(c.revenue),
          totalOrders: c.orders,
          avgOrderValue: c.orders ? r0(c.revenue / c.orders) : 0,
          lastOrderDate: new Date(c.last).toISOString().slice(0, 10),
          status: now - c.last <= 180 * DAY ? 'active' : 'inactive',
          trend: pct(c.recent, c.before),
        };
      });
  }

  /**
   * Monthly booked sales for the last 12 months and a 3-month forecast. A
   * past month's "predicted" is the average of the three months before it;
   * the forecast extends the least-squares trend of the last six months.
   */
  async getForecast(): Promise<ForecastRow[]> {
    const now = new Date();
    const months = lastMonths(15, now);
    const orders = await bookedOrders(this.prisma, new Date(`${months[0]}-01T00:00:00Z`));
    const byMonth = new Map(months.map((m) => [m, { revenue: 0, orders: 0 }]));
    for (const o of orders) {
      const m = byMonth.get(monthKey(o.orderDate));
      if (m) {
        m.revenue += o.net;
        m.orders += 1;
      }
    }
    const series = months.map((m) => byMonth.get(m)!.revenue);
    const rows: ForecastRow[] = months.slice(3).map((m, i) => {
      const idx = i + 3;
      const prev = series.slice(idx - 3, idx);
      return {
        period: monthLabel(m),
        predicted: r0(prev.reduce((s, v) => s + v, 0) / 3),
        actual: r0(series[idx]),
        orders: byMonth.get(m)!.orders,
        isForecast: false,
      };
    });
    // Trend over the last six complete-or-current months.
    const ys = series.slice(-6);
    const xs = ys.map((_, i) => i);
    const mx = xs.reduce((s, v) => s + v, 0) / xs.length;
    const my = ys.reduce((s, v) => s + v, 0) / ys.length;
    const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
    const slope = den ? xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / den : 0;
    for (let k = 1; k <= 3; k++) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + k, 1));
      rows.push({
        period: monthLabel(monthKey(d)),
        predicted: Math.max(0, r0(my + slope * (xs.length - 1 + k - mx))),
        actual: 0,
        orders: 0,
        isForecast: true,
      });
    }
    return rows;
  }

  /** Won quotations as a % of quotations decided (won or lost) in the span. */
  private async conversion(from: Date, to: Date): Promise<number> {
    const qs = await this.quotationRepo
      .createQueryBuilder('q')
      .where('q."quotationDate" BETWEEN :from AND :to', { from, to })
      .getMany();
    const won = qs.filter(
      (q) => q.status === QuotationStatus.ACCEPTED || q.status === QuotationStatus.CONVERTED,
    ).length;
    const lost = qs.filter(
      (q) => q.status === QuotationStatus.REJECTED || q.status === QuotationStatus.EXPIRED,
    ).length;
    return won + lost ? Math.round((won / (won + lost)) * 1000) / 10 : 0;
  }

  private async categoryByCode(): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    for (const p of await this.priceList.find()) {
      if (p.productCode && p.category && !map.has(p.productCode))
        map.set(p.productCode, p.category);
    }
    return map;
  }
}
