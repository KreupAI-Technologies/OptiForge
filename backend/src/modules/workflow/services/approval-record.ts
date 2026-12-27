import { DataSource, EntityTarget, FindOptionsWhere, ObjectLiteral } from 'typeorm';
import { ExpenseClaim as AccountsExpenseClaim } from '../../accounts/entities/expense-claim.entity';
import { BOQ } from '../../estimation/entities/boq.entity';
import { Invoice } from '../../finance/entities/invoice.entity';
import { ExpenseClaim } from '../../hr/entities/expense-claim.entity';
import { LeaveApplication } from '../../hr/entities/leave-application.entity';
import { StockAdjustment } from '../../inventory/entities/stock-adjustment.entity';
import { PrismaService } from '../../prisma/prisma.service';
import { PurchaseInvoice } from '../../procurement/entities/purchase-invoice.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { PurchaseRequisition } from '../../procurement/entities/purchase-requisition.entity';
import { WorkOrder } from '../../production/entities/work-order.entity';
import { Project } from '../../project/entities/project.entity';
import { Inspection } from '../../quality/entities/inspection.entity';
import { NCR } from '../../quality/entities/ncr.entity';
import { Quotation } from '../../sales/entities/quotation.entity';
import { hasPermission, PermissionModule } from '../../../common/access';
import { ApprovalCaller, USER_ID } from './approval-access';

export interface RecordFact {
  label: string;
  value: string | number;
  /** How the screen writes the value; plain text when absent. */
  kind?: 'money' | 'date';
}

export interface RecordLine {
  item: string;
  quantity: number | null;
  unit: string | null;
  price: number | null;
  total: number | null;
}

/** The business record an approval is about, as far as an approver needs it. */
export interface ApprovalRecord {
  kind: string;
  number: string;
  status: string | null;
  url: string;
  amount: number | null;
  currency: string | null;
  facts: RecordFact[];
  lines: RecordLine[];
}

type Row = Record<string, any>;

interface RecordSource {
  kind: string;
  /** Whose _VIEW permission the record's own screen and API ask for. */
  module: PermissionModule;
  /** Column people know the record by. */
  number: string;
  url: (id: string, r: Row) => string;
  find: (
    from: RecordSources,
    where: Array<Record<string, string>>,
    relations?: string[],
  ) => Promise<Row | null>;
  relations?: string[];
  amount?: string;
  facts: Array<[label: string, value: string | ((r: Row) => unknown), kind?: RecordFact['kind']]>;
  lines?: (r: Row) => Row[] | null | undefined;
}

export interface RecordSources {
  dataSource: DataSource;
  prisma?: PrismaService;
}

const table =
  (entity: EntityTarget<ObjectLiteral>): RecordSource['find'] =>
  ({ dataSource }, where, relations) =>
    dataSource
      .getRepository(entity)
      .findOne({ where: where as FindOptionsWhere<ObjectLiteral>[], relations });

const fullName = (p?: Row | null) => [p?.firstName, p?.lastName].filter(Boolean).join(' ');

