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
  return d === 'In'
    ? 'Receipt'
    : d === 'Out'
      ? 'Issue'
      : d === 'Internal'
        ? 'Transfer'
        : d || 'Other';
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
        turnover:
          num(r.value) > 0 ? round((out.get(String(r.category)) ?? 0) / num(r.value), 2) : null,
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
        leadDays:
          r.lead_days === null || r.lead_days === undefined ? null : round(num(r.lead_days)),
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

// ----------------------------------------------------------------------- hr

const PRESENT = ['Present', 'Late', 'Half Day', 'Work From Home', 'On Duty'];

export function attendanceGroups(status: string, lateBy: number, overtime: number): string[] {
  const groups = [status];
  if (PRESENT.includes(status)) groups.push('Present');
  if (status === 'Late' || lateBy > 0) groups.push('Late');
  if (overtime > 0) groups.push('Overtime');
  return [...new Set(groups)];
}

/** Attendance marked in the last 30 days (the window of the attendance KPIs). */
async function attendanceRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT a.id, a.date, a.status::text status, a."checkInTime", a."checkOutTime", a."workingHours",
       a."overtimeHours", a."lateBy", e.id employee_id, e."employeeCode", e."fullName", e."firstName", e."lastName",
       COALESCE(d.name, 'Unassigned') dept, (a.date = CURRENT_DATE) today
     FROM hr_attendance a JOIN hr_employees e ON e.id = a."employeeId"
     LEFT JOIN hr_departments d ON d.id = e."departmentId"
     WHERE a."companyId" = $1 AND a.date >= CURRENT_DATE - 30
       AND NOT COALESCE(a."isHoliday",false) AND NOT COALESCE(a."isWeekOff",false)
     ORDER BY a.date DESC, e."employeeCode" LIMIT 3000`,
  );
  return {
    rows: rows.map((r) => ({
      id: r.id,
      employeeId: r.employee_id,
      code: r.employeeCode,
      name: r.fullName || [r.firstName, r.lastName].filter(Boolean).join(' '),
      department: r.dept,
      date: day(r.date),
      checkIn: r.checkInTime ? String(r.checkInTime).slice(0, 5) : '',
      checkOut: r.checkOutTime ? String(r.checkOutTime).slice(0, 5) : '',
      hours: num(r.workingHours),
      overtime: num(r.overtimeHours),
      status: r.status,
      groups: attendanceGroups(String(r.status), num(r.lateBy), num(r.overtimeHours)),
      periods: r.today ? ['30d', 'today'] : ['30d'],
    })),
  };
}

/** Payslips of the latest payroll period (the period the payroll KPIs show). */
async function payslipRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT id, "payslipNumber", "employeeId", "employeeCode", "employeeName",
       COALESCE("departmentName",'Unassigned') dept, "designationName", "periodMonth", "periodYear",
       "paidDays", "grossEarnings", "grossDeductions", "netPayable", "paymentStatus", status
     FROM payroll_payslips WHERE "companyId" = $1
       AND "periodYear" * 100 + "periodMonth" = (SELECT max("periodYear" * 100 + "periodMonth") FROM payroll_payslips WHERE "companyId" = $1)
     ORDER BY "employeeCode"`,
  );
  return {
    rows: rows.map((r) => {
      const paid = String(r.paymentStatus ?? '').toLowerCase() === 'paid';
      return {
        id: r.id,
        employeeId: r.employeeId,
        code: r.employeeCode,
        name: r.employeeName,
        department: r.dept,
        designation: r.designationName || '',
        period: `${r.periodYear}-${String(r.periodMonth).padStart(2, '0')}`,
        paidDays: num(r.paidDays),
        gross: num(r.grossEarnings),
        deductions: num(r.grossDeductions),
        net: num(r.netPayable),
        status: r.paymentStatus || r.status,
        groups: [
          String(r.paymentStatus || r.status),
          ...(num(r.grossDeductions) > 0 ? ['Deductions'] : []),
          ...(paid ? ['Paid'] : ['Unpaid']),
        ],
      };
    }),
  };
}

export function reviewGroups(
  rating: number | null,
  status: string,
  dueDate: string,
  horizon: string,
): string[] {
  const groups: string[] = [];
  if (rating !== null && rating >= 4) groups.push('High');
  if (rating !== null && rating < 2.5) groups.push('Low');
  if (
    !['completed', 'closed', 'acknowledged'].includes(status.toLowerCase()) &&
    dueDate &&
    dueDate <= horizon
  ) {
    groups.push('Due');
  }
  return groups;
}

