import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  DETAIL_ROW_REPORTS,
  SHIPMENT_COLUMNS,
  WORK_ORDER_MATERIAL_SQL,
} from './report-detail-rows';
import { daysOf, inPeriod, periodStart, ReportPeriod, reportPeriod } from './report-period';

/** The day an inspection counts for. */
const INSPECTED_ON = 'COALESCE("completedAt","createdAt")';

type Row = Record<string, unknown>;
type Payload = Record<string, unknown>;

/** What a report detail page renders: KPI payload, or rows plus a summary. */
export interface LiveReport {
  title: string;
  category: string;
  payload: Payload;
}

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : 0;
};
const round = (v: number, digits = 1): number => {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
};
const pct = (part: number, whole: number): number => (whole > 0 ? round((part / whole) * 100) : 0);
const day = (v: unknown): string =>
  v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : '';

/**
 * Report pages under /reports compute their figures from the live module
 * tables of the caller's company instead of a stored snapshot. Every query
 * filters on "companyId" = $1, the company TenantContext resolved for the
 * request, so a report never reads another company's rows.
 *
 * A key with no live definition falls back to the stored dataset (see
 * ReportDatasetService). A table that a deployment has not migrated yet yields
 * an empty report instead of an error.
 */
@Injectable()
export class ReportLiveService {
  private readonly logger = new Logger(ReportLiveService.name);

  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  private readonly reports: Record<
    string,
    {
      title: string;
      category: string;
      build: (c: string, period?: ReportPeriod) => Promise<Payload>;
    }
  > = {
    'sales.orders': {
      title: 'Order Fulfillment',
      category: 'sales',
      build: (c) => this.salesOrders(c),
    },
    'sales.orders.status': {
      title: 'Orders by Status',
      category: 'sales',
      build: (c) => this.salesOrderRows(c),
    },
    'sales.quotations': {
      title: 'Quotation Analysis',
      category: 'sales',
      build: (c) => this.quotations(c),
    },
    'sales.quotations.status': {
      title: 'Quotations by Status',
      category: 'sales',
      build: (c) => this.quotationRows(c),
    },
    'sales.performance': {
      title: 'Sales Performance',
      category: 'sales',
      build: (c) => this.salesPerformance(c),
    },
    'sales.today': { title: "Today's Sales", category: 'sales', build: (c) => this.salesToday(c) },
    'crm.leads': { title: 'Lead Analysis', category: 'crm', build: (c) => this.leads(c) },
    'crm.pipeline': { title: 'Sales Pipeline', category: 'crm', build: (c) => this.pipeline(c) },
    'crm.customers': { title: 'Customer Growth', category: 'crm', build: (c) => this.customers(c) },
    'finance.ar-aging': { title: 'AR Aging', category: 'finance', build: (c) => this.arAging(c) },
    'finance.ar-aging.bucket': {
      title: 'AR Aging Invoices',
      category: 'finance',
      build: (c) => this.arRows(c),
    },
    'finance.ap-aging': { title: 'AP Aging', category: 'finance', build: (c) => this.apAging(c) },
    'finance.ap-aging.bucket': {
      title: 'AP Aging Bills',
      category: 'finance',
      build: (c) => this.apRows(c),
    },
    'accounts.expense-claims': {
      title: 'Expense Claims',
      category: 'accounts',
      build: (c, p) => this.expenseClaims(c, p),
    },
    'accounts.petty-cash': {
      title: 'Petty Cash',
      category: 'accounts',
      build: (c, p) => this.pettyCash(c, p),
    },
    'inventory.stock': {
      title: 'Stock Availability',
      category: 'inventory',
      build: (c) => this.stock(c),
    },
    'inventory.current-stock': {
      title: 'Current Stock',
      category: 'inventory',
      build: (c) => this.currentStock(c),
    },
    'inventory.valuation': {
      title: 'Inventory Valuation',
      category: 'inventory',
      build: (c) => this.valuation(c),
    },
    'inventory.movement': {
      title: 'Stock Movement',
      category: 'inventory',
      build: (c) => this.movement(c),
    },
    'inventory.aging': { title: 'Stock Aging', category: 'inventory', build: (c) => this.aging(c) },
    'production.work-orders': {
      title: 'Work Orders',
      category: 'production',
      build: (c) => this.workOrders(c),
    },
    'production.active-wo': {
      title: 'Active Work Orders',
      category: 'production',
      build: (c) => this.activeWorkOrders(c),
    },
    'production.performance': {
      title: 'Production Performance',
      category: 'production',
      build: (c) => this.productionPerformance(c),
    },
    'production.material-consumption': {
      title: 'Material Consumption',
      category: 'production',
      build: (c) => this.materialConsumption(c),
    },
    'procurement.po': {
      title: 'Purchase Orders',
      category: 'procurement',
      build: (c) => this.purchaseOrders(c),
    },
    'procurement.spend-analysis': {
      title: 'Spend Analysis',
      category: 'procurement',
      build: (c) => this.spend(c),
    },
    'procurement.vendor-performance': {
      title: 'Vendor Performance',
      category: 'procurement',
      build: (c) => this.vendorPerformance(c),
    },
    'quality.inspections': {
      title: 'Inspection Results',
      category: 'quality',
      build: (c) => this.inspections(c),
    },
    'quality.inspections.type': {
      title: 'Inspections',
      category: 'quality',
      build: (c) => this.inspectionRows(c),
    },
    'quality.ncr-capa': { title: 'NCR & CAPA', category: 'quality', build: (c) => this.ncrCapa(c) },
    'quality.dashboard': {
      title: 'Quality Dashboard',
      category: 'quality',
      build: (c, p) => this.qualityDashboard(c, p),
    },
    'hr.headcount': { title: 'Headcount', category: 'hr', build: (c) => this.headcount(c) },
    'hr.attendance': {
      title: 'Attendance',
      category: 'hr',
      build: (c, p) => this.attendance(c, p),
    },
    'hr.leave': { title: 'Leave', category: 'hr', build: (c, p) => this.leave(c, p) },
    'hr.payroll': { title: 'Payroll', category: 'hr', build: (c) => this.payroll(c) },
    'hr.performance': { title: 'Performance', category: 'hr', build: (c) => this.performance(c) },
    'logistics.shipping': {
      title: 'Shipping',
      category: 'logistics',
      build: (c, p) => this.shipping(c, p),
    },
    'logistics.fleet': { title: 'Fleet', category: 'logistics', build: (c) => this.fleet(c) },
    'after-sales.service-calls': {
      title: 'Service Calls',
      category: 'after-sales',
      build: (c, p) => this.serviceCalls(c, p),
    },
    'after-sales.warranty': {
      title: 'Warranty Claims',
      category: 'after-sales',
      build: (c) => this.warranty(c),
    },
    'after-sales.satisfaction': {
      title: 'Customer Satisfaction',
      category: 'after-sales',
      build: (c) => this.satisfaction(c),
    },
    'project-management.performance': {
      title: 'Project Performance',
      category: 'project-management',
      build: (c) => this.projects(c),
    },
    'analytics.overview': {
      title: 'Analytics Overview',
      category: 'analytics',
      build: (c, period) => this.analyticsOverview(c, daysOf(period)),
    },
    'project-management.resources': {
      title: 'Resource Allocation',
      category: 'project-management',
      build: (c) => this.resources(c),
    },
    // Drill-down row lists (see report-detail-rows.ts).
    ...Object.fromEntries(
      Object.entries(DETAIL_ROW_REPORTS).map(([key, def]) => [
        key,
        {
          title: def.title,
          category: def.category,
          build: (c: string) => def.build((sql) => this.rows(sql, c)),
        },
      ]),
    ),
  };

  /** Report keys with a live definition. */
  keys(): string[] {
    return Object.keys(this.reports);
  }

  has(reportKey: string): boolean {
    return reportKey in this.reports;
  }

  async build(companyId: string, reportKey: string, period?: string): Promise<LiveReport | null> {
    const def = this.reports[reportKey];
    if (!def) return null;
    const payload = await def.build(companyId, period ? reportPeriod(period) : undefined);
    return { title: def.title, category: def.category, payload };
  }

  // ---------------------------------------------------------------- helpers

  /** Rows of a company-filtered query; [] when the table is not there. */
  private async rows(sql: string, companyId: string): Promise<Row[]> {
    try {
      return await this.ds.query(sql, [companyId]);
    } catch (err) {
      const code = (err as { code?: string }).code;
      // 42P01 undefined table, 42703 undefined column: module not migrated here.
      if (code === '42P01' || code === '42703') {
        this.logger.warn(`report query skipped: ${(err as Error).message}`);
        return [];
      }
      throw err;
    }
  }

  private async one(sql: string, companyId: string): Promise<Row> {
    return (await this.rows(sql, companyId))[0] ?? {};
  }

  // -------------------------------------------------------------- analytics

