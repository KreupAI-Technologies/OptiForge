/**
 * Row datasets behind the report drill-down pages (`reports/**` detail
 * lists). Each builder returns `{ rows }` already shaped for its page; the
 * page filters them by URL parameters. A `groups` array on a row lists every
 * card on the parent report that counts it (a delayed work order is both
 * "In Progress" and "Delayed"), using the same rules as the summary payload.
 *
 * Every query takes the caller's companyId as $1 (see ReportLiveService.rows).
 */

export type Row = Record<string, unknown>;
export type Payload = Record<string, unknown>;
export type CompanyQuery = (sql: string) => Promise<Row[]>;

export const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : 0;
};
export const round = (v: number, digits = 1): number => {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
};
export const pct = (part: number, whole: number): number =>
  whole > 0 ? round((part / whole) * 100) : 0;
export const day = (v: unknown): string =>
  v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : '';

// ---------------------------------------------------------------- inventory

/** Stock status of an item from its summed balances (same rule as the stock KPI). */
export function stockStatus(qty: number, reorder: number, allBelow: boolean): string {
  if (qty <= 0) return 'Out of Stock';
  if ((reorder > 0 && qty <= reorder) || (reorder <= 0 && allBelow)) return 'Low Stock';
  return 'In Stock';
}

/** Raw Materials / WIP / Finished Goods from the item master's type (as the valuation KPI). */
export function stockClass(itemType: unknown): string {
  const t = String(itemType ?? '').toLowerCase();
  if (t.includes('raw')) return 'Raw Materials';
  if (t.includes('semi') || t.includes('wip') || t.includes('sub')) return 'WIP';
  if (t.includes('finish')) return 'Finished Goods';
  return 'Other';
}

export const AGE_BUCKETS = ['0-30 Days', '31-90 Days', '91-180 Days', '180+ Days'];
export const ageBucket = (d: number): string =>
  d <= 30 ? AGE_BUCKETS[0] : d <= 90 ? AGE_BUCKETS[1] : d <= 180 ? AGE_BUCKETS[2] : AGE_BUCKETS[3];

export function movementType(direction: unknown): string {
  const d = String(direction ?? '');
  return d === 'In' ? 'Receipt' : d === 'Out' ? 'Issue' : d === 'Internal' ? 'Transfer' : d || 'Other';
}

async function stockItems(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT min(b.id::text) id, b."itemId", max(b."itemCode") code, max(b."itemName") name,
       max(COALESCE(b."itemCategory", i.category)) category, max(i."itemType"::text) item_type,
       max(b.uom) uom, COALESCE(sum(b."availableQuantity"),0) qty, COALESCE(sum(b."reorderLevel"),0) reorder,
       bool_and(b."belowReorderLevel") all_below, COALESCE(sum(b."stockValue"),0) value
     FROM stock_balances b LEFT JOIN items i ON i.id::text = b."itemId"
     WHERE b."companyId" = $1 GROUP BY b."itemId" ORDER BY max(b."itemCode")`,
  );
  return {
    rows: rows.map((r) => {
      const status = stockStatus(num(r.qty), num(r.reorder), Boolean(r.all_below));
      const cls = stockClass(r.item_type);
      return {
        id: r.id,
        code: r.code,
        name: r.name,
        category: r.category || 'Uncategorised',
        class: cls,
        quantity: num(r.qty),
        uom: r.uom,
        value: num(r.value),
        status,
        groups: [
          status,
          ...(status === 'Low Stock' ? ['Low'] : []),
          ...(status === 'Out of Stock' ? ['Critical'] : []),
        ],
      };
    }),
  };
}

async function stockLocations(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT id, "itemCode", "itemName", "warehouseName", "locationName", "batchNumber",
            "availableQuantity", "reservedQuantity", uom, "stockValue"
     FROM stock_balances WHERE "companyId" = $1
     ORDER BY "warehouseName", "locationName", "itemCode" LIMIT 2000`,
  );
  return {
    rows: rows.map((r) => ({
      id: r.id,
      code: r.itemCode,
      name: r.itemName,
      warehouse: r.warehouseName || 'Unassigned',
      location: r.locationName || '',
      batch: r.batchNumber || '',
      quantity: num(r.availableQuantity),
      reserved: num(r.reservedQuantity),
      uom: r.uom,
      value: num(r.stockValue),
    })),
  };
}