async function reviewRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT r.id, r."reviewNumber", r."employeeId", COALESCE(e."employeeCode", r."employeeCode") code,
       COALESCE(e."fullName", r."employeeName") name, COALESCE(d.name, r.department, 'Unassigned') dept,
       r.designation, r.cycle, r."reviewPeriodFrom", r."reviewPeriodTo", r."reviewDate", r."scheduledDate",
       COALESCE(r.status,'') status, COALESCE(r."calibratedRating", r."finalRating", r."managerRating") rating,
       r."reviewerName", (CURRENT_DATE + 30)::text horizon
     FROM hr_performance_reviews r LEFT JOIN hr_employees e ON e.id = r."employeeId"
     LEFT JOIN hr_departments d ON d.id = e."departmentId"
     WHERE r."companyId" = $1 ORDER BY COALESCE(r."reviewDate", r."scheduledDate") DESC NULLS LAST`,
  );
  return {
    rows: rows.map((r) => {
      const rating = r.rating === null || r.rating === undefined ? null : round(num(r.rating));
      const due = day(r.scheduledDate) || day(r.reviewPeriodTo);
      return {
        id: r.id,
        employeeId: r.employeeId,
        code: r.code,
        name: r.name,
        department: r.dept,
        designation: r.designation || '',
        period:
          [day(r.reviewPeriodFrom), day(r.reviewPeriodTo)].filter(Boolean).join(' to ') ||
          r.cycle ||
          '',
        reviewer: r.reviewerName || '',
        rating,
        reviewDate: day(r.reviewDate) || due,
        status: r.status || 'Draft',
        groups: reviewGroups(rating, String(r.status), due, String(r.horizon)),
      };
    }),
  };
}

// ---------------------------------------------------------------------- crm

const LEAD_QUALIFIED = ['qualified', 'proposal', 'negotiation', 'won'];

async function leadRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT id, "firstName", "lastName", company, email, COALESCE(NULLIF(trim("leadSource"), ''), 'Unknown') source,
       status, "estimatedValue", "assignedTo", "createdAt",
       EXTRACT(EPOCH FROM (now() - "updatedAt")) / 86400 idle,
       ("createdAt" >= date_trunc('month', now())) this_month
     FROM crm_leads WHERE "companyId" = $1 ORDER BY "createdAt" DESC LIMIT 2000`,
  );
  return {
    rows: rows.map((r) => {
      const status = String(r.status ?? '');
      const closed = ['won', 'lost'].includes(status);
      return {
        id: r.id,
        name: [r.firstName, r.lastName].filter(Boolean).join(' '),
        company: r.company || '',
        source: r.source,
        value: num(r.estimatedValue),
        created: day(r.createdAt),
        idleDays: closed ? null : round(num(r.idle), 0),
        status,
        groups: [status, ...(LEAD_QUALIFIED.includes(status) ? ['Qualified'] : [])],
        periods: r.this_month ? ['all', 'month'] : ['all'],
      };
    }),
  };
}

const CLOSED_WON = ['closed_won', 'won'];
const CLOSED_LOST = ['closed_lost', 'lost'];

async function opportunityRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT id, "opportunityNumber", name, "customerName", COALESCE("ownerName", 'Unassigned') owner,
       stage, COALESCE(probability,0) probability, amount, "expectedCloseDate", "actualCloseDate"
     FROM crm_opportunities WHERE "companyId" = $1 AND COALESCE("isActive", true)
     ORDER BY "expectedCloseDate" NULLS LAST`,
  );
  return {
    rows: rows.map((r) => {
      const stage = String(r.stage ?? '');
      const state = CLOSED_WON.includes(stage)
        ? 'Won'
        : CLOSED_LOST.includes(stage)
          ? 'Lost'
          : 'Open';
      return {
        id: r.id,
        number: r.opportunityNumber,
        name: r.name,
        customer: r.customerName || '',
        owner: r.owner,
        stage,
        probability: num(r.probability),
        closeDate: day(r.actualCloseDate) || day(r.expectedCloseDate),
        amount: num(r.amount),
        weighted: state === 'Open' ? round((num(r.amount) * num(r.probability)) / 100, 0) : null,
        status: state,
        groups: [stage, state],
      };
    }),
  };
}

async function customerRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT id, "customerCode", "customerName", "customerType"::text type, industry, territory,
       COALESCE("salesPerson", '') sales_person, "createdAt", "totalSales", "lastSaleDate", status::text status,
       ("createdAt" >= now() - interval '90 days') is_new,
       (SELECT k.id FROM crm_customers k WHERE k."companyId"::text = $1
          AND (k.id::text = customers.id::text OR lower(k."customerName") = lower(customers."customerName"))
        LIMIT 1) crm_id
     FROM customers WHERE "companyId" = $1 ORDER BY "createdAt" DESC LIMIT 2000`,
  );
  return {
    rows: rows.map((r) => {
      const lost = ['inactive', 'blocked', 'closed'].includes(String(r.status).toLowerCase());
      return {
        id: r.id,
        // The CRM record of the same customer; null when CRM has none.
        crmId: r.crm_id ?? null,
        code: r.customerCode,
        name: r.customerName,
        type: r.type || '',
        industry: r.industry || '',
        territory: r.territory || '',
        salesPerson: r.sales_person,
        since: day(r.createdAt),
        totalSales: num(r.totalSales),
        lastSale: day(r.lastSaleDate),
        status: r.status,
        groups: [String(r.status), ...(r.is_new ? ['New'] : []), lost ? 'Lost' : 'Retained'],
      };
    }),
  };
}