  /** Headline metrics (the last `days` against as many before) and monthly trends. */
  private async analyticsOverview(c: string, days: number): Promise<Payload> {
    const cur = `>= now() - interval '${days} days'`;
    const prev = `BETWEEN now() - interval '${2 * days} days' AND now() - interval '${days} days'`;
    const so = await this.one(
      `SELECT COALESCE(sum("totalAmount") FILTER (WHERE "orderDate" ${cur}),0) rev,
         COALESCE(sum("totalAmount") FILTER (WHERE "orderDate" ${prev}),0) rev_prev,
         count(*) FILTER (WHERE "orderDate" ${cur}) orders, count(*) FILTER (WHERE "orderDate" ${prev}) orders_prev,
         count(DISTINCT "customerId") FILTER (WHERE "orderDate" ${cur}) cust,
         count(DISTINCT "customerId") FILTER (WHERE "orderDate" ${prev}) cust_prev,
         count(*) FILTER (WHERE "deliveredAt" ${cur}) deliv,
         count(*) FILTER (WHERE "deliveredAt" ${cur} AND "deliveredAt" <= COALESCE("promisedDeliveryDate","requestedDeliveryDate","deliveredAt")) deliv_ok,
         count(*) FILTER (WHERE "deliveredAt" ${prev}) deliv_p,
         count(*) FILTER (WHERE "deliveredAt" ${prev} AND "deliveredAt" <= COALESCE("promisedDeliveryDate","requestedDeliveryDate","deliveredAt")) deliv_ok_p
       FROM sales_orders WHERE "companyId" = $1 AND status NOT IN ('cancelled','draft')`,
      c,
    );
    const wo = await this.one(
      `SELECT COALESCE(sum("producedQuantity") FILTER (WHERE "completedAt" ${cur}),0) out,
         COALESCE(sum("producedQuantity") FILTER (WHERE "completedAt" ${prev}),0) out_prev,
         COALESCE(sum("plannedQuantity") FILTER (WHERE "completedAt" ${cur}),0) plan,
         COALESCE(sum("plannedQuantity") FILTER (WHERE "completedAt" ${prev}),0) plan_prev
       FROM work_orders WHERE "companyId" = $1`,
      c,
    );
    const change = (a: number, b: number) => (b > 0 ? round(((a - b) / b) * 100) : 0);
    const eff = pct(num(wo.out), num(wo.plan));
    const effPrev = pct(num(wo.out_prev), num(wo.plan_prev));
    const ful = pct(num(so.deliv_ok), num(so.deliv));
    const fulPrev = pct(num(so.deliv_ok_p), num(so.deliv_p));
    const months = await this.rows(
      `SELECT to_char(m, 'Mon YY') AS date,
         (SELECT COALESCE(sum("totalAmount"),0) FROM sales_orders o WHERE o."companyId" = $1
            AND o.status NOT IN ('cancelled','draft') AND date_trunc('month', o."orderDate") = m) revenue,
         (SELECT count(*) FROM sales_orders o WHERE o."companyId" = $1
            AND o.status NOT IN ('cancelled','draft') AND date_trunc('month', o."orderDate") = m) orders,
         (SELECT COALESCE(sum("producedQuantity"),0) FROM work_orders w WHERE w."companyId" = $1
            AND date_trunc('month', w."completedAt") = m) production,
         (SELECT count(*) FROM stock_entries e WHERE e."companyId" = $1
            AND date_trunc('month', e."postingDate") = m) inventory
       FROM generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m
       ORDER BY m`,
      c,
    );
    const categories = await this.rows(
      `SELECT COALESCE(it.category, 'Other') name, sum(i."lineTotal") value
       FROM sales_order_items i JOIN sales_orders o ON o.id = i."orderId"
       LEFT JOIN items it ON it.id::text = i."itemId"
       WHERE o."companyId" = $1 AND o.status NOT IN ('cancelled','draft') AND o."orderDate" ${cur}
       GROUP BY 1 ORDER BY 2 DESC NULLS LAST LIMIT 6`,
      c,
    );
    const regions = await this.rows(
      `SELECT COALESCE(NULLIF("shippingAddress"->>'state',''), 'Unknown') region,
         COALESCE(sum("totalAmount") FILTER (WHERE "orderDate" ${cur}),0) sales,
         COALESCE(sum("totalAmount") FILTER (WHERE "orderDate" ${prev}),0) prev
       FROM sales_orders WHERE "companyId" = $1 AND status NOT IN ('cancelled','draft')
         AND "orderDate" >= now() - interval '${2 * days} days'
       GROUP BY 1 ORDER BY 2 DESC LIMIT 8`,
      c,
    );
    const palette = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#14b8a6'];
    return {
      metrics: {
        revenue: { value: num(so.rev), change: change(num(so.rev), num(so.rev_prev)) },
        orders: { value: num(so.orders), change: change(num(so.orders), num(so.orders_prev)) },
        production: { value: num(wo.out), change: change(num(wo.out), num(wo.out_prev)) },
        customers: { value: num(so.cust), change: change(num(so.cust), num(so.cust_prev)) },
        efficiency: { value: eff, change: round(eff - effPrev) },
        fulfillment: { value: ful, change: round(ful - fulPrev) },
      },
      timeSeriesData: months.map((m) => ({
        date: m.date,
        revenue: num(m.revenue),
        orders: num(m.orders),
        production: num(m.production),
        inventory: num(m.inventory),
      })),
      categoryData: categories.map((x, i) => ({
        name: x.name,
        value: num(x.value),
        color: palette[i % palette.length],
      })),
      regionalData: regions.map((r) => ({
        region: r.region,
        sales: num(r.sales),
        growth: change(num(r.sales), num(r.prev)),
      })),
      performanceData: [
        { category: 'On-time delivery', current: ful, target: 95, previous: fulPrev },
        { category: 'Production efficiency', current: eff, target: 90, previous: effPrev },
      ],
    };
  }

  // ------------------------------------------------------------------ sales

  private async salesOrders(c: string): Promise<Payload> {
    const r = await this.one(
      `SELECT count(*) total,
         count(*) FILTER (WHERE status IN ('draft','confirmed','approved','in_production','ready_for_dispatch','handover_pending','handover_accepted')) pending,
         count(*) FILTER (WHERE status = 'shipped') shipped,
         count(*) FILTER (WHERE status IN ('delivered','completed')) delivered,
         count(*) FILTER (WHERE "deliveredAt" IS NOT NULL) delivered_dated,
         count(*) FILTER (WHERE "deliveredAt" IS NOT NULL
           AND "deliveredAt" <= COALESCE("promisedDeliveryDate","requestedDeliveryDate","deliveredAt")) on_time
       FROM sales_orders WHERE "companyId" = $1 AND status <> 'cancelled'`,
      c,
    );
    return {
      totalOrders: num(r.total),
      pendingOrders: num(r.pending),
      shippedOrders: num(r.shipped),
      deliveredOrders: num(r.delivered),
      onTimeDelivery: pct(num(r.on_time), num(r.delivered_dated)),
    };
  }

  private async salesOrderRows(c: string): Promise<Payload> {
    const rows = await this.rows(
      `SELECT id, "orderNumber", "orderDate", "customerName", "totalAmount", status
       FROM sales_orders WHERE "companyId" = $1 ORDER BY "orderDate" DESC NULLS LAST LIMIT 500`,
      c,
    );
    const label = (s: string) =>
      ['shipped'].includes(s)
        ? 'Shipped'
        : ['delivered', 'completed'].includes(s)
          ? 'Delivered'
          : s === 'cancelled'
            ? 'Cancelled'
            : 'Pending';
    return {
      rows: rows.map((r) => ({
        id: r.id,
        number: r.orderNumber,
        date: day(r.orderDate),
        customer: r.customerName,
        value: num(r.totalAmount),
        status: label(String(r.status)),
      })),
    };
  }

  private async quotations(c: string): Promise<Payload> {
    const r = await this.one(
      `SELECT count(*) total, COALESCE(sum("totalAmount"),0) value,
         count(*) FILTER (WHERE status IN ('accepted','converted')) accepted,
         count(*) FILTER (WHERE status IN ('rejected','expired')) rejected,
         count(*) FILTER (WHERE status IN ('draft','sent','under_review')) pending
       FROM sales_quotations WHERE "companyId" = $1`,
      c,
    );
    const decided = num(r.accepted) + num(r.rejected);
    return {
      totalQuotes: num(r.total),
      totalValue: num(r.value),
      accepted: num(r.accepted),
      rejected: num(r.rejected),
      pending: num(r.pending),
      conversionRate: pct(num(r.accepted), decided),
    };
  }

  private async quotationRows(c: string): Promise<Payload> {
    const rows = await this.rows(
      `SELECT id, "quotationNumber", "quotationDate", "customerName", "totalAmount", status
       FROM sales_quotations WHERE "companyId" = $1 ORDER BY "quotationDate" DESC NULLS LAST LIMIT 500`,
      c,
    );
    const label = (s: string) =>
      ['accepted', 'converted'].includes(s)
        ? 'Accepted'
        : ['rejected', 'expired'].includes(s)
          ? 'Rejected'
          : 'Pending';
    return {
      rows: rows.map((r) => ({
        id: r.id,
        number: r.quotationNumber,
        date: day(r.quotationDate),
        customer: r.customerName,
        value: num(r.totalAmount),
        status: label(String(r.status)),
      })),
    };
  }

  private async salesPerformance(c: string): Promise<Payload> {
    const t = await this.one(
      `SELECT count(*) orders, COALESCE(sum("totalAmount"),0) revenue
       FROM sales_orders WHERE "companyId" = $1 AND status <> 'cancelled' AND status <> 'draft'`,
      c,
    );
    const products = await this.rows(
      `SELECT COALESCE(i."itemCode", i."itemName") id, i."itemName" name,
              sum(i."lineTotal") revenue, sum(i.quantity) units
       FROM sales_order_items i JOIN sales_orders o ON o.id = i."orderId"
       WHERE o."companyId" = $1 AND o.status NOT IN ('cancelled','draft')
       GROUP BY 1, 2 ORDER BY revenue DESC NULLS LAST LIMIT 10`,
      c,
    );
    const people = await this.rows(
      `SELECT COALESCE("salesPersonId","salesPersonName",'unassigned') id,
              COALESCE("salesPersonName",'Unassigned') name,
              sum("totalAmount") revenue, count(*) orders
       FROM sales_orders WHERE "companyId" = $1 AND status NOT IN ('cancelled','draft')
       GROUP BY 1, 2 ORDER BY revenue DESC NULLS LAST LIMIT 10`,
      c,
    );
    const orders = num(t.orders);
    return {
      totalRevenue: num(t.revenue),
      totalOrders: orders,
      avgOrderValue: orders ? round(num(t.revenue) / orders, 0) : 0,
      topProducts: products.map((p) => ({
        id: String(p.id),
        name: p.name,
        revenue: num(p.revenue),
        units: num(p.units),
      })),
      topSalespeople: people.map((p) => ({
        id: String(p.id),
        name: p.name,
        revenue: num(p.revenue),
        orders: num(p.orders),
      })),
    };
  }

