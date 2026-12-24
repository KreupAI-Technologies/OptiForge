import { PrismaService } from '../../prisma/prisma.service';
import { companyCurrency } from '../../../common/tenancy';

/** Order statuses that count as booked sales: confirmed onward, not cancelled. */
export const BOOKED_STATUSES = [
  'confirmed',
  'approved',
  'handover_pending',
  'handover_accepted',
  'in_production',
  'ready_for_dispatch',
  'shipped',
  'delivered',
  'completed',
];

export interface BookedLine {
  itemCode: string;
  itemName: string;
  quantity: number;
  /** Line value after discount, before tax. */
  net: number;
}

export interface BookedOrder {
  id: string;
  orderNumber: string;
  orderDate: Date;
  status: string;
  customerId: string;
  customerName: string;
  salesPerson: string;
  createdBy: string;
  region: string;
  currency: string;
  /** Order value after discount, before tax: what targets and analytics count. */
  net: number;
  total: number;
  lines: BookedLine[];
}

const n = (v: unknown) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};

function regionOf(...addresses: unknown[]): string {
  for (const a of addresses) {
    if (a && typeof a === 'object') {
      const o = a as Record<string, unknown>;
      const r = [o.region, o.state, o.city].find((v) => typeof v === 'string' && v.trim());
      if (r) return String(r).trim();
    }
  }
  return '';
}

/** Booked sales orders (confirmed onward) dated within [from, to], with their lines. */
export async function bookedOrders(
  prisma: PrismaService,
  from?: Date,
  to?: Date,
): Promise<BookedOrder[]> {
  const orderDate: Record<string, Date> = {};
  if (from) orderDate.gte = from;
  if (to) orderDate.lte = to;
  const rows: any[] = await (prisma.salesOrder as any).findMany({
    where: { status: { in: BOOKED_STATUSES }, ...(from || to ? { orderDate } : {}) },
    include: { items: true },
    orderBy: { orderDate: 'asc' },
  });
  return rows.map((o) => {
    const total = n(o.totalAmount);
    const tax = n(o.taxAmount);
    return {
      id: o.id,
      orderNumber: o.orderNumber,
      orderDate: new Date(o.orderDate),
      status: o.status,
      customerId: o.customerId ?? '',
      customerName: o.customerName ?? '',
      salesPerson: o.salesPersonName ?? '',
      createdBy: o.createdBy ?? '',
      region: regionOf(o.shippingAddress, o.billingAddress),
      currency: o.currency ?? companyCurrency(),
      net: Math.round((total - tax - n(o.shippingAmount)) * 100) / 100,
      total,
      lines: (o.items ?? []).map((it: any) => ({
        itemCode: it.itemCode ?? '',
        itemName: it.itemName ?? '',
        quantity: n(it.quantity),
        net: Math.round((n(it.lineTotal) - n(it.taxAmount)) * 100) / 100,
      })),
    };
  });
}

/** End of the given day (dates in targets and reports are inclusive). */
export function endOfDay(d: Date | string): Date {
  const x = new Date(d);
  x.setUTCHours(23, 59, 59, 999);
  return x;
}