// -------------------------------------------------------------------- sales

/** Booked order lines (not draft or cancelled), the basis of top products. */
async function salesLineRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT i.id, o.id order_id, o."orderNumber", o."orderDate", o."customerName", o.status,
       COALESCE(i."itemCode", i."itemName") product_id, i."itemName", i.quantity, i.uom, i."lineTotal"
     FROM sales_order_items i JOIN sales_orders o ON o.id = i."orderId"
     WHERE o."companyId" = $1 AND o.status NOT IN ('cancelled','draft')
     ORDER BY o."orderDate" DESC NULLS LAST LIMIT 3000`,
  );
  return {
    rows: rows.map((r) => ({
      id: r.id,
      orderId: r.order_id,
      number: r.orderNumber,
      date: day(r.orderDate),
      customer: r.customerName,
      productId: String(r.product_id ?? ''),
      product: r.itemName,
      quantity: num(r.quantity),
      uom: r.uom,
      value: num(r.lineTotal),
      status: r.status,
    })),
  };
}

async function salespersonRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT COALESCE("salesPersonId","salesPersonName",'unassigned') id, COALESCE("salesPersonName",'Unassigned') name,
       count(*) orders, COALESCE(sum("totalAmount"),0) revenue,
       count(*) FILTER (WHERE status IN ('delivered','completed')) delivered,
       max("orderDate") last_order
     FROM sales_orders WHERE "companyId" = $1 AND status NOT IN ('cancelled','draft')
     GROUP BY 1, 2 ORDER BY revenue DESC`,
  );
  const total = rows.reduce((s, r) => s + num(r.revenue), 0);
  return {
    rows: rows.map((r) => ({
      id: String(r.id),
      name: r.name,
      orders: num(r.orders),
      revenue: num(r.revenue),
      share: pct(num(r.revenue), total),
      avgOrder: num(r.orders) ? round(num(r.revenue) / num(r.orders), 0) : 0,
      delivered: num(r.delivered),
      lastOrder: day(r.last_order),
    })),
  };
}

// ------------------------------------------------------------------ quality

async function ncrRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT n.id, n."ncrNumber", n.title, n.source, n.severity::text severity, n.status::text status,
       n."reportedBy", n."reportedDate", n."assignedTo",
       CURRENT_DATE - COALESCE(n."reportedDate", n."createdAt"::date) age,
       (SELECT string_agg(c."capaNumber", ', ') FROM capas c WHERE c."companyId" = n."companyId" AND c."ncrId"::text = n.id::text) capas
     FROM ncrs n WHERE n."companyId" = $1 ORDER BY n."createdAt" DESC`,
  );
  return {
    rows: rows.map((r) => {
      const closed = String(r.status) === 'closed';
      return {
        id: r.id,
        number: r.ncrNumber,
        title: r.title,
        source: r.source || '',
        severity: r.severity,
        reportedBy: r.reportedBy || '',
        assignedTo: r.assignedTo || '',
        date: day(r.reportedDate),
        age: closed ? null : num(r.age),
        capa: r.capas || '',
        status: r.status,
        groups: [String(r.status), closed ? 'Closed' : 'Open'],
      };
    }),
  };
}

// ----------------------------------------------------------------- projects

export function projectGroups(p: {
  status: string;
  budget: number;
  actual: number;
  progress: number;
  schedule: number;
}): string[] {
  const active = !['completed', 'closed', 'cancelled'].includes(p.status.toLowerCase());
  const groups = [p.status];
  if (active) groups.push('Active');
  if (p.budget > 0) groups.push(p.actual <= p.budget ? 'On Budget' : 'Over Budget');
  if (active) groups.push(p.progress >= p.schedule ? 'On Schedule' : 'Behind Schedule');
  return groups;
}

async function projectRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT p.id, p.name, p.project_code, p."clientName", p.status, COALESCE(p.budget_allocated,0) budget,
       COALESCE(p.budget_spent,0) spent, COALESCE(p.progress,0) progress,
       COALESCE(p.planned_start, p."startDate") s, COALESCE(p.planned_end, p."endDate") e,
       COALESCE(u."fullName", NULLIF(trim(concat(u."firstName", ' ', u."lastName")), ''), '') manager
     FROM projects p LEFT JOIN it_users u ON u.id::text = COALESCE(p.project_manager_id, p."managerId")::text
     WHERE p."companyId" = $1 ORDER BY p."createdAt" DESC`,
  );
  const now = Date.now();
  return {
    rows: rows.map((p) => {
      const s = p.s ? new Date(String(p.s)).getTime() : 0;
      const e = p.e ? new Date(String(p.e)).getTime() : 0;
      const schedule =
        s && e && e > s ? round(Math.min(100, Math.max(0, ((now - s) / (e - s)) * 100)), 0) : 0;
      const row = {
        status: String(p.status ?? 'unknown'),
        budget: num(p.budget),
        actual: num(p.spent),
        progress: num(p.progress),
        schedule,
      };
      return {
        id: p.id,
        code: p.project_code || '',
        name: p.name,
        client: p.clientName || '',
        manager: p.manager,
        ...row,
        end: day(p.e),
        groups: projectGroups(row),
      };
    }),
  };
}