const PURCHASE_REQUISITION: RecordSource = {
  kind: 'Purchase requisition',
  module: 'PROCUREMENT',
  number: 'prNumber',
  url: (id) => `/procurement/requisitions/view/${id}`,
  find: table(PurchaseRequisition),
  amount: 'totalAmount',
  facts: [
    ['Requested by', 'requesterName'],
    ['Department', 'department'],
    ['Needed by', 'requiredByDate', 'date'],
    ['Purpose', 'purpose'],
    ['Justification', 'justification'],
  ],
  lines: (r) => r.items,
};
const PURCHASE_ORDER: RecordSource = {
  kind: 'Purchase order',
  module: 'PROCUREMENT',
  number: 'poNumber',
  url: (id) => `/procurement/purchase-orders/view/${id}`,
  find: table(PurchaseOrder),
  relations: ['items'],
  amount: 'totalAmount',
  facts: [
    ['Vendor', 'vendorName'],
    ['Order date', 'poDate', 'date'],
    ['Delivery', 'deliveryDate', 'date'],
    ['Department', 'department'],
    ['Payment terms', 'paymentTerms'],
  ],
  lines: (r) => r.items,
};
const VENDOR_BILL: RecordSource = {
  kind: 'Vendor bill',
  module: 'PROCUREMENT',
  number: 'internalInvoiceNumber',
  url: (id) => `/procurement/bills/${id}`,
  find: table(PurchaseInvoice),
  amount: 'totalAmount',
  facts: [
    ['Vendor', 'vendorName'],
    ['Vendor invoice', 'vendorInvoiceNumber'],
    ['Purchase order', 'purchaseOrderNumber'],
    ['Due', 'dueDate', 'date'],
    ['Still to pay', 'balanceAmount', 'money'],
  ],
  lines: (r) => r.items,
};
const INVOICE: RecordSource = {
  kind: 'Invoice',
  module: 'FINANCE',
  number: 'invoiceNumber',
  url: (id) => `/finance/invoices/view/${id}`,
  find: table(Invoice),
  relations: ['lines'],
  amount: 'totalAmount',
  facts: [
    ['Party', 'partyName'],
    ['Invoice date', 'invoiceDate', 'date'],
    ['Due', 'dueDate', 'date'],
    ['Still to pay', 'balanceAmount', 'money'],
  ],
  lines: (r) => r.lines,
};
const QUOTATION: RecordSource = {
  kind: 'Quotation',
  module: 'SALES',
  number: 'quotationNumber',
  url: (id) => `/sales/quotations/${id}`,
  find: table(Quotation),
  relations: ['items'],
  amount: 'totalAmount',
  facts: [
    ['Customer', 'customerName'],
    ['Valid until', 'validUntil', 'date'],
    ['Discount', 'discountAmount', 'money'],
    ['Payment terms', 'paymentTerms'],
  ],
  lines: (r) => r.items,
};
const SALES_ORDER: RecordSource = {
  kind: 'Sales order',
  module: 'SALES',
  number: 'orderNumber',
  url: (id) => `/sales/orders/${id}`,
  find: async ({ prisma }, where) =>
    prisma ? prisma.salesOrder.findFirst({ where: { OR: where }, include: { items: true } }) : null,
  amount: 'totalAmount',
  facts: [
    ['Customer', 'customerName'],
    ['Order date', 'orderDate', 'date'],
    ['Wanted by', 'requestedDeliveryDate', 'date'],
    ['Payment terms', 'paymentTerms'],
  ],
  lines: (r) => r.items,
};
const LEAVE: RecordSource = {
  kind: 'Leave application',
  module: 'HR',
  number: 'applicationNumber',
  url: (id) => `/hr/leave/view/${id}`,
  find: table(LeaveApplication),
  relations: ['employee', 'leaveType'],
  facts: [
    ['Employee', (r) => fullName(r.employee)],
    ['Leave type', (r) => r.leaveType?.name],
    ['From', 'fromDate', 'date'],
    ['To', 'toDate', 'date'],
    ['Days', (r) => Number(r.totalDays) || null],
    ['Reason', 'reason'],
  ],
};
/** HR claims have no page of their own; the list of their kind shows them. */
const EXPENSE_LISTS: Record<string, string> = {
  travel: '/hr/expenses/travel/travel-expenses/my-expenses',
  advance: '/hr/expenses/travel/travel-advances',
};
const EXPENSE: RecordSource = {
  kind: 'Expense claim',
  module: 'HR',
  number: 'claimNumber',
  url: (_id, r) => EXPENSE_LISTS[r.kind] ?? '/hr/expenses/expense-management/my-expenses',
  find: table(ExpenseClaim),
  amount: 'amount',
  facts: [
    ['Employee', 'employeeName'],
    ['Department', 'department'],
    ['Category', 'category'],
    ['Description', 'description'],
  ],
};
const ACCOUNTS_EXPENSE: RecordSource = {
  kind: 'Expense claim',
  module: 'FINANCE',
  number: 'claimNumber',
  url: (id) => `/finance/expense-claims/${id}`,
  find: table(AccountsExpenseClaim),
  amount: 'totalAmount',
  facts: [
    ['Employee', 'employeeName'],
    ['Claim date', 'claimDate', 'date'],
    ['Category', 'category'],
    ['Description', 'description'],
  ],
};
const PROJECT: RecordSource = {
  kind: 'Project',
  module: 'PROJECT',
  number: 'projectCode',
  url: (id) => `/project-management/view/${id}`,
  find: table(Project),
  amount: 'budgetAllocated',
  facts: [
    ['Name', 'name'],
    ['Client', 'clientName'],
    ['Location', 'location'],
    ['Planned start', 'plannedStart', 'date'],
    ['Planned end', 'plannedEnd', 'date'],
  ],
};
const ESTIMATE_BOQ: RecordSource = {
  kind: 'Bill of quantities',
  module: 'SALES',
  number: 'boqNumber',
  url: (id) => `/estimation/boq/view/${id}`,
  find: table(BOQ),
  amount: 'estimatedValue',
  facts: [
    ['Project', 'projectName'],
    ['Client', 'clientName'],
    ['Location', 'projectLocation'],
    ['Notes', 'notes'],
  ],
};
const INSPECTION: RecordSource = {
  kind: 'Quality inspection',
  module: 'QUALITY',
  number: 'inspectionNumber',
  url: (id) => `/quality/inspections/${id}`,
  find: table(Inspection),
  facts: [
    ['Inspection', 'inspectionName'],
    ['Item', 'itemName'],
    ['Result', 'result'],
    ['Work order', 'workOrderNumber'],
    ['Accepted', (r) => (r.acceptedQuantity == null ? null : Number(r.acceptedQuantity))],
    ['Rejected', (r) => (r.rejectedQuantity == null ? null : Number(r.rejectedQuantity))],
  ],
};
const NON_CONFORMANCE: RecordSource = {
  kind: 'Non-conformance',
  module: 'QUALITY',
  number: 'ncrNumber',
  url: (id) => `/quality/ncr/${id}`,
  find: table(NCR),
  facts: [
    ['Title', 'title'],
    ['Severity', 'severity'],
    ['Reported by', 'reportedBy'],
    ['Reported', 'reportedDate', 'date'],
    ['Description', 'description'],
  ],
};
const WORK_ORDER: RecordSource = {
  kind: 'Work order',
  module: 'PRODUCTION',
  number: 'workOrderNumber',
  url: (id) => `/production/work-orders/view/${id}`,
  find: table(WorkOrder),
  facts: [
    ['Item', 'itemName'],
    ['Quantity', (r) => Number(r.plannedQuantity) || null],
    ['Planned start', 'plannedStartDate', 'date'],
    ['Planned end', 'plannedEndDate', 'date'],
    ['Sales order', 'salesOrderNumber'],
  ],
};
const STOCK_ADJUSTMENT: RecordSource = {
  kind: 'Stock adjustment',
  module: 'INVENTORY',
  number: 'adjustmentNumber',
  url: (id) => `/inventory/adjustments/view/${id}`,
  find: table(StockAdjustment),
  relations: ['lines'],
  amount: 'totalAdjustmentValue',
  facts: [
    ['Warehouse', 'warehouseName'],
    ['Date', 'adjustmentDate', 'date'],
    ['Reason', 'reason'],
  ],
};