/**
 * Value per item category with turnover = value issued in the last 12 months
 * (posted outward stock entry lines) over the current stock value.
 */
async function valuationCategories(q: CompanyQuery): Promise<Payload> {
  const stock = await q(
    `SELECT COALESCE(NULLIF(COALESCE(b."itemCategory", i.category), ''), 'Uncategorised') category,
       count(DISTINCT b."itemId") items, COALESCE(sum(b."stockValue"),0) value
     FROM stock_balances b LEFT JOIN items i ON i.id::text = b."itemId"
     WHERE b."companyId" = $1 GROUP BY 1`,
  );
  const issued = await q(
    `SELECT COALESCE(NULLIF(i.category, ''), 'Uncategorised') category, COALESCE(sum(l.amount),0) value
     FROM stock_entry_lines l JOIN stock_entries e ON e.id = l."stockEntryId"
     LEFT JOIN items i ON i.id::text = l."itemId"
     WHERE e."companyId" = $1 AND e."movementDirection"::text = 'Out' AND e."isPosted" = true
       AND e."postingDate" >= CURRENT_DATE - 365
     GROUP BY 1`,
  );
  const out = new Map(issued.map((r) => [String(r.category), num(r.value)]));
  const total = stock.reduce((s, r) => s + num(r.value), 0);
  return {
    rows: stock
      .map((r) => ({
        id: String(r.category),
        category: String(r.category),
        items: num(r.items),
        value: num(r.value),
        share: pct(num(r.value), total),
        issued12m: out.get(String(r.category)) ?? 0,
        turnover: num(r.value) > 0 ? round((out.get(String(r.category)) ?? 0) / num(r.value), 2) : null,
      }))
      .sort((a, b) => b.value - a.value),
  };
}

async function agingItems(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT id, "itemCode", "itemName", "warehouseName", "availableQuantity", uom, "stockValue",
       COALESCE("daysSinceLastMovement", CURRENT_DATE - COALESCE("lastIssueDate","lastReceiptDate","firstReceiptDate", CURRENT_DATE)) age
     FROM stock_balances WHERE "companyId" = $1 AND COALESCE("availableQuantity",0) > 0
     ORDER BY age DESC NULLS LAST`,
  );
  return {
    rows: rows.map((r) => ({
      id: r.id,
      code: r.itemCode,
      name: r.itemName,
      warehouse: r.warehouseName,
      quantity: num(r.availableQuantity),
      uom: r.uom,
      value: num(r.stockValue),
      age: num(r.age),
      bucket: ageBucket(num(r.age)),
    })),
  };
}

/** Stock entries of the last 30 days, the window the movement KPIs count. */
async function movements(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT e.id, e."entryNumber", e."postingDate", e."entryType"::text entry_type,
       e."movementDirection"::text direction, e."fromWarehouseName", e."toWarehouseName",
       e.status::text status, e."totalValue", e."referenceNumber",
       count(l.id) lines, COALESCE(sum(l."stockQuantity"),0) qty, string_agg(DISTINCT l."itemName", ', ') items
     FROM stock_entries e LEFT JOIN stock_entry_lines l ON l."stockEntryId" = e.id
     WHERE e."companyId" = $1 AND e."postingDate" >= CURRENT_DATE - 30
     GROUP BY e.id ORDER BY e."postingDate" DESC, e."entryNumber" DESC`,
  );
  return {
    rows: rows.map((r) => ({
      id: r.id,
      number: r.entryNumber,
      date: day(r.postingDate),
      type: movementType(r.direction),
      entryType: r.entry_type,
      items: r.items,
      lines: num(r.lines),
      quantity: num(r.qty),
      from: r.fromWarehouseName || '',
      to: r.toWarehouseName || '',
      reference: r.referenceNumber || '',
      value: num(r.totalValue),
      status: r.status,
    })),
  };
}