/**
 * Active employees with their current project allocations (allocations are
 * keyed by user account; employees link through hr_employees.userId), plus
 * allocated users without an employee record.
 */
async function resourceRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `WITH alloc AS (
       SELECT r.user_id::text user_id, string_agg(DISTINCT p.name, ', ') projects,
         string_agg(DISTINCT r.role, ', ') roles, COALESCE(sum(r.allocation_percentage),0) pct,
         COALESCE(sum(r.total_hours_allocated),0) hours, COALESCE(sum(r.total_hours_spent),0) spent
       FROM project_resources r JOIN projects p ON p.id = r.project_id
       WHERE r."companyId" = $1 AND (r.end_date IS NULL OR r.end_date >= CURRENT_DATE)
       GROUP BY 1)
     SELECT e.id::text id, e."employeeCode" code, e."fullName" name, d.name dept, a.*
     FROM hr_employees e LEFT JOIN hr_departments d ON d.id = e."departmentId"
     LEFT JOIN alloc a ON a.user_id = e."userId"::text
     WHERE e."companyId" = $1 AND NOT COALESCE(e."isExited",false)
     UNION ALL
     SELECT a.user_id, NULL, COALESCE(u."fullName", u.username), u.department, a.*
     FROM alloc a LEFT JOIN it_users u ON u.id::text = a.user_id
     WHERE NOT EXISTS (SELECT 1 FROM hr_employees e WHERE e."companyId" = $1 AND e."userId"::text = a.user_id)`,
  );
  return {
    rows: rows
      .map((r) => {
        const allocated = r.user_id !== null && r.user_id !== undefined;
        return {
          id: r.id,
          isEmployee: r.code !== null && r.code !== undefined,
          code: r.code || '',
          name: r.name || '',
          department: r.dept || '',
          role: r.roles || '',
          projects: r.projects || '',
          allocation: allocated ? num(r.pct) : 0,
          hours: num(r.hours),
          spent: num(r.spent),
          utilization: num(r.hours) > 0 ? pct(num(r.spent), num(r.hours)) : null,
          status: allocated ? 'Allocated' : 'Available',
        };
      })
      .sort((a, b) => b.allocation - a.allocation || String(a.name).localeCompare(String(b.name))),
  };
}

// ----------------------------------------------------------------- accounts

const CLAIM_PENDING = ['pending', 'draft', 'submitted'];