  private async salesToday(c: string): Promise<Payload> {
    const rows = await this.rows(
      `SELECT "orderNumber", "customerName", "totalAmount", status, "createdAt"
       FROM sales_orders WHERE "companyId" = $1 AND "orderDate"::date = CURRENT_DATE
       ORDER BY "createdAt" DESC`,
      c,
    );
    return {
      rows: rows.map((r) => ({
        orderNumber: r.orderNumber,
        customer: r.customerName,
        amount: num(r.totalAmount),
        status: r.status,
        time: r.createdAt instanceof Date ? r.createdAt.toISOString().slice(11, 16) : '',
      })),
      summary: { orders: rows.length, revenue: rows.reduce((s, r) => s + num(r.totalAmount), 0) },
    };
  }

  // -------------------------------------------------------------------- crm

  private async leads(c: string): Promise<Payload> {
    const r = await this.one(
      `SELECT count(*) total,
         count(*) FILTER (WHERE "createdAt" >= date_trunc('month', now())) new_month,
         count(*) FILTER (WHERE status IN ('qualified','proposal','negotiation','won')) qualified,
         count(*) FILTER (WHERE status = 'won') won
       FROM crm_leads WHERE "companyId" = $1`,
      c,
    );
    const camp = await this.one(
      `SELECT count(*) FILTER (WHERE lower(status) IN ('active','running','in progress')) active,
              COALESCE(sum(COALESCE("actualCost", spent::float, 0)),0) cost
       FROM crm_campaigns WHERE "companyId" = $1`,
      c,
    );
    const sources = await this.rows(
      `SELECT COALESCE(NULLIF(trim("leadSource"), ''), 'Unknown') source,
              count(*) total,
              count(*) FILTER (WHERE status = 'won') won,
              count(*) FILTER (WHERE status = 'lost') lost
       FROM crm_leads WHERE "companyId" = $1
       GROUP BY 1 ORDER BY 2 DESC, 1`,
      c,
    );
    // Open leads by status, with how long they have sat since their last change.
    const statuses = await this.rows(
      `SELECT status, count(*) total,
              avg(EXTRACT(EPOCH FROM (now() - "updatedAt")) / 86400) FILTER (WHERE status NOT IN ('won','lost')) idle_days
       FROM crm_leads WHERE "companyId" = $1
       GROUP BY status`,
      c,
    );
    const total = num(r.total);
    const order = ['new', 'contacted', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];
    const bySource = sources.map((x) => ({
      source: String(x.source),
      count: num(x.total),
      share: pct(num(x.total), total),
      won: num(x.won),
      conversionRate: pct(num(x.won), num(x.won) + num(x.lost)),
    }));
    const byStatus = statuses
      .map((x) => ({
        status: String(x.status),
        count: num(x.total),
        share: pct(num(x.total), total),
        avgIdleDays: x.idle_days == null ? null : round(num(x.idle_days)),
      }))
      .sort(
        (a, b) => ((order.indexOf(a.status) + 99) % 99) - ((order.indexOf(b.status) + 99) % 99),
      );
    const closedSources = bySource.filter((x) => x.won > 0);
    const bestSource =
      closedSources.sort((a, b) => b.conversionRate - a.conversionRate || b.count - a.count)[0] ??
      null;
    const slowest =
      byStatus
        .filter((x) => x.avgIdleDays !== null)
        .sort((a, b) => (b.avgIdleDays ?? 0) - (a.avgIdleDays ?? 0))[0] ?? null;
    return {
      totalLeads: total,
      newLeads: num(r.new_month),
      qualifiedCount: num(r.qualified),
      conversionRate: pct(num(r.won), total),
      activeCampaigns: num(camp.active),
      costPerLead: total ? round(num(camp.cost) / total, 0) : 0,
      bySource,
      byStatus,
      bestSource: bestSource
        ? {
            source: bestSource.source,
            conversionRate: bestSource.conversionRate,
            won: bestSource.won,
          }
        : null,
      slowestStatus: slowest
        ? { status: slowest.status, avgIdleDays: slowest.avgIdleDays, count: slowest.count }
        : null,
    };
  }

  private async pipeline(c: string): Promise<Payload> {
    const r = await this.one(
      `SELECT
         COALESCE(sum(amount) FILTER (WHERE stage NOT IN ('closed_won','closed_lost','won','lost')),0) open_value,
         count(*) FILTER (WHERE stage NOT IN ('closed_won','closed_lost','won','lost')) open_deals,
         COALESCE(sum(amount * COALESCE(probability,0) / 100.0) FILTER (WHERE stage NOT IN ('closed_won','closed_lost','won','lost')),0) weighted,
         count(*) FILTER (WHERE stage IN ('closed_won','won')) won,
         count(*) FILTER (WHERE stage IN ('closed_lost','lost')) lost,
         avg(EXTRACT(EPOCH FROM ("actualCloseDate" - "createdAt")) / 86400) FILTER (WHERE stage IN ('closed_won','won') AND "actualCloseDate" IS NOT NULL) cycle_days
       FROM crm_opportunities WHERE "companyId" = $1 AND COALESCE("isActive", true)`,
      c,
    );
    const open = num(r.open_deals);
    return {
      totalPipeline: num(r.open_value),
      openDeals: open,
      avgDealSize: open ? round(num(r.open_value) / open, 0) : 0,
      winRate: pct(num(r.won), num(r.won) + num(r.lost)),
      weightedValue: round(num(r.weighted), 0),
      pipelineVelocity: round(num(r.cycle_days), 0),
    };
  }

  private async customers(c: string): Promise<Payload> {
    const r = await this.one(
      `SELECT count(*) total,
         count(*) FILTER (WHERE "createdAt" >= now() - interval '90 days') new_q,
         count(*) FILTER (WHERE "createdAt" < now() - interval '90 days') before_q,
         count(*) FILTER (WHERE lower(status::text) IN ('inactive','blocked','closed')) lost,
         COALESCE(avg("totalSales"),0) ltv
       FROM customers WHERE "companyId" = $1`,
      c,
    );
    const total = num(r.total);
    const churn = pct(num(r.lost), total);
    return {
      totalCustomers: total,
      newCustomers: num(r.new_q),
      churnRate: churn,
      ltv: round(num(r.ltv), 0),
      retentionRate: total ? round(100 - churn) : 0,
      growthRate: pct(num(r.new_q), num(r.before_q)),
    };
  }

  // ---------------------------------------------------------------- finance

  private bucket(days: number): string {
    if (days <= 0) return 'Current';
    if (days <= 30) return '1-30 Days';
    if (days <= 60) return '31-60 Days';
    if (days <= 90) return '61-90 Days';
    return '90+ Days';
  }

  private buckets(items: Array<{ amount: number; age: number }>): Payload[] {
    const order = ['Current', '1-30 Days', '31-60 Days', '61-90 Days', '90+ Days'];
    return order.map((b) => {
      const inB = items.filter((i) => this.bucket(i.age) === b);
      return { bucket: b, amount: inB.reduce((s, i) => s + i.amount, 0), count: inB.length };
    });
  }

  private async openReceivables(c: string): Promise<Row[]> {
    return this.rows(
      `SELECT "invoiceNumber", "customerName", "invoiceDate", "dueDate", "amountDue", status,
              GREATEST(0, CURRENT_DATE - "dueDate"::date) age,
              (SELECT i.id FROM invoices i WHERE i."companyId"::text = $1
                 AND i."invoiceNumber" = sales_invoices."invoiceNumber" LIMIT 1) invoice_id
       FROM sales_invoices WHERE "companyId" = $1 AND COALESCE("amountDue",0) > 0
         AND lower(status) NOT IN ('void','voided','cancelled','draft','paid')`,
      c,
    );
  }