async function transfers(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT t.id, t."transferNumber", t."transferDate", t."fromWarehouseName", t."toWarehouseName",
       t.status::text status, t."totalValue", count(l.id) lines
     FROM stock_transfers t LEFT JOIN stock_transfer_lines l ON l."stockTransferId" = t.id
     WHERE t."companyId" = $1 GROUP BY t.id ORDER BY t."transferDate" DESC NULLS LAST LIMIT 500`,
  );
  return {
    rows: rows.map((r) => ({
      id: r.id,
      number: r.transferNumber,
      date: day(r.transferDate),
      route: `${r.fromWarehouseName || '?'} → ${r.toWarehouseName || '?'}`,
      lines: num(r.lines),
      value: num(r.totalValue),
      status: r.status,
    })),
  };
}

// --------------------------------------------------------------- production

const WO_ACTIVE = ['Submitted', 'Released', 'In Progress', 'On Hold'];
const WO_DONE = ['Completed', 'Closed'];

export function workOrderGroups(status: string, plannedEnd: string, today: string): string[] {
  const groups = [status];
  if (WO_ACTIVE.includes(status)) {
    groups.push('Active');
    if (plannedEnd && plannedEnd < today) groups.push('Delayed');
  }
  if (WO_DONE.includes(status)) groups.push('Completed');
  return [...new Set(groups)];
}

async function workOrderRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT id, "workOrderNumber", "itemCode", "itemName", "plannedQuantity", "producedQuantity", uom,
       COALESCE("actualStartDate","plannedStartDate") start_date, "plannedEndDate", status::text status,
       "workCenterName", "progressPercentage", CURRENT_DATE::text today
     FROM work_orders WHERE "companyId" = $1 ORDER BY "plannedEndDate" DESC NULLS LAST LIMIT 1000`,
  );
  return {
    rows: rows.map((r) => ({
      id: r.id,
      number: r.workOrderNumber,
      itemCode: r.itemCode,
      product: r.itemName,
      quantity: num(r.plannedQuantity),
      produced: num(r.producedQuantity),
      uom: r.uom,
      startDate: day(r.start_date),
      dueDate: day(r.plannedEndDate),
      workCenter: r.workCenterName || '',
      progress: num(r.progressPercentage),
      status: r.status,
      groups: workOrderGroups(String(r.status), day(r.plannedEndDate), String(r.today)),
    })),
  };
}

/** Material issued to production, per material, from posted Production Issue entries. */
async function materialsConsumed(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT l."itemCode" code, max(l."itemName") name, max(l."stockUom") uom,
       COALESCE(sum(l."stockQuantity"),0) qty, COALESCE(sum(l.amount),0) value,
       count(DISTINCT e."referenceId") orders
     FROM stock_entry_lines l JOIN stock_entries e ON e.id = l."stockEntryId"
     WHERE e."companyId" = $1 AND e."entryType"::text = 'Production Issue' AND e.status::text <> 'Cancelled'
     GROUP BY l."itemCode" ORDER BY value DESC NULLS LAST`,
  );
  const total = rows.reduce((s, r) => s + num(r.value), 0);
  return {
    rows: rows.map((r) => ({
      id: r.code,
      code: r.code,
      name: r.name,
      quantity: num(r.qty),
      uom: r.uom,
      value: num(r.value),
      share: pct(num(r.value), total),
      workOrders: num(r.orders),
    })),
  };
}

/**
 * Planned and actual material cost per work order. Nothing maintains the
 * work order's own cost columns, so planned = BOM material cost per unit
 * (the work order's BOM, else the item's default active BOM) x planned
 * quantity, and actual = value of posted Production Issue lines that
 * reference the work order. A stored non-zero column still wins.
 */
export const WORK_ORDER_MATERIAL_SQL = `
  WITH wo AS (
    SELECT w.id, w."workOrderNumber", w."itemName", w.status::text status, w."plannedEndDate",
      w."plannedQuantity", w."estimatedMaterialCost", w."actualMaterialCost",
      COALESCE(NULLIF(w."bomId", ''), (
        SELECT b.id::text FROM boms b
        WHERE b."companyId" = w."companyId" AND b."itemId" = w."itemId" AND b."isActive"
        ORDER BY b."isDefault" DESC, b.version DESC LIMIT 1)) bom_id
    FROM work_orders w
    WHERE w."companyId" = $1 AND w.status::text IN ('In Progress','Completed','Closed')),
  issued AS (
    SELECT e."referenceId" wo_id, COALESCE(sum(l.amount),0) value
    FROM stock_entries e JOIN stock_entry_lines l ON l."stockEntryId" = e.id
    WHERE e."companyId" = $1 AND e."entryType"::text = 'Production Issue' AND e.status::text = 'Posted'
    GROUP BY 1)
  SELECT wo.*,
    COALESCE(NULLIF(wo."estimatedMaterialCost",0), b."materialCost" / NULLIF(b.quantity,0) * wo."plannedQuantity", 0) est,
    COALESCE(NULLIF(wo."actualMaterialCost",0), i.value, 0) actual
  FROM wo LEFT JOIN boms b ON b.id::text = wo.bom_id
  LEFT JOIN issued i ON i.wo_id = wo.id::text`;

async function workOrderMaterialCost(q: CompanyQuery): Promise<Payload> {
  const rows = await q(`${WORK_ORDER_MATERIAL_SQL} ORDER BY wo."plannedEndDate" DESC NULLS LAST`);
  return {
    rows: rows.map((r) => ({
      id: r.id,
      number: r.workOrderNumber,
      product: r.itemName,
      estimated: round(num(r.est), 2),
      actual: round(num(r.actual), 2),
      variance: round(num(r.actual) - num(r.est), 2),
      variancePct: num(r.est) > 0 ? round(((num(r.actual) - num(r.est)) / num(r.est)) * 100) : null,
      status: r.status,
    })),
  };
}

async function productOutput(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT "itemCode" code, max("itemName") name, max(uom) uom, count(*) orders,
       COALESCE(sum("plannedQuantity"),0) planned, COALESCE(sum("producedQuantity"),0) produced,
       COALESCE(sum("acceptedQuantity"),0) accepted, COALESCE(sum("rejectedQuantity"),0) rejected,
       COALESCE(sum("scrapQuantity"),0) scrap,
       avg(("actualEndDate" - "actualStartDate") + 1) FILTER (WHERE "actualEndDate" IS NOT NULL AND "actualStartDate" IS NOT NULL) lead_days
     FROM work_orders WHERE "companyId" = $1 AND status::text IN ('In Progress','Completed','Closed')
     GROUP BY "itemCode" ORDER BY produced DESC`,
  );
  return {
    rows: rows.map((r) => {
      const inspected = num(r.accepted) + num(r.rejected);
      return {
        id: r.code,
        code: r.code,
        product: r.name,
        orders: num(r.orders),
        planned: num(r.planned),
        produced: num(r.produced),
        rejected: num(r.rejected) + num(r.scrap),
        uom: r.uom,
        yield: inspected > 0 ? pct(num(r.accepted), inspected) : null,
        leadDays: r.lead_days === null || r.lead_days === undefined ? null : round(num(r.lead_days)),
      };
    }),
  };
}