async function expenseClaimRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT c.id, c."claimNumber", c."employeeId", COALESCE(e."fullName", c."employeeName") name,
       COALESCE(d.name, '') dept, COALESCE(c.category, 'Other') category, c."totalAmount", c.status::text status,
       c."claimDate", c."approvedDate", c."paidDate"
     FROM expense_claims c LEFT JOIN hr_employees e ON e.id::text = c."employeeId"
     LEFT JOIN hr_departments d ON d.id = e."departmentId"
     WHERE c."companyId" = $1 ORDER BY c."claimDate" DESC NULLS LAST`,
  );
  return {
    rows: rows.map((r) => {
      const status = String(r.status ?? '');
      return {
        id: r.id,
        number: r.claimNumber,
        employee: r.name,
        department: r.dept,
        category: r.category,
        amount: num(r.totalAmount),
        date: day(r.claimDate),
        approved: day(r.approvedDate),
        paid: day(r.paidDate),
        status,
        groups: [status, ...(CLAIM_PENDING.includes(status.toLowerCase()) ? ['Pending'] : [])],
      };
    }),
  };
}

async function pettyCashRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT id, date, purpose, custodian, COALESCE(category, 'Other') category, amount, status::text status,
       "receiptNumber", "approvedBy"
     FROM petty_cash WHERE "companyId" = $1 ORDER BY date DESC NULLS LAST`,
  );
  return {
    rows: rows.map((r) => {
      const repl = String(r.category).toLowerCase() === 'replenishment';
      return {
        id: r.id,
        date: day(r.date),
        description: r.purpose || '',
        custodian: r.custodian || '',
        category: r.category,
        type: repl ? 'Replenishment' : 'Disbursement',
        amount: num(r.amount),
        receipt: r.receiptNumber || '',
        status: r.status,
      };
    }),
  };
}

// -------------------------------------------------------------- after-sales

const CALL_OPEN = ['open', 'pending', 'acknowledged', 'assigned', 'in_progress', 'on_hold'];

async function serviceCallRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT id, COALESCE("requestNumber", "requestCode") number, "requestDate", "customerName", "productName",
       COALESCE("issueCategory", "requestType"::text) issue, priority, "assignedTechnician", status,
       "slaBreached", "completedAt", "closedAt"
     FROM service_requests WHERE "companyId" = $1 AND COALESCE("isActive", true)
     ORDER BY "requestDate" DESC NULLS LAST`,
  );
  return {
    rows: rows.map((r) => {
      const status = String(r.status ?? 'unknown');
      return {
        id: r.id,
        number: r.number,
        date: day(r.requestDate),
        customer: r.customerName || '',
        product: r.productName || '',
        issue: r.issue || '',
        priority: r.priority || '',
        technician: r.assignedTechnician || '',
        slaBreached: r.slaBreached ? 'Yes' : '',
        status,
        groups: [status, CALL_OPEN.includes(status.toLowerCase()) ? 'Open' : 'Closed'],
      };
    }),
  };
}

const CLAIM_APPROVED = ['approved', 'resolved', 'closed', 'settled'];

async function warrantyClaimRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT id, COALESCE("claimNumber", "claimCode") number, "claimDate", "productName", "serialNumber",
       "customerName", COALESCE("problemReported", "issueDescription") issue, "totalClaimValue", status
     FROM warranty_claims WHERE "companyId" = $1 AND COALESCE("isActive", true)
     ORDER BY "claimDate" DESC NULLS LAST`,
  );
  return {
    rows: rows.map((r) => {
      const status = String(r.status ?? '');
      const s = status.toLowerCase();
      const outcome = CLAIM_APPROVED.includes(s)
        ? 'Approved'
        : s === 'rejected'
          ? 'Rejected'
          : 'Pending';
      return {
        id: r.id,
        number: r.number,
        date: day(r.claimDate),
        product: r.productName || 'Unknown',
        serial: r.serialNumber || '',
        customer: r.customerName || '',
        issue: r.issue || '',
        value: num(r.totalClaimValue),
        status,
        groups: [status, outcome],
      };
    }),
  };
}

export function npsCategory(score: unknown): string | null {
  if (score === null || score === undefined || score === '') return null;
  const n = num(score);
  return n >= 9 ? 'Promoter' : n >= 7 ? 'Passive' : 'Detractor';
}