  private async arAging(c: string): Promise<Payload> {
    const inv = (await this.openReceivables(c)).map((r) => ({
      customer: String(r.customerName ?? ''),
      amount: num(r.amountDue),
      age: num(r.age),
    }));
    const total = inv.reduce((s, i) => s + i.amount, 0);
    const overdue = inv.filter((i) => i.age > 0).reduce((s, i) => s + i.amount, 0);
    const recent = await this.one(
      `SELECT COALESCE(sum("totalAmount"),0) v, COALESCE(sum("amountDue"),0) due FROM sales_invoices
         WHERE "companyId" = $1 AND "invoiceDate" >= now() - interval '90 days'
           AND lower(status) NOT IN ('void','voided','cancelled','draft')`,
      c,
    );
    const sales90 = num(recent.v);
    const byCustomer = new Map<string, { current: number; overdue: number; days: number }>();
    for (const i of inv) {
      const e = byCustomer.get(i.customer) ?? { current: 0, overdue: 0, days: 0 };
      if (i.age > 0) e.overdue += i.amount;
      else e.current += i.amount;
      e.days = Math.max(e.days, i.age);
      byCustomer.set(i.customer, e);
    }
    return {
      totalAR: total,
      overdueAmount: overdue,
      dso: sales90 > 0 ? round((total / sales90) * 90, 0) : 0,
      collectionRate: pct(sales90 - num(recent.due), sales90),
      agingBuckets: this.buckets(inv),
      topDebtors: [...byCustomer.entries()]
        .map(([customer, e]) => ({ customer, ...e, total: e.current + e.overdue }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 10),
    };
  }

  private async arRows(c: string): Promise<Payload> {
    return {
      rows: (await this.openReceivables(c)).map((r) => ({
        id: r.invoiceNumber,
        // The invoice screen opens by id; null when the invoice is not in finance.
        invoiceId: r.invoice_id ?? null,
        customer: r.customerName,
        invoiceDate: day(r.invoiceDate),
        dueDate: day(r.dueDate),
        amount: num(r.amountDue),
        age: num(r.age),
        status: num(r.age) > 0 ? 'Overdue' : 'Current',
        bucket: this.bucket(num(r.age)),
      })),
    };
  }

  private async openPayables(c: string): Promise<Row[]> {
    return this.rows(
      `SELECT id, "internalInvoiceNumber", "vendorId", "vendorName", "invoiceDate", "dueDate", "balanceAmount",
              GREATEST(0, CURRENT_DATE - "dueDate"::date) age
       FROM purchase_invoices WHERE "companyId" = $1 AND COALESCE("balanceAmount",0) > 0
         AND lower(status::text) NOT IN ('cancelled','rejected','draft','paid')`,
      c,
    );
  }

  private async apAging(c: string): Promise<Payload> {
    const bills = (await this.openPayables(c)).map((r) => ({
      id: String(r.vendorId ?? r.vendorName ?? ''),
      vendor: String(r.vendorName ?? ''),
      amount: num(r.balanceAmount),
      age: num(r.age),
    }));
    const byVendor = new Map<string, { id: string; current: number; overdue: number }>();
    for (const b of bills) {
      const e = byVendor.get(b.vendor) ?? { id: b.id, current: 0, overdue: 0 };
      if (b.age > 0) e.overdue += b.amount;
      else e.current += b.amount;
      byVendor.set(b.vendor, e);
    }
    return {
      totalAP: bills.reduce((s, b) => s + b.amount, 0),
      overdueAmount: bills.filter((b) => b.age > 0).reduce((s, b) => s + b.amount, 0),
      agingBuckets: this.buckets(bills),
      topVendors: [...byVendor.entries()]
        .map(([vendor, e]) => ({ vendor, ...e, total: e.current + e.overdue }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 10),
    };
  }

  private async apRows(c: string): Promise<Payload> {
    return {
      rows: (await this.openPayables(c)).map((r) => ({
        id: r.internalInvoiceNumber,
        billId: r.id,
        vendor: r.vendorName,
        date: day(r.invoiceDate),
        dueDate: day(r.dueDate),
        amount: num(r.balanceAmount),
        status: num(r.age) > 0 ? 'Overdue' : 'Current',
        bucket: this.bucket(num(r.age)),
      })),
    };
  }

  private async expenseClaims(c: string, period: ReportPeriod = 'all'): Promise<Payload> {
    const claims = await this.rows(
      `SELECT "employeeId", "employeeName", category, "totalAmount", status::text status, "claimDate", "approvedDate", "paidDate"
       FROM expense_claims WHERE "companyId" = $1 AND ${inPeriod('"claimDate"', period)}`,
      c,
    );
    const group = <K extends string>(key: (r: Row) => K) => {
      const m = new Map<K, { count: number; amount: number }>();
      for (const r of claims) {
        const e = m.get(key(r)) ?? { count: 0, amount: 0 };
        e.count++;
        e.amount += num(r.totalAmount);
        m.set(key(r), e);
      }
      return m;
    };
    const processed = claims.filter((r) => r.approvedDate && r.claimDate);
    const avgDays = processed.length
      ? processed.reduce(
          (s, r) =>
            s +
            (new Date(String(r.approvedDate)).getTime() - new Date(String(r.claimDate)).getTime()) /
              864e5,
          0,
        ) / processed.length
      : 0;
    const byEmp = new Map<string, { name: string; claims: number; amount: number }>();
    for (const r of claims) {
      const k = String(r.employeeId ?? r.employeeName);
      const e = byEmp.get(k) ?? { name: String(r.employeeName ?? ''), claims: 0, amount: 0 };
      e.claims++;
      e.amount += num(r.totalAmount);
      byEmp.set(k, e);
    }
    return {
      totalClaims: claims.length,
      totalAmount: claims.reduce((s, r) => s + num(r.totalAmount), 0),
      pendingClaims: claims.filter((r) => ['pending', 'draft'].includes(String(r.status))).length,
      avgProcessingTime: round(avgDays),
      byStatus: [...group((r) => String(r.status)).entries()].map(([status, e]) => ({
        status,
        ...e,
      })),
      byCategory: [...group((r) => String(r.category ?? 'Other')).entries()].map(
        ([category, e]) => ({
          id: category,
          category,
          ...e,
        }),
      ),
      topClaimants: [...byEmp.entries()]
        .map(([id, e]) => ({ id, name: e.name, dept: '', claims: e.claims, amount: e.amount }))
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 10),
    };
  }

  private async pettyCash(c: string, period: ReportPeriod = 'all'): Promise<Payload> {
    const tx = await this.rows(
      `SELECT id, custodian, amount, date, purpose, category, status::text status
       FROM petty_cash WHERE "companyId" = $1 AND ${inPeriod('date', period)}
       ORDER BY date DESC NULLS LAST`,
      c,
    );
    // What was in the box before the period began.
    const start = periodStart(period);
    const before = start
      ? await this.one(
          `SELECT COALESCE(sum(CASE WHEN lower(COALESCE(category,'')) = 'replenishment' THEN amount ELSE -amount END),0) v
           FROM petty_cash WHERE "companyId" = $1 AND status::text = 'approved' AND date < ${start}`,
          c,
        )
      : { v: 0 };
    const opening = num(before.v);
    // Replenishments (category "Replenishment") fund the float; every other
    // approved row is money paid out of it.
    const approved = tx.filter((t) => t.status === 'approved');
    const isRepl = (t: Row) => String(t.category ?? '').toLowerCase() === 'replenishment';
    const disbursed = approved.filter((t) => !isRepl(t)).reduce((s, t) => s + num(t.amount), 0);
    const replenished = approved.filter(isRepl).reduce((s, t) => s + num(t.amount), 0);
    const byCat = new Map<string, { amount: number; count: number }>();
    for (const t of approved.filter((x) => !isRepl(x))) {
      const k = String(t.category ?? 'Other');
      const e = byCat.get(k) ?? { amount: 0, count: 0 };
      e.amount += num(t.amount);
      e.count++;
      byCat.set(k, e);
    }
    return {
      openingBalance: round(opening, 2),
      totalDisbursed: disbursed,
      totalReplenished: replenished,
      closingBalance: round(opening + replenished - disbursed, 2),
      transactionCount: tx.length,
      byCategory: [...byCat.entries()].map(([category, e]) => ({ id: category, category, ...e })),
      recentTransactions: tx.slice(0, 20).map((t) => ({
        id: t.id,
        date: day(t.date),
        description: t.purpose,
        amount: num(t.amount),
        custodian: t.custodian,
      })),
    };
  }

  // -------------------------------------------------------------- inventory

  /**
   * Items are counted company-wide, so their balances (one per warehouse,
   * location or batch) are summed first: an item is out of stock only when
   * it has none anywhere, and low when its total is at or below the sum of
   * its reorder levels (or every balance is flagged below reorder level).
   */
  private async stock(c: string): Promise<Payload> {
    const r = await this.one(
      `WITH items AS (
         SELECT "itemId", COALESCE(sum("availableQuantity"),0) qty, COALESCE(sum("reorderLevel"),0) reorder,
                bool_and("belowReorderLevel") all_below, COALESCE(sum("stockValue"),0) value
         FROM stock_balances WHERE "companyId" = $1 GROUP BY "itemId")
       SELECT count(*) items,
         count(*) FILTER (WHERE qty > 0 AND ((reorder > 0 AND qty <= reorder) OR (reorder <= 0 AND all_below))) low,
         count(*) FILTER (WHERE qty <= 0) out_of_stock,
         COALESCE(sum(value),0) value
       FROM items`,
      c,
    );
    return {
      totalItems: num(r.items),
      lowStock: num(r.low),
      outOfStock: num(r.out_of_stock),
      totalValue: num(r.value),
    };
  }

  private async currentStock(c: string): Promise<Payload> {
    const rows = await this.rows(
      `SELECT "itemCode", "itemName", "itemCategory", "availableQuantity", "reorderLevel", "warehouseName", "belowReorderLevel"
       FROM stock_balances WHERE "companyId" = $1 ORDER BY "itemCode" LIMIT 1000`,
      c,
    );
    return {
      rows: rows.map((r) => ({
        sku: r.itemCode,
        name: r.itemName,
        category: r.itemCategory,
        quantity: num(r.availableQuantity),
        reorderLevel: num(r.reorderLevel),
        location: r.warehouseName,
        status:
          num(r.availableQuantity) <= 0
            ? 'Out of Stock'
            : r.belowReorderLevel
              ? 'Low Stock'
              : 'In Stock',
      })),
    };
  }

  private async valuation(c: string): Promise<Payload> {
    const r = await this.one(
      `SELECT COALESCE(sum(b."stockValue"),0) total,
         COALESCE(sum(b."stockValue") FILTER (WHERE i."itemType"::text ILIKE '%raw%'),0) raw,
         COALESCE(sum(b."stockValue") FILTER (WHERE i."itemType"::text ILIKE '%semi%' OR i."itemType"::text ILIKE '%wip%' OR i."itemType"::text ILIKE '%sub%'),0) wip,
         COALESCE(sum(b."stockValue") FILTER (WHERE i."itemType"::text ILIKE '%finish%'),0) fg
       FROM stock_balances b LEFT JOIN items i ON i.id::text = b."itemId"
       WHERE b."companyId" = $1`,
      c,
    );
    return {
      totalValue: num(r.total),
      rawMaterials: num(r.raw),
      wip: num(r.wip),
      finishedGoods: num(r.fg),
    };
  }

  private async movement(c: string): Promise<Payload> {
    const r = await this.one(
      `SELECT count(*) total,
         count(*) FILTER (WHERE "movementDirection"::text = 'Internal') transfers,
         count(*) FILTER (WHERE "movementDirection"::text = 'In') receipts,
         count(*) FILTER (WHERE "movementDirection"::text = 'Out') issues
       FROM stock_entries WHERE "companyId" = $1 AND "postingDate" >= CURRENT_DATE - 30`,
      c,
    );
    return {
      totalMovements: num(r.total),
      transfers: num(r.transfers),
      receipts: num(r.receipts),
      issues: num(r.issues),
    };
  }

  private async aging(c: string): Promise<Payload> {
    const rows = await this.rows(
      `SELECT "itemId", "itemName", "availableQuantity", "stockValue",
         COALESCE("daysSinceLastMovement", CURRENT_DATE - COALESCE("lastIssueDate","lastReceiptDate","firstReceiptDate", CURRENT_DATE)) age,
         "isSlowMoving", "isNonMoving", "isObsolete"
       FROM stock_balances WHERE "companyId" = $1 AND COALESCE("availableQuantity",0) > 0`,
      c,
    );
    const bucket = (d: number) =>
      d <= 30 ? '0-30 Days' : d <= 90 ? '31-90 Days' : d <= 180 ? '91-180 Days' : '180+ Days';
    const order = ['0-30 Days', '31-90 Days', '91-180 Days', '180+ Days'];
    const slow = rows.filter((r) => r.isSlowMoving || r.isNonMoving || num(r.age) > 90);
    return {
      totalValue: rows.reduce((s, r) => s + num(r.stockValue), 0),
      slowMoving: slow.reduce((s, r) => s + num(r.stockValue), 0),
      obsolete: rows
        .filter((r) => r.isObsolete || num(r.age) > 365)
        .reduce((s, r) => s + num(r.stockValue), 0),
      agingBuckets: order.map((b) => {
        const inB = rows.filter((r) => bucket(num(r.age)) === b);
        return {
          bucket: b,
          value: inB.reduce((s, r) => s + num(r.stockValue), 0),
          count: inB.length,
        };
      }),
      slowMovingItems: slow
        .sort((a, b) => num(b.stockValue) - num(a.stockValue))
        .slice(0, 20)
        .map((r) => ({
          id: r.itemId,
          item: r.itemName,
          qty: num(r.availableQuantity),
          value: num(r.stockValue),
          age: num(r.age),
        })),
    };
  }

  // ------------------------------------------------------------- production

  private async workOrders(c: string): Promise<Payload> {
    const r = await this.one(
      `SELECT count(*) FILTER (WHERE status::text IN ('Submitted','Released','In Progress','On Hold')) active,
         count(*) FILTER (WHERE status::text = 'In Progress') in_progress,
         count(*) FILTER (WHERE status::text IN ('Submitted','Released','In Progress','On Hold')
           AND "plannedEndDate" < CURRENT_DATE) delayed,
         count(*) FILTER (WHERE status::text IN ('Completed','Closed') AND "completedAt"::date = CURRENT_DATE) done_today
       FROM work_orders WHERE "companyId" = $1`,
      c,
    );
    return {
      totalActive: num(r.active),
      inProgress: num(r.in_progress),
      delayed: num(r.delayed),
      completedToday: num(r.done_today),
    };
  }

  private async activeWorkOrders(c: string): Promise<Payload> {
    const rows = await this.rows(
      `SELECT "workOrderNumber", "itemName", "plannedQuantity", "progressPercentage", status::text status,
              "plannedEndDate", "workCenterName"
       FROM work_orders WHERE "companyId" = $1 AND status::text IN ('Submitted','Released','In Progress','On Hold')
       ORDER BY "plannedEndDate" NULLS LAST`,
      c,
    );
    return {
      rows: rows.map((r) => ({
        woNumber: r.workOrderNumber,
        product: r.itemName,
        quantity: num(r.plannedQuantity),
        progress: num(r.progressPercentage),
        status: r.status,
        dueDate: day(r.plannedEndDate),
        workcenter: r.workCenterName,
      })),
    };
  }

  /**
   * OEE from the production module's OEE records (last 30 days), weighted by
   * time: availability = operating / planned production time, performance =
   * net operating / operating time, quality = good / total count (or fully
   * productive / net operating time when no counts were recorded). Without
   * records every figure is 0: work-order dates say nothing about how long
   * the equipment actually ran.
   */
  private async productionPerformance(c: string): Promise<Payload> {
    const wc = await this.rows(
      `SELECT COALESCE(work_center_id, work_center_name, machine_id, 'unassigned') id,
         COALESCE(work_center_name, machine_name, 'Unassigned') name,
         COALESCE(sum(planned_production_time),0) planned, COALESCE(sum(operating_time),0) operating,
         COALESCE(sum(net_operating_time),0) net, COALESCE(sum(fully_productive_time),0) productive,
         COALESCE(sum(total_count),0) total, COALESCE(sum(good_count),0) good
       FROM production_oee_records WHERE company_id = $1 AND record_date >= CURRENT_DATE - 30
       GROUP BY 1, 2`,
      c,
    );
    const ratio = (a: number, b: number) => (b > 0 ? Math.max(0, Math.min(1, a / b)) : 0);
    const score = (r: Row) => {
      const availability = ratio(num(r.operating), num(r.planned));
      const performance = ratio(num(r.net), num(r.operating));
      const quality =
        num(r.total) > 0 ? ratio(num(r.good), num(r.total)) : ratio(num(r.productive), num(r.net));
      return { availability, performance, quality };
    };
    const keys = ['planned', 'operating', 'net', 'productive', 'total', 'good'] as const;
    const tot = wc.reduce<Record<string, number>>(
      (acc, r) => Object.fromEntries(keys.map((k) => [k, acc[k] + num(r[k])])),
      Object.fromEntries(keys.map((k) => [k, 0])),
    );
    const s = score(tot as unknown as Row);
    return {
      oee: round(s.availability * s.performance * s.quality * 100),
      availability: round(s.availability * 100),
      performance: round(s.performance * 100),
      quality: round(s.quality * 100),
      topWorkCenters: wc
        .map((r) => {
          const x = score(r);
          return {
            id: String(r.id),
            name: r.name,
            oee: round(x.availability * x.performance * x.quality * 100),
          };
        })
        .sort((a, b) => b.oee - a.oee)
        .slice(0, 10),
    };
  }

  private async materialConsumption(c: string): Promise<Payload> {
    const cost = await this.one(
      `SELECT COALESCE(sum(actual),0) actual, COALESCE(sum(est),0) est FROM (${WORK_ORDER_MATERIAL_SQL}) m`,
      c,
    );
    const qty = await this.one(
      `SELECT COALESCE(sum("scrapQuantity"),0) scrap, COALESCE(sum("producedQuantity"),0) produced
       FROM work_orders WHERE "companyId" = $1 AND status::text IN ('In Progress','Completed','Closed')`,
      c,
    );
    const r = { ...cost, ...qty };
    const top = await this.one(
      `SELECT l."itemName" name, sum(l.amount) v FROM stock_entry_lines l
       JOIN stock_entries e ON e.id = l."stockEntryId"
       WHERE e."companyId" = $1 AND e."entryType"::text = 'Production Issue'
       GROUP BY 1 ORDER BY v DESC NULLS LAST LIMIT 1`,
      c,
    );
    const total = num(r.actual);
    return {
      totalCost: total,
      variance: num(r.est) ? round(((total - num(r.est)) / num(r.est)) * 100) : 0,
      topMaterial: top.name ?? '',
      wastage: pct(num(r.scrap), num(r.produced) + num(r.scrap)),
    };
  }

  // ------------------------------------------------------------ procurement

  private async purchaseOrders(c: string): Promise<Payload> {
    const r = await this.one(
      `SELECT count(*) total,
         count(*) FILTER (WHERE status::text IN ('Approved','In Progress','Partially Received')) issued,
         count(*) FILTER (WHERE status::text IN ('Fully Received','Closed')) received,
         count(*) FILTER (WHERE status::text IN ('Approved','In Progress','Partially Received') AND "deliveryDate" < CURRENT_DATE) overdue
       FROM purchase_orders WHERE "companyId" = $1 AND status::text NOT IN ('Cancelled','Rejected')`,
      c,
    );
    return {
      totalPO: num(r.total),
      issued: num(r.issued),
      received: num(r.received),
      overdue: num(r.overdue),
    };
  }

  private async spend(c: string): Promise<Payload> {
    const r = await this.one(
      `SELECT COALESCE(sum("totalAmount"),0) spend, COALESCE(sum("discountAmount"),0) savings
       FROM purchase_orders WHERE "companyId" = $1
         AND status::text NOT IN ('Draft','Cancelled','Rejected')
         AND "poDate" >= date_trunc('year', CURRENT_DATE)`,
      c,
    );
    const top = await this.one(
      `SELECT COALESCE(v.category, 'Uncategorised') cat, sum(p."totalAmount") v
       FROM purchase_orders p LEFT JOIN vendors v ON v.id::text = p."vendorId"
       WHERE p."companyId" = $1 AND p.status::text NOT IN ('Draft','Cancelled','Rejected')
       GROUP BY 1 ORDER BY v DESC NULLS LAST LIMIT 1`,
      c,
    );
    return {
      totalSpend: num(r.spend),
      budgetUtilization: 0,
      topCategory: top.cat ?? '',
      savings: num(r.savings),
    };
  }

  private async vendorPerformance(c: string): Promise<Payload> {
    const rows = await this.rows(
      `SELECT DISTINCT ON ("vendorId") "vendorId", "vendorName", "overallScore", "onTimeDeliveryPercentage", "qualityScore"
       FROM vendor_evaluations WHERE "companyId" = $1
       ORDER BY "vendorId", "evaluationDate" DESC NULLS LAST`,
      c,
    );
    const avg = (f: (r: Row) => number) =>
      rows.length ? round(rows.reduce((s, r) => s + f(r), 0) / rows.length) : 0;
    return {
      avgRating: avg((r) => num(r.overallScore) / 20),
      onTimeDelivery: avg((r) => num(r.onTimeDeliveryPercentage)),
      qualityPass: avg((r) => num(r.qualityScore)),
      topVendors: rows
        .map((r) => ({
          id: r.vendorId,
          name: r.vendorName,
          rating: round(num(r.overallScore) / 20),
          delivery: num(r.onTimeDeliveryPercentage),
          quality: num(r.qualityScore),
        }))
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 10),
    };
  }

