/**
 * What the project owes its suppliers: one row per committed purchase order,
 * with the supplier invoices booked against it (procurement purchase invoices,
 * settled by finance payments).
 */
export interface PayablePo {
  id: string;
  poNumber: string;
  vendorId: string | null;
  vendorName: string | null;
  totalAmount: number | string | null;
  poDate?: Date | string | null;
}

export interface PayableInvoice {
  id: string;
  purchaseOrderId: string | null;
  internalInvoiceNumber: string | null;
  vendorInvoiceNumber: string | null;
  invoiceDate?: Date | string | null;
  dueDate?: Date | string | null;
  status: string;
  totalAmount: number | string | null;
  tdsAmount?: number | string | null;
  paidAmount: number | string | null;
}

export type PayableStatus =
  | 'Not invoiced'
  | 'Awaiting approval'
  | 'Due'
  | 'Overdue'
  | 'Partly paid'
  | 'Paid';

export interface PayableRow {
  poId: string;
  poNumber: string;
  vendorId: string | null;
  vendorName: string;
  poAmount: number;
  invoices: {
    id: string;
    number: string;
    vendorNumber: string;
    dueDate: string | null;
    amount: number;
    paid: number;
    status: string;
  }[];
  invoiced: number;
  paid: number;
  balance: number;
  nextDue: string | null;
  status: PayableStatus;
}

const IGNORED = ['Draft', 'Rejected', 'Cancelled'];
const APPROVED = ['Approved', 'Posted', 'Paid', 'Partially Paid', 'Overdue'];

const money = (v: unknown) => Math.round(Number(v ?? 0) * 100) / 100 || 0;
const day = (v: unknown): string | null => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

export function vendorPayables(
  pos: PayablePo[],
  invoices: PayableInvoice[],
  today = new Date(),
): {
  rows: PayableRow[];
  totals: {
    committed: number;
    invoiced: number;
    paid: number;
    outstanding: number;
    overdue: number;
  };
} {
  const todayKey = today.toISOString().slice(0, 10);
  const byPo = new Map<string, PayableInvoice[]>();
  for (const inv of invoices) {
    if (!inv.purchaseOrderId || IGNORED.includes(inv.status)) continue;
    byPo.set(inv.purchaseOrderId, [...(byPo.get(inv.purchaseOrderId) ?? []), inv]);
  }
  let overdue = 0;
  const rows = pos.map((po): PayableRow => {
    const list = byPo.get(po.id) ?? [];
    // Owed to the supplier = invoice total less TDS withheld.
    const lines = list.map((inv) => {
      const amount = money(money(inv.totalAmount) - money(inv.tdsAmount));
      return {
        id: inv.id,
        number: inv.internalInvoiceNumber ?? '',
        vendorNumber: inv.vendorInvoiceNumber ?? '',
        dueDate: day(inv.dueDate),
        amount,
        paid: money(inv.paidAmount),
        status: inv.status,
      };
    });
    const invoiced = money(lines.reduce((s, l) => s + l.amount, 0));
    const paid = money(lines.reduce((s, l) => s + l.paid, 0));
    const balance = money(invoiced - paid);
    const open = lines.filter((l) => l.amount - l.paid > 0.005);
    const approvedOpen = open.filter((l) => APPROVED.includes(l.status));
    const nextDue =
      approvedOpen
        .map((l) => l.dueDate)
        .filter((d): d is string => !!d)
        .sort()[0] ?? null;
    const late = approvedOpen.filter((l) => l.dueDate && l.dueDate < todayKey);
    overdue += late.reduce((s, l) => s + (l.amount - l.paid), 0);

    let status: PayableStatus;
    if (!lines.length) status = 'Not invoiced';
    else if (!open.length) status = 'Paid';
    else if (!approvedOpen.length) status = 'Awaiting approval';
    else if (late.length) status = 'Overdue';
    else if (paid > 0) status = 'Partly paid';
    else status = 'Due';

    return {
      poId: po.id,
      poNumber: po.poNumber,
      vendorId: po.vendorId,
      vendorName: po.vendorName ?? '',
      poAmount: money(po.totalAmount),
      invoices: lines,
      invoiced,
      paid,
      balance,
      nextDue,
      status,
    };
  });
  const sum = (f: (r: PayableRow) => number) => money(rows.reduce((s, r) => s + f(r), 0));
  return {
    rows,
    totals: {
      committed: sum((r) => r.poAmount),
      invoiced: sum((r) => r.invoiced),
      paid: sum((r) => r.paid),
      outstanding: sum((r) => r.balance),
      overdue: money(overdue),
    },
  };
}