async function feedbackRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT id, "feedbackNumber", "feedbackDate", "customerName", COALESCE("serviceType", 'General') category,
       "engineerName", "overallSatisfaction", "npsRating", "feedbackChannel"
     FROM customer_feedback WHERE "companyId" = $1 AND "overallSatisfaction" IS NOT NULL
     ORDER BY "feedbackDate" DESC NULLS LAST`,
  );
  return {
    rows: rows.map((r) => {
      const nps = npsCategory(r.npsRating);
      return {
        id: r.id,
        number: r.feedbackNumber,
        date: day(r.feedbackDate),
        customer: r.customerName || '',
        category: r.category,
        engineer: r.engineerName || '',
        channel: r.feedbackChannel || '',
        rating: num(r.overallSatisfaction),
        stars: String(Math.round(num(r.overallSatisfaction))),
        nps: r.npsRating === null || r.npsRating === undefined ? null : num(r.npsRating),
        status: nps ?? '',
        groups: nps ? [nps] : [],
      };
    }),
  };
}

// ---------------------------------------------------------------- logistics

async function vehicleRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT v.id, COALESCE(v."registrationNumber", v."vehicleCode") vehicle, v."vehicleName", v."vehicleType" type,
       v.status::text status, COALESCE(v."totalKmRun", v."currentOdometerReading", 0) mileage,
       COALESCE(v."monthlyMaintenanceCost",0) maint, COALESCE(v."nextServiceDate", v."nextServiceDue") next_service,
       COALESCE(v."currentDriverName", '') driver, COALESCE(t.days,0) days, COALESCE(t.fuel,0) fuel,
       CURRENT_DATE::text today
     FROM logistics_vehicles v
     LEFT JOIN (SELECT "vehicleId", sum("fuelConsumed") fuel, count(DISTINCT "actualStartTime"::date) days
                FROM logistics_trips WHERE "companyId" = $1 AND "actualStartTime" >= now() - interval '30 days'
                GROUP BY 1) t ON t."vehicleId" = v.id
     WHERE v."companyId" = $1 AND COALESCE(v."isActive", true) ORDER BY 2`,
  );
  return {
    rows: rows.map((v) => {
      const status = String(v.status ?? '');
      const due = day(v.next_service);
      const maintenance =
        status.toLowerCase().includes('maint') || (due !== '' && due <= String(v.today));
      return {
        id: v.id,
        vehicle: v.vehicle,
        name: v.vehicleName || '',
        type: v.type || '',
        driver: v.driver,
        utilization: pct(num(v.days), 30),
        mileage: num(v.mileage),
        fuel: num(v.fuel),
        nextService: due,
        maintenanceCost: num(v.maint),
        status,
        groups: [status, ...(maintenance ? ['Maintenance'] : [])],
      };
    }),
  };
}

/**
 * Column choices for logistics_shipments (the store the logistics screens and
 * dispatch/deliver flow write; the older `shipments` table is no longer fed).
 */
export const SHIPMENT_COLUMNS = `
  COALESCE(NULLIF("transportCompanyName", ''), NULLIF("carrierName", ''), 'Unassigned') carrier,
  COALESCE("dispatchedDate", "dispatchDate", "actualPickupDate") ship_date,
  COALESCE("plannedDeliveryDate", "scheduledDeliveryDate", "estimatedDeliveryDate") expected_date,
  "actualDeliveryDate" delivered_date,
  COALESCE(NULLIF("totalAmount", 0), "totalCharges", "freightCharges", 0) cost`;

async function shipmentRows(q: CompanyQuery): Promise<Payload> {
  const rows = await q(
    `SELECT id, "shipmentNumber", COALESCE("referenceNumber", "orderReference") ref, "destinationName",
       "destinationCity", "totalWeight", "weightUnit", COALESCE(status, 'unknown') status, ${SHIPMENT_COLUMNS}
     FROM logistics_shipments WHERE "companyId" = $1 AND COALESCE("isActive", true)
     ORDER BY COALESCE("dispatchedDate", "createdAt") DESC`,
  );
  return {
    rows: rows.map((r) => {
      const delivered = day(r.delivered_date);
      const expected = day(r.expected_date);
      return {
        id: r.id,
        number: r.shipmentNumber,
        reference: r.ref || '',
        carrier: r.carrier,
        shipDate: day(r.ship_date),
        expected,
        delivered,
        onTime: delivered ? (!expected || delivered <= expected ? 'On time' : 'Late') : '',
        destination: [r.destinationName, r.destinationCity].filter(Boolean).join(', '),
        weight: r.totalWeight === null || r.totalWeight === undefined ? null : num(r.totalWeight),
        weightUnit: r.weightUnit || '',
        cost: num(r.cost),
        status: r.status,
      };
    }),
  };
}

// ------------------------------------------------------- bank reconciliation

export interface ReconStatementLine {
  amount: number; // credit - debit (money into the account is positive)
  matched: boolean;
}
export interface ReconLedgerLine {
  amount: number; // debit - credit
  reconciled: boolean;
}

/**
 * The reconciliation proof BankReconciliationService uses, over everything
 * not yet reconciled: unreconciled book lines are deposits in transit /
 * outstanding payments; unmatched statement lines are credits / debits not
 * yet in the books.
 */