/** OEE factors from time and counts (see ReportLiveService.productionPerformance). */
export function oeeFactors(r: Row): { availability: number; performance: number; quality: number } {
  const ratio = (a: number, b: number) => (b > 0 ? Math.max(0, Math.min(1, a / b)) : 0);
  const availability = ratio(num(r.operating), num(r.planned));
  const performance = ratio(num(r.net), num(r.operating));
  const quality =
    num(r.total) > 0 ? ratio(num(r.good), num(r.total)) : ratio(num(r.productive), num(r.net));
  return { availability, performance, quality };
}

async function workCenterOee(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT COALESCE(work_center_id, work_center_name, machine_id, 'unassigned') id,
       COALESCE(work_center_name, machine_name, 'Unassigned') name, count(*) records,
       COALESCE(sum(planned_production_time),0) planned, COALESCE(sum(operating_time),0) operating,
       COALESCE(sum(net_operating_time),0) net, COALESCE(sum(fully_productive_time),0) productive,
       COALESCE(sum(total_count),0) total, COALESCE(sum(good_count),0) good
     FROM production_oee_records WHERE company_id = $1 AND record_date >= CURRENT_DATE - 30
     GROUP BY 1, 2`,
  );
  return {
    rows: rows
      .map((r) => {
        const f = oeeFactors(r);
        return {
          id: String(r.id),
          name: r.name,
          records: num(r.records),
          oee: round(f.availability * f.performance * f.quality * 100),
          availability: round(f.availability * 100),
          performance: round(f.performance * 100),
          quality: round(f.quality * 100),
        };
      })
      .sort((a, b) => b.oee - a.oee),
  };
}

// -------------------------------------------------------------- procurement

const PO_ISSUED = ['Approved', 'In Progress', 'Partially Received'];
const PO_RECEIVED = ['Fully Received', 'Closed'];

export function purchaseOrderGroups(status: string, deliveryDate: string, today: string): string[] {
  const groups = [status];
  if (!['Cancelled', 'Rejected'].includes(status)) groups.push('Total');
  if (PO_ISSUED.includes(status)) {
    groups.push('Issued');
    if (deliveryDate && deliveryDate < today) groups.push('Overdue');
  }
  if (PO_RECEIVED.includes(status)) groups.push('Received');
  return [...new Set(groups)];
}

async function purchaseOrderRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT p.id, p."poNumber", p."poDate", p."deliveryDate", p."vendorId", p."vendorName",
       COALESCE(NULLIF(v.category, ''), 'Uncategorised') category, p.status::text status,
       p."totalAmount", p."receivedPercentage", CURRENT_DATE::text today
     FROM purchase_orders p LEFT JOIN vendors v ON v.id::text = p."vendorId"
     WHERE p."companyId" = $1 ORDER BY p."poDate" DESC NULLS LAST LIMIT 1000`,
  );
  return {
    rows: rows.map((r) => ({
      id: r.id,
      number: r.poNumber,
      date: day(r.poDate),
      deliveryDate: day(r.deliveryDate),
      vendorId: r.vendorId,
      vendor: r.vendorName,
      category: r.category,
      amount: num(r.totalAmount),
      received: num(r.receivedPercentage),
      status: r.status,
      groups: purchaseOrderGroups(String(r.status), day(r.deliveryDate), String(r.today)),
    })),
  };
}