  // ---------------------------------------------------------------- quality

  private async inspectionTypes(c: string, period: ReportPeriod = 'all'): Promise<Row[]> {
    return this.rows(
      `SELECT "inspectionType"::text type, count(*) total,
         count(*) FILTER (WHERE result::text IN ('Passed','Conditionally Accepted')) passed,
         count(*) FILTER (WHERE result::text = 'Failed') failed
       FROM inspections WHERE "companyId" = $1 AND ${inPeriod(INSPECTED_ON, period)}
       GROUP BY 1 ORDER BY 2 DESC`,
      c,
    );
  }

  private async inspections(c: string, period: ReportPeriod = 'all'): Promise<Payload> {
    const types = await this.inspectionTypes(c, period);
    const total = types.reduce((s, t) => s + num(t.total), 0);
    const passed = types.reduce((s, t) => s + num(t.passed), 0);
    const failed = types.reduce((s, t) => s + num(t.failed), 0);
    return {
      totalInspections: total,
      passed,
      failed,
      passRate: pct(passed, passed + failed),
      byType: types.map((t) => ({
        type: t.type,
        total: num(t.total),
        passed: num(t.passed),
        failed: num(t.failed),
        rate: pct(num(t.passed), num(t.passed) + num(t.failed)),
      })),
    };
  }