export function reconciliationProof(
  bookBalance: number,
  bankBalance: number | null,
  ledger: ReconLedgerLine[],
  statement: ReconStatementLine[],
) {
  const sum = (xs: number[]) =>
    round(
      xs.reduce((a, b) => a + b, 0),
      2,
    );
  const openLedger = ledger.filter((g) => !g.reconciled);
  const openStatement = statement.filter((s) => !s.matched);
  const depositsInTransit = sum(openLedger.map((g) => Math.max(g.amount, 0)));
  const outstandingPayments = sum(openLedger.map((g) => Math.max(-g.amount, 0)));
  const unrecordedCredits = sum(openStatement.map((s) => Math.max(s.amount, 0)));
  const unrecordedDebits = sum(openStatement.map((s) => Math.max(-s.amount, 0)));
  const adjustedBookBalance = round(bookBalance + unrecordedCredits - unrecordedDebits, 2);
  const adjustedBankBalance =
    bankBalance === null ? null : round(bankBalance + depositsInTransit - outstandingPayments, 2);
  return {
    bookBalance: round(bookBalance, 2),
    bankBalance,
    depositsInTransit,
    outstandingPayments,
    unrecordedCredits,
    unrecordedDebits,
    adjustedBookBalance,
    adjustedBankBalance,
    difference:
      adjustedBankBalance === null ? null : round(adjustedBankBalance - adjustedBookBalance, 2),
    reconciledCount:
      statement.filter((x) => x.matched).length + ledger.filter((x) => x.reconciled).length,
    unmatchedCount: openStatement.length + openLedger.length,
  };
}

/** Statement and book lines of every active bank account, flagged matched or not. */
async function reconciliationLines(q: CompanyQuery): Promise<Row[]> {
  return q(
    `SELECT 'Bank' side, s.id, s."bankAccountId" bank_id, b."accountName" bank, s."transactionDate" d,
       COALESCE(s.description, s."referenceNumber", '') description, s."referenceNumber" ref,
       COALESCE(s."creditAmount",0) - COALESCE(s."debitAmount",0) amount, s."isMatched" done, s.balance,
       s."createdAt" created
     FROM bank_statements s JOIN bank_accounts b ON b.id::text = s."bankAccountId"::text
     WHERE s."companyId" = $1
     UNION ALL
     SELECT 'Book', g.id, b.id::text, b."accountName", g."postingDate", COALESCE(g.description, ''), g."referenceNumber",
       COALESCE(g."debitAmount",0) - COALESCE(g."creditAmount",0), COALESCE(g."isReconciled", false), NULL, g."createdAt"
     FROM general_ledger g JOIN bank_accounts b ON b."glAccountId"::text = g."accountId"::text AND b."companyId"::text = g."companyId"::text
     WHERE g."companyId"::text = $1 AND g.status::text = 'Posted' AND g."postingDate" <= CURRENT_DATE
     ORDER BY 5 DESC, 11 DESC`,
  );
}

export async function bankReconciliation(q: CompanyQuery): Promise<Payload> {
  const banks = await q(
    `SELECT b.id::text id, b."accountName", b."bankName", b."accountNumber", b."glAccountId", b."lastReconciledDate",
       (SELECT r.status::text FROM bank_reconciliations r WHERE r."companyId"::text = b."companyId"::text AND r."bankAccountId"::text = b.id::text
        ORDER BY r."statementEndDate" DESC LIMIT 1) last_status,
       (SELECT s.balance FROM bank_statements s WHERE s."companyId"::text = b."companyId"::text AND s."bankAccountId"::text = b.id::text
          AND s.balance IS NOT NULL ORDER BY s."transactionDate" DESC, s."createdAt" DESC LIMIT 1) bank_balance
     FROM bank_accounts b WHERE b."companyId" = $1 AND lower(COALESCE(b.status::text, 'active')) = 'active'
     ORDER BY b."isDefault" DESC, b."accountName"`,
  );
  const lines = await reconciliationLines(q);
  const accounts = banks.map((b) => {
    const mine = lines.filter((l) => l.bank_id === b.id);
    const ledger = mine.filter((l) => l.side === 'Book');
    const statement = mine.filter((l) => l.side === 'Bank');
    const proof = reconciliationProof(
      ledger.reduce((sum, l) => sum + num(l.amount), 0),
      b.bank_balance === null || b.bank_balance === undefined ? null : num(b.bank_balance),
      ledger.map((l) => ({ amount: num(l.amount), reconciled: Boolean(l.done) })),
      statement.map((l) => ({ amount: num(l.amount), matched: Boolean(l.done) })),
    );
    return {
      id: b.id,
      name: b.accountName,
      bank: [b.bankName, b.accountNumber ? `••${String(b.accountNumber).slice(-4)}` : '']
        .filter(Boolean)
        .join(' '),
      linkedToLedger: Boolean(b.glAccountId),
      lastReconciled: day(b.lastReconciledDate),
      lastStatus: b.last_status ?? null,
      statementLines: statement.length,
      ...proof,
      unmatched: mine
        .filter((l) => !l.done)
        .slice(0, 50)
        .map((l) => ({
          id: l.id,
          side: l.side,
          date: day(l.d),
          description: l.description,
          reference: l.ref || '',
          amount: num(l.amount),
          type: num(l.amount) >= 0 ? 'Money in' : 'Money out',
        })),
    };
  });
  return { accounts };
}