/**
 * Committed spend this year per vendor category (the spend KPI's basis),
 * against procurement budgets of type "category" with the same name.
 */
async function spendCategories(q: CompanyQuery): Promise<Payload> {
  const spend = await q(
    `SELECT COALESCE(NULLIF(v.category, ''), 'Uncategorised') category, count(*) orders,
       count(DISTINCT p."vendorId") vendors, COALESCE(sum(p."totalAmount"),0) spend
     FROM purchase_orders p LEFT JOIN vendors v ON v.id::text = p."vendorId"
     WHERE p."companyId" = $1 AND p.status::text NOT IN ('Draft','Cancelled','Rejected')
       AND p."poDate" >= date_trunc('year', CURRENT_DATE)
     GROUP BY 1`,
  );
  const budgets = await q(
    `SELECT lower(name) name, COALESCE(sum(budget),0) budget FROM procurement_budgets
     WHERE "companyId" = $1 AND lower("budgetType") = 'category' GROUP BY 1`,
  );
  const budgetOf = new Map(budgets.map((b) => [String(b.name), num(b.budget)]));
  const total = spend.reduce((s, r) => s + num(r.spend), 0);
  return {
    rows: spend
      .map((r) => {
        const budget = budgetOf.get(String(r.category).toLowerCase()) ?? null;
        return {
          id: String(r.category),
          category: String(r.category),
          orders: num(r.orders),
          vendors: num(r.vendors),
          spend: num(r.spend),
          share: pct(num(r.spend), total),
          budget,
          variance: budget === null ? null : round(budget - num(r.spend), 2),
        };
      })
      .sort((a, b) => b.spend - a.spend),
  };
}

// ------------------------------------------------------------------ registry

export interface DetailRowReport {
  title: string;
  category: string;
  build: (q: CompanyQuery) => Promise<Payload>;
}

export const DETAIL_ROW_REPORTS: Record<string, DetailRowReport> = {
  'inventory.stock.items': { title: 'Stock by Item', category: 'inventory', build: stockItems },
  'inventory.stock.locations': { title: 'Stock by Location', category: 'inventory', build: stockLocations },
  'inventory.valuation.categories': { title: 'Valuation by Category', category: 'inventory', build: valuationCategories },
  'inventory.aging.items': { title: 'Stock Aging Items', category: 'inventory', build: agingItems },
  'inventory.movement.entries': { title: 'Stock Movements', category: 'inventory', build: movements },
  'inventory.movement.transfers': { title: 'Stock Transfers', category: 'inventory', build: transfers },
  'production.work-orders.list': { title: 'Work Orders', category: 'production', build: workOrderRows },
  'production.material-consumption.materials': { title: 'Material Consumption', category: 'production', build: materialsConsumed },
  'production.material-consumption.work-orders': { title: 'Material Cost by Work Order', category: 'production', build: workOrderMaterialCost },
  'production.performance.products': { title: 'Output by Product', category: 'production', build: productOutput },
  'production.performance.work-centers': { title: 'OEE by Work Center', category: 'production', build: workCenterOee },
  'procurement.po.list': { title: 'Purchase Orders', category: 'procurement', build: purchaseOrderRows },
  'procurement.spend.categories': { title: 'Spend by Category', category: 'procurement', build: spendCategories },
};