  private async inspectionRows(c: string): Promise<Payload> {
    const rows = await this.rows(
      `SELECT id "inspectionId", "inspectionNumber", "itemName", "inspectionType"::text type,
              COALESCE("inspectedByName","assignedToName") inspector,
              COALESCE("completedAt"::date, "scheduledDate") d, result::text result, "totalDefects"
       FROM inspections WHERE "companyId" = $1 ORDER BY d DESC NULLS LAST LIMIT 500`,
      c,
    );
    return {
      rows: rows.map((r) => ({
        id: r.inspectionNumber,
        inspectionId: r.inspectionId,
        item: r.itemName,
        type: r.type,
        inspector: r.inspector,
        date: day(r.d),
        result: r.result,
        defects: num(r.totalDefects),
      })),
    };
  }

  private async ncrCapa(c: string): Promise<Payload> {
    const ncrs = await this.rows(
      `SELECT id, "ncrNumber", title, severity::text severity, status::text status,
              CURRENT_DATE - COALESCE("reportedDate", "createdAt"::date) age
       FROM ncrs WHERE "companyId" = $1 ORDER BY "createdAt" DESC`,
      c,
    );
    const capas = await this.rows(
      `SELECT id, "capaNumber", title, status::text status, "progressPercentage"
       FROM capas WHERE "companyId" = $1 ORDER BY "createdAt" DESC`,
      c,
    );
    const closedCapa = (s: string) => ['Closed', 'Verified', 'Cancelled', 'Rejected'].includes(s);
    return {
      openNCRs: ncrs.filter((n) => n.status !== 'closed').length,
      closedNCRs: ncrs.filter((n) => n.status === 'closed').length,
      activeCAPAs: capas.filter((x) => !closedCapa(String(x.status))).length,
      closedCAPAs: capas.filter((x) => closedCapa(String(x.status))).length,
      ncrs: ncrs
        .filter((n) => n.status !== 'closed')
        .slice(0, 20)
        .map((n) => ({
          id: String(n.id),
          number: n.ncrNumber,
          issue: n.title,
          severity: n.severity,
          status: n.status,
          age: num(n.age),
        })),
      capas: capas
        .filter((x) => !closedCapa(String(x.status)))
        .slice(0, 20)
        .map((x) => ({
          id: String(x.id),
          number: x.capaNumber,
          issue: x.title,
          progress: num(x.progressPercentage),
          status: x.status,
        })),
    };
  }

  /** Inspections, cost and defects of the period; NCRs and CAPAs open right now. */
  private async qualityDashboard(c: string, period: ReportPeriod = 'all'): Promise<Payload> {
    const insp = await this.inspections(c, period);
    const nc = await this.ncrCapa(c);
    const sev = await this.rows(
      `SELECT severity::text severity, count(*) count FROM ncrs WHERE "companyId" = $1 AND status::text <> 'closed' GROUP BY 1`,
      c,
    );
    const cost = await this.one(
      `SELECT COALESCE(sum(COALESCE("actualCost","estimatedCost")),0) v FROM capas
       WHERE "companyId" = $1 AND ${inPeriod('"createdAt"', period)}`,
      c,
    );
    const defects = await this.one(
      `SELECT COALESCE(sum("rejectedQuantity"),0) rej, COALESCE(sum(COALESCE("lotQuantity","sampleSize")),0) qty
       FROM inspections WHERE "companyId" = $1 AND ${inPeriod(INSPECTED_ON, period)}`,
      c,
    );
    const trend = await this.rows(
      `SELECT to_char(date_trunc('month', COALESCE("completedAt","createdAt")), 'Mon') AS month,
         date_trunc('month', COALESCE("completedAt","createdAt")) m,
         COALESCE(sum("rejectedQuantity"),0) rej, COALESCE(sum(COALESCE("lotQuantity","sampleSize")),0) qty
       FROM inspections WHERE "companyId" = $1 AND COALESCE("completedAt","createdAt") >= now() - interval '6 months'
       GROUP BY 1, 2 ORDER BY 2`,
      c,
    );
    const byType = (insp.byType as Payload[]).map((t) => ({
      type: t.type,
      count: t.total,
      passed: t.passed,
      failed: t.failed,
    }));
    return {
      totalInspections: insp.totalInspections,
      passRate: insp.passRate,
      openNCRs: nc.openNCRs,
      activeCAPAs: nc.activeCAPAs,
      qualityCost: num(cost.v),
      defectRate: pct(num(defects.rej), num(defects.qty)),
      byInspectionType: byType,
      ncrBySeverity: sev.map((s) => ({ severity: s.severity, count: num(s.count) })),
      capas: nc.capas,
      defectTrend: trend.map((t) => ({ month: t.month, rate: pct(num(t.rej), num(t.qty)) })),
    };
  }

  // --------------------------------------------------------------------- hr

  private async headcount(c: string): Promise<Payload> {
    const r = await this.one(
      `SELECT count(*) FILTER (WHERE NOT COALESCE("isExited",false)) active,
         count(*) FILTER (WHERE "joiningDate" >= date_trunc('year', CURRENT_DATE)) hires,
         count(*) FILTER (WHERE COALESCE("isExited",false) AND COALESCE("lastWorkingDay","relievingDate") >= date_trunc('year', CURRENT_DATE)) exits,
         avg(date_part('year', age(CURRENT_DATE, "dateOfBirth"))) FILTER (WHERE NOT COALESCE("isExited",false)) age,
         avg(date_part('year', age(CURRENT_DATE, "joiningDate"))) FILTER (WHERE NOT COALESCE("isExited",false)) tenure,
         count(*) FILTER (WHERE NOT COALESCE("isExited",false) AND gender::text = 'Male') male,
         count(*) FILTER (WHERE NOT COALESCE("isExited",false) AND gender::text = 'Female') female
       FROM hr_employees WHERE "companyId" = $1`,
      c,
    );
    const depts = await this.rows(
      `SELECT COALESCE(d.name,'Unassigned') dept,
         count(*) FILTER (WHERE NOT COALESCE(e."isExited",false)) count,
         count(*) FILTER (WHERE e."joiningDate" >= date_trunc('year', CURRENT_DATE))
           - count(*) FILTER (WHERE COALESCE(e."isExited",false) AND COALESCE(e."lastWorkingDay",e."relievingDate") >= date_trunc('year', CURRENT_DATE)) change
       FROM hr_employees e LEFT JOIN hr_departments d ON d.id = e."departmentId"
       WHERE e."companyId" = $1 GROUP BY 1 ORDER BY 2 DESC`,
      c,
    );
    const types = await this.rows(
      `SELECT COALESCE("employmentType"::text,'Unspecified') type, count(*) count
       FROM hr_employees WHERE "companyId" = $1 AND NOT COALESCE("isExited",false) GROUP BY 1 ORDER BY 2 DESC`,
      c,
    );
    const active = num(r.active);
    return {
      totalEmployees: active,
      newHires: num(r.hires),
      terminations: num(r.exits),
      turnoverRate: pct(num(r.exits), active + num(r.exits)),
      byDepartment: depts.map((d) => ({
        dept: d.dept,
        count: num(d.count),
        change: num(d.change),
      })),
      byType: types.map((t) => ({ type: t.type, count: num(t.count) })),
      demographics: {
        avgAge: round(num(r.age)),
        avgTenure: round(num(r.tenure)),
        maleCount: num(r.male),
        femaleCount: num(r.female),
      },
    };
  }