async function reconciliationRows(q: CompanyQuery): Promise<Payload> {
  const lines = await reconciliationLines(q);
  return {
    rows: lines.slice(0, 3000).map((l) => ({
      id: l.id,
      account: l.bank,
      accountId: l.bank_id,
      side: l.side === 'Bank' ? 'Bank statement' : 'Books',
      date: day(l.d),
      description: l.description,
      reference: l.ref || '',
      amount: num(l.amount),
      type: num(l.amount) >= 0 ? 'Money in' : 'Money out',
      status: l.done ? 'Reconciled' : 'Unmatched',
    })),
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
  'inventory.stock.locations': {
    title: 'Stock by Location',
    category: 'inventory',
    build: stockLocations,
  },
  'inventory.valuation.categories': {
    title: 'Valuation by Category',
    category: 'inventory',
    build: valuationCategories,
  },
  'inventory.aging.items': { title: 'Stock Aging Items', category: 'inventory', build: agingItems },
  'inventory.movement.entries': {
    title: 'Stock Movements',
    category: 'inventory',
    build: movements,
  },
  'inventory.movement.transfers': {
    title: 'Stock Transfers',
    category: 'inventory',
    build: transfers,
  },
  'production.work-orders.list': {
    title: 'Work Orders',
    category: 'production',
    build: workOrderRows,
  },
  'production.material-consumption.materials': {
    title: 'Material Consumption',
    category: 'production',
    build: materialsConsumed,
  },
  'production.material-consumption.work-orders': {
    title: 'Material Cost by Work Order',
    category: 'production',
    build: workOrderMaterialCost,
  },
  'production.performance.products': {
    title: 'Output by Product',
    category: 'production',
    build: productOutput,
  },
  'production.performance.work-centers': {
    title: 'OEE by Work Center',
    category: 'production',
    build: workCenterOee,
  },
  'procurement.po.list': {
    title: 'Purchase Orders',
    category: 'procurement',
    build: purchaseOrderRows,
  },
  'procurement.spend.categories': {
    title: 'Spend by Category',
    category: 'procurement',
    build: spendCategories,
  },
  'hr.attendance.records': { title: 'Attendance Records', category: 'hr', build: attendanceRows },
  'hr.payroll.payslips': { title: 'Payslips', category: 'hr', build: payslipRows },
  'hr.performance.reviews': { title: 'Performance Reviews', category: 'hr', build: reviewRows },
  'crm.leads.list': { title: 'Leads', category: 'crm', build: leadRows },
  'crm.pipeline.opportunities': { title: 'Opportunities', category: 'crm', build: opportunityRows },
  'crm.customers.list': { title: 'Customers', category: 'crm', build: customerRows },
  'sales.performance.lines': { title: 'Order Lines', category: 'sales', build: salesLineRows },
  'sales.performance.salespeople': {
    title: 'Sales by Salesperson',
    category: 'sales',
    build: salespersonRows,
  },
  'quality.ncr-capa.ncrs': { title: 'Nonconformance Reports', category: 'quality', build: ncrRows },
  'project-management.performance.projects': {
    title: 'Projects',
    category: 'project-management',
    build: projectRows,
  },
  'project-management.resources.people': {
    title: 'Resources',
    category: 'project-management',
    build: resourceRows,
  },
  'accounts.expense-claims.list': {
    title: 'Expense Claims',
    category: 'accounts',
    build: expenseClaimRows,
  },
  'accounts.petty-cash.transactions': {
    title: 'Petty Cash Transactions',
    category: 'accounts',
    build: pettyCashRows,
  },
  'after-sales.service-calls.list': {
    title: 'Service Calls',
    category: 'after-sales',
    build: serviceCallRows,
  },
  'after-sales.warranty.claims': {
    title: 'Warranty Claims',
    category: 'after-sales',
    build: warrantyClaimRows,
  },
  'after-sales.satisfaction.responses': {
    title: 'Feedback Responses',
    category: 'after-sales',
    build: feedbackRows,
  },
  'logistics.fleet.vehicles': { title: 'Vehicles', category: 'logistics', build: vehicleRows },
  'logistics.shipping.shipments': {
    title: 'Shipments',
    category: 'logistics',
    build: shipmentRows,
  },
  'accounts.reconciliation': {
    title: 'Bank Reconciliation',
    category: 'accounts',
    build: bankReconciliation,
  },
  'accounts.reconciliation.status': {
    title: 'Reconciliation Items',
    category: 'accounts',
    build: reconciliationRows,
  },
};