/** Where to look for the record of each approval type, in this order. */
const SOURCES: Record<string, RecordSource[]> = {
  'purchase-requisition': [PURCHASE_REQUISITION],
  requisition: [PURCHASE_REQUISITION],
  'purchase-order': [PURCHASE_ORDER],
  payment: [VENDOR_BILL, INVOICE],
  invoice: [INVOICE, VENDOR_BILL],
  quotation: [QUOTATION],
  'sales-order': [SALES_ORDER],
  'leave-request': [LEAVE],
  leave: [LEAVE],
  'expense-claim': [EXPENSE, ACCOUNTS_EXPENSE],
  expense: [EXPENSE, ACCOUNTS_EXPENSE],
  project: [PROJECT],
  'project-approval': [PROJECT],
  boq: [ESTIMATE_BOQ],
  qc: [INSPECTION, NON_CONFORMANCE],
  'work-order': [WORK_ORDER],
  'stock-adjustment': [STOCK_ADJUSTMENT],
};

/** `Purchase_Order` and `purchase-order` are the same type. */
export const approvalTypeKey = (type?: string | null) =>
  String(type ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-');

const TYPE_LABELS: Record<string, string> = {
  boq: 'Bill of quantities',
  qc: 'Quality check',
  'client-drawing': 'Client drawing',
  'accounts-expense-claim': 'Expense claim (accounts)',
  bom: 'Bill of materials',
  capa: 'Corrective and preventive action',
  'cpq-quote': 'Configured quote',
  'it-change': 'IT change',
  'project-boq': 'Project bill of quantities',
  rfp: 'RFP response',
};

export function approvalTypeLabel(type?: string | null): string {
  const key = approvalTypeKey(type);
  const words = (key || 'request').replace(/-/g, ' ');
  return TYPE_LABELS[key] ?? words[0].toUpperCase() + words.slice(1);
}

const number = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function toLine(l: Row): RecordLine {
  const quantity = number(l.quantity ?? l.invoicedQuantity ?? l.orderedQuantity);
  const price = number(l.unitPrice ?? l.estimatedUnitPrice ?? l.unitRate);
  return {
    item: String(l.itemName ?? l.productName ?? l.description ?? l.itemCode ?? ''),
    quantity,
    unit: l.uom ?? l.unit ?? null,
    price,
    total:
      number(l.totalAmount ?? l.lineTotal ?? l.estimatedTotal ?? l.amount) ??
      (quantity !== null && price !== null ? quantity * price : null),
  };
}

function toRecord(source: RecordSource, row: Row): ApprovalRecord {
  const facts = source.facts.flatMap(([label, from, kind]): RecordFact[] => {
    const value = typeof from === 'string' ? row[from] : from(row);
    if (value === null || value === undefined || value === '') {
      return [];
    }
    if (kind === 'money') {
      return Number(value) ? [{ label, value: Number(value), kind }] : [];
    }
    return [{ label, value: value instanceof Date ? value.toISOString() : value, kind }];
  });
  const lines = source.lines?.(row);
  return {
    kind: source.kind,
    number: String(row[source.number] ?? ''),
    status: row.status ?? null,
    url: source.url(row.id, row),
    amount: source.amount ? number(row[source.amount]) : null,
    currency: row.currency ?? null,
    facts,
    lines: Array.isArray(lines) ? lines.map(toLine) : [],
  };
}

/**
 * The record an approval refers to (by id or by number), or null when there is none.
 * Anyone may raise an approval about any number, so being part of one does not
 * open the record: the reader needs the permission its own screen asks for.
 * `hidden` says that the reader may not see this kind of record, whether or not it exists.
 */
export async function approvalRecord(
  from: RecordSources,
  caller: ApprovalCaller,
  approvalType: string,
  reference?: string | null,
): Promise<{ record: ApprovalRecord | null; hidden: boolean }> {
  const ref = String(reference ?? '').trim();
  const sources = ref ? (SOURCES[approvalTypeKey(approvalType)] ?? []) : [];
  const allowed = sources.filter((s) => canView(caller, s.module));
  for (const source of allowed) {
    const where = [{ [source.number]: ref }, ...(USER_ID.test(ref) ? [{ id: ref }] : [])];
    const row = await source.find(from, where, source.relations);
    if (row) {
      return { record: toRecord(source, row), hidden: false };
    }
  }
  return { record: null, hidden: allowed.length < sources.length };
}

export const canView = (caller: ApprovalCaller, module: PermissionModule): boolean =>
  !!caller.isSystemAdmin || hasPermission(caller.permissions, `${module}_VIEW`);