  private async attendance(c: string, period: ReportPeriod = 'last-30-days'): Promise<Payload> {
    const present = `('Present','Late','Half Day','Work From Home','On Duty')`;
    const span = inPeriod('date', period);
    const emp = await this.one(
      `SELECT count(*) n FROM hr_employees WHERE "companyId" = $1 AND NOT COALESCE("isExited",false)`,
      c,
    );
    const r = await this.one(
      `SELECT
         count(*) FILTER (WHERE date = CURRENT_DATE AND status::text IN ${present}) present_today,
         count(*) FILTER (WHERE date = CURRENT_DATE AND status::text = 'Absent') absent_today,
         count(*) FILTER (WHERE date = CURRENT_DATE AND (status::text = 'Late' OR COALESCE("lateBy",0) > 0)) late_today,
         count(*) FILTER (WHERE ${span} AND status::text IN ${present}) present_30,
         count(*) FILTER (WHERE ${span} AND status::text = 'Absent') absent_30,
         COALESCE(sum("overtimeHours") FILTER (WHERE ${span}),0) overtime
       FROM hr_attendance WHERE "companyId" = $1 AND (date = CURRENT_DATE OR ${span})
         AND NOT COALESCE("isHoliday",false) AND NOT COALESCE("isWeekOff",false)`,
      c,
    );
    const depts = await this.rows(
      `SELECT COALESCE(d.name,'Unassigned') dept, count(DISTINCT e.id) employees,
         count(a.*) FILTER (WHERE a.status::text IN ${present}) present,
         count(a.*) FILTER (WHERE a.status::text = 'Absent') absent,
         count(a.*) FILTER (WHERE a.status::text = 'Late' OR COALESCE(a."lateBy",0) > 0) late,
         count(a.*) total
       FROM hr_employees e LEFT JOIN hr_departments d ON d.id = e."departmentId"
       LEFT JOIN hr_attendance a ON a."employeeId" = e.id AND ${inPeriod('a.date', period)}
       WHERE e."companyId" = $1 AND NOT COALESCE(e."isExited",false) GROUP BY 1 ORDER BY 2 DESC`,
      c,
    );
    const week = await this.rows(
      `SELECT to_char(date, 'Dy') d, date,
         count(*) FILTER (WHERE status::text IN ${present}) present,
         count(*) FILTER (WHERE status::text = 'Absent') absent
       FROM hr_attendance WHERE "companyId" = $1 AND date > CURRENT_DATE - 7 GROUP BY 1, 2 ORDER BY 2`,
      c,
    );
    const marked = num(r.present_30) + num(r.absent_30);
    return {
      totalEmployees: num(emp.n),
      avgAttendance: pct(num(r.present_30), marked),
      presentToday: num(r.present_today),
      absentToday: num(r.absent_today),
      lateToday: num(r.late_today),
      absenteeismRate: pct(num(r.absent_30), marked),
      overtimeHours: num(r.overtime),
      byDepartment: depts.map((d) => ({
        dept: d.dept,
        employees: num(d.employees),
        attendance: pct(num(d.present), num(d.total)),
        late: num(d.late),
        absent: num(d.absent),
      })),
      weeklyTrend: week.map((w) => ({ day: w.d, present: num(w.present), absent: num(w.absent) })),
    };
  }

  private async leave(c: string, period: ReportPeriod = 'this-year'): Promise<Payload> {
    const r = await this.one(
      `SELECT count(*) total,
         count(*) FILTER (WHERE status::text = 'Approved') approved,
         count(*) FILTER (WHERE status::text IN ('Submitted','On Hold')) pending,
         count(*) FILTER (WHERE status::text = 'Rejected') rejected,
         COALESCE(avg("totalDays"),0) avg_days
       FROM hr_leave_applications WHERE "companyId" = $1 AND status::text NOT IN ('Draft','Cancelled')
         AND ${inPeriod('"fromDate"', period)}`,
      c,
    );
    const byType = await this.rows(
      `SELECT COALESCE(t.name,'Other') type, count(*) count, COALESCE(sum(a."totalDays"),0) days
       FROM hr_leave_applications a LEFT JOIN hr_leave_types t ON t.id = a."leaveTypeId"
       WHERE a."companyId" = $1 AND a.status::text NOT IN ('Draft','Cancelled')
         AND ${inPeriod('a."fromDate"', period)} GROUP BY 1 ORDER BY 2 DESC`,
      c,
    );
    const byDept = await this.rows(
      `SELECT COALESCE(d.name,'Unassigned') dept, count(*) requests, COALESCE(sum(a."totalDays"),0) days
       FROM hr_leave_applications a JOIN hr_employees e ON e.id = a."employeeId"
       LEFT JOIN hr_departments d ON d.id = e."departmentId"
       WHERE a."companyId" = $1 AND a.status::text NOT IN ('Draft','Cancelled')
         AND ${inPeriod('a."fromDate"', period)} GROUP BY 1 ORDER BY 2 DESC`,
      c,
    );
    return {
      totalRequests: num(r.total),
      approved: num(r.approved),
      pending: num(r.pending),
      rejected: num(r.rejected),
      approvalRate: pct(num(r.approved), num(r.approved) + num(r.rejected)),
      avgLeaveDays: round(num(r.avg_days)),
      byType: byType.map((t) => ({ type: t.type, count: num(t.count), days: num(t.days) })),
      byDepartment: byDept.map((d) => ({
        dept: d.dept,
        requests: num(d.requests),
        days: num(d.days),
      })),
    };
  }

  private async payroll(c: string): Promise<Payload> {
    const latest = `(SELECT max("periodYear" * 100 + "periodMonth") FROM payroll_payslips WHERE "companyId" = $1)`;
    const r = await this.one(
      `SELECT count(*) n, COALESCE(sum("grossEarnings"),0) gross, COALESCE(sum("grossDeductions"),0) ded,
         COALESCE(sum("netPayable"),0) net,
         COALESCE(sum("pfEmployee"),0) pf, COALESCE(sum("esiEmployee"),0) esi,
         COALESCE(sum("professionalTax"),0) pt, COALESCE(sum(tds),0) tds,
         COALESCE(sum("loanDeductions") + sum("advanceDeductions"),0) loans, COALESCE(sum("otherDeductions"),0) other
       FROM payroll_payslips WHERE "companyId" = $1 AND "periodYear" * 100 + "periodMonth" = ${latest}`,
      c,
    );
    const depts = await this.rows(
      `SELECT COALESCE("departmentName",'Unassigned') dept, count(*) employees, sum("grossEarnings") gross,
         sum("grossDeductions") deductions, sum("netPayable") net
       FROM payroll_payslips WHERE "companyId" = $1 AND "periodYear" * 100 + "periodMonth" = ${latest}
       GROUP BY 1 ORDER BY gross DESC NULLS LAST`,
      c,
    );
    const n = num(r.n);
    return {
      totalPayroll: num(r.gross),
      totalEmployees: n,
      avgSalary: n ? round(num(r.gross) / n, 0) : 0,
      totalDeductions: num(r.ded),
      netPayroll: num(r.net),
      byDepartment: depts.map((d) => ({
        dept: d.dept,
        employees: num(d.employees),
        gross: num(d.gross),
        deductions: num(d.deductions),
        net: num(d.net),
      })),
      deductionBreakdown: [
        { type: 'Provident Fund', amount: num(r.pf) },
        { type: 'ESI', amount: num(r.esi) },
        { type: 'Professional Tax', amount: num(r.pt) },
        { type: 'TDS', amount: num(r.tds) },
        { type: 'Loans & Advances', amount: num(r.loans) },
        { type: 'Other', amount: num(r.other) },
      ],
    };
  }

  private async performance(c: string): Promise<Payload> {
    const rating = `COALESCE(r."calibratedRating", r."finalRating", r."managerRating")`;
    const depts = await this.rows(
      `SELECT COALESCE(d.name, r.department, 'Unassigned') dept, count(DISTINCT r."employeeId") employees,
         avg(${rating}) avg, count(*) FILTER (WHERE ${rating} >= 4) high, count(*) FILTER (WHERE ${rating} < 2.5) low
       FROM hr_performance_reviews r LEFT JOIN hr_employees e ON e.id = r."employeeId"
       LEFT JOIN hr_departments d ON d.id = e."departmentId"
       WHERE r."companyId" = $1 AND ${rating} IS NOT NULL GROUP BY 1 ORDER BY 2 DESC`,
      c,
    );
    const r = await this.one(
      `SELECT avg(${rating}) avg, count(DISTINCT r."employeeId") n,
         count(*) FILTER (WHERE ${rating} >= 4) high, count(*) FILTER (WHERE ${rating} < 2.5) low,
         count(*) FILTER (WHERE lower(COALESCE(r.status,'')) NOT IN ('completed','closed','acknowledged')
           AND COALESCE(r."scheduledDate", r."reviewPeriodTo") <= CURRENT_DATE + 30) due
       FROM hr_performance_reviews r WHERE r."companyId" = $1`,
      c,
    );
    return {
      avgRating: round(num(r.avg)),
      totalEmployees: num(r.n),
      highPerformers: num(r.high),
      lowPerformers: num(r.low),
      reviewsDue: num(r.due),
      byDepartment: depts.map((d) => ({
        dept: d.dept,
        employees: num(d.employees),
        avgRating: round(num(d.avg)),
        high: num(d.high),
        low: num(d.low),
      })),
    };
  }

  // -------------------------------------------------------------- logistics

  private async shipping(c: string, period: ReportPeriod = 'all'): Promise<Payload> {
    const base = `SELECT * FROM (SELECT COALESCE(status, 'unknown') status, "createdAt" created_at, ${SHIPMENT_COLUMNS}
      FROM logistics_shipments WHERE "companyId" = $1 AND COALESCE("isActive", true)) b
      WHERE ${inPeriod('COALESCE(ship_date, created_at)', period)}`;
    const onTime = `delivered_date IS NOT NULL AND (expected_date IS NULL OR delivered_date::date <= expected_date::date)`;
    const r = await this.one(
      `SELECT count(*) total,
         count(*) FILTER (WHERE delivered_date IS NOT NULL) delivered,
         count(*) FILTER (WHERE ${onTime}) on_time,
         avg(EXTRACT(EPOCH FROM (delivered_date - ship_date)) / 86400) FILTER (WHERE delivered_date IS NOT NULL AND ship_date IS NOT NULL) transit,
         COALESCE(sum(cost),0) cost
       FROM (${base}) s`,
      c,
    );
    const byStatus = await this.rows(
      `SELECT status, count(*) count FROM (${base}) s GROUP BY 1 ORDER BY 2 DESC`,
      c,
    );
    const byCarrier = await this.rows(
      `SELECT carrier, count(*) shipments,
         count(*) FILTER (WHERE delivered_date IS NOT NULL) delivered,
         count(*) FILTER (WHERE ${onTime}) on_time,
         avg(cost) cost
       FROM (${base}) s GROUP BY 1 ORDER BY 2 DESC`,
      c,
    );
    return {
      totalShipments: num(r.total),
      onTimeDelivery: pct(num(r.on_time), num(r.delivered)),
      avgTransitTime: round(num(r.transit)),
      shippingCost: num(r.cost),
      byStatus: byStatus.map((s) => ({ status: s.status, count: num(s.count) })),
      byCarrier: byCarrier.map((b) => ({
        id: b.carrier,
        carrier: b.carrier,
        shipments: num(b.shipments),
        onTime: pct(num(b.on_time), num(b.delivered)),
        avgCost: round(num(b.cost), 0),
      })),
    };
  }

  private async fleet(c: string): Promise<Payload> {
    const vehicles = await this.rows(
      `SELECT v.id, COALESCE(v."registrationNumber", v."vehicleCode") vehicle, v."vehicleType" type,
         v.status::text status, COALESCE(v."totalKmRun", v."currentOdometerReading", 0) mileage,
         COALESCE(v."monthlyMaintenanceCost",0) maint,
         COALESCE(t.fuel,0) fuel, COALESCE(t.days,0) days
       FROM logistics_vehicles v
       LEFT JOIN (SELECT "vehicleId", sum("fuelConsumed") fuel,
                    count(DISTINCT "actualStartTime"::date) days
                  FROM logistics_trips WHERE "companyId" = $1 AND "actualStartTime" >= now() - interval '30 days'
                  GROUP BY 1) t ON t."vehicleId" = v.id
       WHERE v."companyId" = $1 AND COALESCE(v."isActive", true)`,
      c,
    );
    const list = vehicles.map((v) => ({
      id: v.id,
      vehicle: v.vehicle,
      type: v.type,
      utilization: pct(num(v.days), 30),
      mileage: num(v.mileage),
      fuel: num(v.fuel),
      status: v.status,
    }));
    return {
      totalVehicles: list.length,
      avgUtilization: list.length
        ? round(list.reduce((s, v) => s + v.utilization, 0) / list.length)
        : 0,
      totalMileage: list.reduce((s, v) => s + v.mileage, 0),
      maintenanceCost: vehicles.reduce((s, v) => s + num(v.maint), 0),
      vehicles: list,
    };
  }

  // ------------------------------------------------------------- after-sales

  private async serviceCalls(c: string, period: ReportPeriod = 'all'): Promise<Payload> {
    const when = inPeriod('"requestDate"', period);
    const open = `('open','pending','acknowledged','assigned','in_progress','on_hold')`;
    const r = await this.one(
      `SELECT count(*) total, count(*) FILTER (WHERE lower(status) IN ${open}) open,
         avg(EXTRACT(EPOCH FROM (COALESCE("completedAt","closedAt") - "requestDate")) / 3600)
           FILTER (WHERE COALESCE("completedAt","closedAt") IS NOT NULL) hours,
         count(*) FILTER (WHERE lower(status) IN ('resolved','closed')) resolved,
         count(*) FILTER (WHERE lower(status) IN ('resolved','closed') AND COALESCE("escalationLevel",0) = 0) ftf
       FROM service_requests WHERE "companyId" = $1 AND COALESCE("isActive", true) AND ${when}`,
      c,
    );
    const byPriority = await this.rows(
      `SELECT COALESCE(priority,'unspecified') priority, count(*) count,
         avg(EXTRACT(EPOCH FROM (COALESCE("completedAt","closedAt") - "requestDate")) / 3600) hours
       FROM service_requests WHERE "companyId" = $1 AND COALESCE("isActive", true) AND ${when} GROUP BY 1 ORDER BY 2 DESC`,
      c,
    );
    const byStatus = await this.rows(
      `SELECT COALESCE(status,'unknown') status, count(*) count
       FROM service_requests WHERE "companyId" = $1 AND COALESCE("isActive", true) AND ${when} GROUP BY 1 ORDER BY 2 DESC`,
      c,
    );
    return {
      totalCalls: num(r.total),
      openCalls: num(r.open),
      avgResolutionTime: round(num(r.hours)),
      firstTimeFix: pct(num(r.ftf), num(r.resolved)),
      byPriority: byPriority.map((p) => ({
        priority: p.priority,
        count: num(p.count),
        avgTime: round(num(p.hours)),
      })),
      byStatus: byStatus.map((s) => ({ status: s.status, count: num(s.count) })),
    };
  }

  private async warranty(c: string): Promise<Payload> {
    const approved = `('approved','resolved','closed','settled')`;
    const r = await this.one(
      `SELECT count(*) total,
         count(*) FILTER (WHERE lower(status) IN ${approved}) approved,
         count(*) FILTER (WHERE lower(status) = 'rejected') rejected,
         COALESCE(sum("totalClaimValue"),0) value
       FROM warranty_claims WHERE "companyId" = $1 AND COALESCE("isActive", true)`,
      c,
    );
    const byProduct = await this.rows(
      `SELECT COALESCE("productName",'Unknown') product, count(*) claims,
         count(*) FILTER (WHERE lower(status) IN ${approved}) approved, COALESCE(sum("totalClaimValue"),0) value
       FROM warranty_claims WHERE "companyId" = $1 AND COALESCE("isActive", true) GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
      c,
    );
    return {
      totalClaims: num(r.total),
      approved: num(r.approved),
      rejected: num(r.rejected),
      pending: num(r.total) - num(r.approved) - num(r.rejected),
      claimValue: num(r.value),
      byProduct: byProduct.map((p) => ({
        id: p.product,
        product: p.product,
        claims: num(p.claims),
        approved: num(p.approved),
        value: num(p.value),
      })),
    };
  }

  private async satisfaction(c: string): Promise<Payload> {
    const fb = await this.rows(
      `SELECT "overallSatisfaction" rating, "npsRating" nps, COALESCE("serviceType",'General') category
       FROM customer_feedback WHERE "companyId" = $1 AND "overallSatisfaction" IS NOT NULL`,
      c,
    );
    const total = fb.length;
    const withNps = fb.filter((f) => f.nps !== null && f.nps !== undefined);
    const promoters = withNps.filter((f) => num(f.nps) >= 9).length;
    const detractors = withNps.filter((f) => num(f.nps) <= 6).length;
    const byCat = new Map<string, { sum: number; n: number }>();
    for (const f of fb) {
      const e = byCat.get(String(f.category)) ?? { sum: 0, n: 0 };
      e.sum += num(f.rating);
      e.n++;
      byCat.set(String(f.category), e);
    }
    return {
      avgRating: total ? round(fb.reduce((s, f) => s + num(f.rating), 0) / total) : 0,
      totalResponses: total,
      nps: withNps.length ? Math.round(((promoters - detractors) / withNps.length) * 100) : 0,
      promoters,
      detractors,
      byCategory: [...byCat.entries()].map(([category, e]) => ({
        id: category,
        category,
        rating: round(e.sum / e.n),
        responses: e.n,
      })),
      ratingDistribution: [5, 4, 3, 2, 1].map((stars) => {
        const count = fb.filter((f) => Math.round(num(f.rating)) === stars).length;
        return { stars, count, percentage: pct(count, total) };
      }),
    };
  }

  // -------------------------------------------------------------- projects

  private async projects(c: string): Promise<Payload> {
    const rows = await this.rows(
      `SELECT id, name, status, COALESCE(budget_allocated,0) budget, COALESCE(budget_spent,0) spent,
         COALESCE(progress,0) progress, COALESCE(planned_start,"startDate") s, COALESCE(planned_end,"endDate") e
       FROM projects WHERE "companyId" = $1`,
      c,
    );
    const now = Date.now();
    const list = rows.map((p) => {
      const s = p.s ? new Date(String(p.s)).getTime() : 0;
      const e = p.e ? new Date(String(p.e)).getTime() : 0;
      const elapsed = s && e && e > s ? Math.min(100, Math.max(0, ((now - s) / (e - s)) * 100)) : 0;
      return {
        id: p.id,
        name: p.name,
        budget: num(p.budget),
        actual: num(p.spent),
        progress: num(p.progress),
        schedule: round(elapsed, 0),
        status: p.status,
      };
    });
    const active = list.filter(
      (p) => !['completed', 'closed', 'cancelled'].includes(String(p.status).toLowerCase()),
    );
    const byStatus = new Map<string, number>();
    for (const p of list)
      byStatus.set(
        String(p.status ?? 'unknown'),
        (byStatus.get(String(p.status ?? 'unknown')) ?? 0) + 1,
      );
    return {
      totalProjects: list.length,
      activeProjects: active.length,
      onBudget: list.filter((p) => p.budget > 0 && p.actual <= p.budget).length,
      onSchedule: active.filter((p) => p.progress >= p.schedule).length,
      byStatus: [...byStatus.entries()].map(([status, count]) => ({ status, count })),
      projects: list,
    };
  }

  private async resources(c: string): Promise<Payload> {
    const byProject = await this.rows(
      `SELECT p.id, p.name project, count(r.*) resources,
         COALESCE(sum(r.total_hours_allocated),0) hours, COALESCE(sum(r.total_hours_spent),0) spent
       FROM project_resources r JOIN projects p ON p.id = r.project_id
       WHERE r."companyId" = $1 AND (r.end_date IS NULL OR r.end_date >= CURRENT_DATE)
       GROUP BY 1, 2 ORDER BY 3 DESC`,
      c,
    );
    const emp = await this.one(
      `SELECT count(*) n FROM hr_employees WHERE "companyId" = $1 AND NOT COALESCE("isExited",false)`,
      c,
    );
    const alloc = await this.one(
      `SELECT count(DISTINCT user_id) n, COALESCE(sum(total_hours_allocated),0) h, COALESCE(sum(total_hours_spent),0) s
       FROM project_resources WHERE "companyId" = $1 AND (end_date IS NULL OR end_date >= CURRENT_DATE)`,
      c,
    );
    const total = Math.max(num(emp.n), num(alloc.n));
    return {
      totalResources: total,
      allocated: num(alloc.n),
      available: total - num(alloc.n),
      utilizationRate: pct(num(alloc.s), num(alloc.h)),
      byProject: byProject.map((p) => ({
        id: p.id,
        project: p.project,
        resources: num(p.resources),
        hours: num(p.hours),
        utilization: pct(num(p.spent), num(p.hours)),
      })),
    };
  }
}
