import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { nextDocumentNumberPrisma } from '../../../common/numbering/document-sequence';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { StockEntryType } from '../../inventory/entities/stock-entry.entity';
import { StockEntryService } from '../../inventory/services/stock-entry.service';
import { PrismaService } from '../../prisma/prisma.service';
import { OrderStatus } from '../entities/order.entity';
import { OrderService } from './order.service';

/**
 * Delivery notes (goods issue) for sales orders.
 *
 *   draft -> issued: the goods leave the warehouse (a posted Sales Issue stock
 *     entry at the current valuation rate, which posts cost of goods sold), the
 *     order lines' delivered quantities go up, and a fully issued order that
 *     was ready for dispatch is marked shipped
 *   issued -> acknowledged (customer signed for it; when every line of the
 *     order is delivered and acknowledged, the order is marked delivered)
 *   issued -> disputed (the customer reports a problem; resolve it with a return)
 *   draft -> cancelled
 *
 * Steps update only from the expected status, so two people can't both issue.
 */
export const DN_STATUSES = ['draft', 'issued', 'acknowledged', 'disputed', 'cancelled'] as const;
export type DeliveryNoteStatus = (typeof DN_STATUSES)[number];

const DELIVERABLE: string[] = [
  OrderStatus.APPROVED,
  OrderStatus.HANDOVER_PENDING,
  OrderStatus.HANDOVER_ACCEPTED,
  OrderStatus.IN_PRODUCTION,
  OrderStatus.READY_FOR_DISPATCH,
  OrderStatus.SHIPPED,
];
const EPS = 1e-9;
const actor = () => TenantContext.current()?.username ?? 'system';

export interface CreateDeliveryNoteInput {
  orderId: string;
  warehouseId: string;
  lines: Array<{
    orderItemId: string;
    quantity: number;
    batchNumber?: string;
    serialNumbers?: string[];
    remarks?: string;
  }>;
  deliveryDate?: string;
  carrier?: string;
  trackingNumber?: string;
  vehicleNumber?: string;
  driverName?: string;
  contactPerson?: string;
  contactPhone?: string;
  notes?: string;
}

function addressOf(a: unknown) {
  const o = (a && typeof a === 'object' ? a : {}) as Record<string, unknown>;
  const s = (k: string) => (typeof o[k] === 'string' ? (o[k] as string).trim() : '');
  return {
    deliveryAddress:
      (typeof a === 'string'
        ? a
        : [s('addressLine1'), s('addressLine2')].filter(Boolean).join(', ')) || '—',
    city: s('city') || null,
    state: s('state') || null,
    postalCode: s('postalCode') || null,
    country: s('country') || null,
  };
}

@Injectable()
export class DeliveryNoteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrderService,
    @Optional()
    @Inject(forwardRef(() => StockEntryService))
    private readonly stock?: StockEntryService,
  ) {}

  async findAll(filters: { status?: string; orderId?: string; search?: string } = {}) {
    const where: any = {};
    if (filters.status) where.status = { in: filters.status.split(',').map((s) => s.trim()) };
    if (filters.orderId) where.orderId = filters.orderId;
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { deliveryNoteNumber: { contains: q, mode: 'insensitive' } },
        { customerName: { contains: q, mode: 'insensitive' } },
        { orderNumber: { contains: q, mode: 'insensitive' } },
      ];
    }
    return this.prisma.deliveryNote.findMany({
      where,
      include: { items: { orderBy: { lineNumber: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const note = await this.prisma.deliveryNote.findFirst({
      where: { id },
      include: { items: { orderBy: { lineNumber: 'asc' } } },
    });
    if (!note) throw new NotFoundException('Delivery note not found');
    return note;
  }

  /** Orders that still have goods to deliver. */
  async deliverableOrders() {
    const orders = await this.prisma.salesOrder.findMany({
      where: { status: { in: DELIVERABLE as any } },
      include: { items: true },
      orderBy: { orderDate: 'desc' },
    });
    const pending = await this.draftQuantities(orders.map((o) => o.id));
    return orders
      .filter((o) =>
        o.items.some(
          (i) => Number(i.quantity) - Number(i.deliveredQuantity) - (pending.get(i.id) ?? 0) > EPS,
        ),
      )
      .map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        customerName: o.customerName,
        status: o.status,
        requestedDeliveryDate: (o as any).requestedDeliveryDate ?? null,
      }));
  }

  /** The order's lines with what is left to deliver (less drafts already raised). */
  async deliverable(orderId: string) {
    const order = await this.prisma.salesOrder.findFirst({
      where: { id: orderId },
      include: { items: { orderBy: { lineNumber: 'asc' } } },
    });
    if (!order) throw new NotFoundException('Order not found');
    const drafts = await this.draftQuantities([order.id]);
    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      status: order.status,
      deliverable: DELIVERABLE.includes(order.status as string),
      lines: order.items.map((i) => ({
        orderItemId: i.id,
        lineNumber: i.lineNumber,
        itemId: i.itemId,
        itemCode: i.itemCode,
        itemName: i.itemName,
        uom: i.uom,
        stocked: !!i.itemId,
        orderedQuantity: Number(i.quantity),
        deliveredQuantity: Number(i.deliveredQuantity),
        inDraftNotes: drafts.get(i.id) ?? 0,
        remainingQuantity: Math.max(
          0,
          Number(i.quantity) - Number(i.deliveredQuantity) - (drafts.get(i.id) ?? 0),
        ),
      })),
    };
  }

  async create(input: CreateDeliveryNoteInput) {
    if (!input?.orderId) throw new BadRequestException('Choose the order to deliver');
    if (!input.warehouseId?.trim())
      throw new BadRequestException('Choose the warehouse the goods leave from');
    const info = await this.deliverable(input.orderId);
    if (!info.deliverable) {
      throw new BadRequestException(
        `Order ${info.orderNumber} is ${info.status}; it cannot be delivered`,
      );
    }
    const byId = new Map(info.lines.map((l) => [l.orderItemId, l]));
    const lines = (input.lines ?? []).filter((l) => Number(l.quantity) > 0);
    if (!lines.length)
      throw new BadRequestException('Enter a quantity to deliver on at least one line');
    for (const l of lines) {
      const line = byId.get(l.orderItemId);
      if (!line) throw new BadRequestException('A line does not belong to this order');
      if (Number(l.quantity) - line.remainingQuantity > EPS) {
        throw new BadRequestException(
          `${line.itemName}: only ${line.remainingQuantity} ${line.uom ?? ''} is left to deliver`.trim(),
        );
      }
    }
    const order = await this.prisma.salesOrder.findFirst({ where: { id: input.orderId } });
    const companyId = TenantContext.companyId() ?? (order as any)?.companyId;
    const deliveryNoteNumber = await nextDocumentNumberPrisma(
      this.prisma,
      'DeliveryNote',
      'deliveryNoteNumber',
      {
        companyId: companyId ?? undefined,
        format: (n) => `DN-${new Date().getFullYear()}-${String(n).padStart(5, '0')}`,
      },
    );
    const items = lines.map((l, n) => {
      const line = byId.get(l.orderItemId)!;
      return {
        lineNumber: n + 1,
        orderItemId: line.orderItemId,
        productId: line.itemId ?? null,
        productCode: line.itemCode ?? null,
        productName: line.itemName,
        orderedQuantity: line.orderedQuantity,
        deliveredQuantity: Number(l.quantity),
        uom: line.uom ?? null,
        batchNumber: l.batchNumber?.trim() || null,
        serialNumbers: (l.serialNumbers ?? []).map((s) => s.trim()).filter(Boolean),
        remarks: l.remarks?.trim() || null,
      };
    });
    return this.prisma.deliveryNote.create({
      data: {
        deliveryNoteNumber,
        companyId,
        orderId: order!.id,
        orderNumber: order!.orderNumber,
        customerId: order!.customerId,
        customerName: order!.customerName,
        ...addressOf((order as any).shippingAddress),
        contactPerson: input.contactPerson?.trim() || (order as any).contactPerson || null,
        contactPhone: input.contactPhone?.trim() || (order as any).contactPhone || null,
        deliveryDate: input.deliveryDate ? new Date(input.deliveryDate) : null,
        warehouseId: input.warehouseId.trim(),
        carrier: input.carrier?.trim() || null,
        trackingNumber: input.trackingNumber?.trim() || null,
        vehicleNumber: input.vehicleNumber?.trim() || null,
        driverName: input.driverName?.trim() || null,
        notes: input.notes?.trim() || null,
        status: 'draft',
        totalItems: items.length,
        totalDeliveredQty: items.reduce((s, i) => s + i.deliveredQuantity, 0),
        createdBy: actor(),
        items: { create: items },
      } as any,
      include: { items: { orderBy: { lineNumber: 'asc' } } },
    });
  }

  /**
   * Issues the goods: claims the note, posts the Sales Issue stock entry,
   * raises the order lines' delivered quantities and, once the whole order is
   * issued, marks it shipped. If stock is short the note goes back to draft.
   */
  async issue(id: string) {
    const note = await this.findOne(id);
    if (note.status !== 'draft') {
      throw new BadRequestException(
        `Only a draft delivery note can be issued (this one is ${note.status})`,
      );
    }
    const info = note.orderId ? await this.deliverable(note.orderId) : null;
    if (info && !info.deliverable) {
      throw new BadRequestException(
        `Order ${info.orderNumber} is ${info.status}; it cannot be delivered`,
      );
    }
    if (info) {
      // Other drafts count against what is left; this one must still fit.
      const left = new Map(
        info.lines.map((l) => [l.orderItemId, l.orderedQuantity - l.deliveredQuantity]),
      );
      for (const i of note.items) {
        const max = left.get(i.orderItemId ?? '') ?? Infinity;
        if (Number(i.deliveredQuantity) - max > EPS) {
          throw new BadRequestException(
            `${i.productName}: only ${Math.max(0, max)} is left to deliver`,
          );
        }
      }
    }
    const claimed = await this.prisma.deliveryNote.updateMany({
      where: { id, status: 'draft' },
      data: { status: 'issued', issuedAt: new Date(), issuedBy: actor() } as any,
    });
    if (!claimed.count)
      throw new ConflictException('Someone else changed this delivery note just now; reload it');

    let stockEntry: { id: string; entryNumber: string } | null = null;
    try {
      const stocked = note.items.filter((i) => i.productId);
      if (stocked.length) {
        if (!this.stock) throw new BadRequestException('Inventory is not available to issue stock');
        const warehouseId = (note as any).warehouseId as string;
        if (!warehouseId)
          throw new BadRequestException('Choose the warehouse the goods leave from');
        const entry = await this.stock.create({
          entryType: StockEntryType.SALES_ISSUE,
          postingDate: new Date().toISOString().slice(0, 10),
          referenceType: 'Delivery Note',
          referenceId: note.id,
          referenceNumber: note.deliveryNoteNumber,
          fromWarehouseId: warehouseId,
          remarks: `Delivery against order ${note.orderNumber ?? ''}`.trim(),
          createdBy: actor(),
          lines: stocked.map((i) => ({
            itemId: i.productId!,
            itemCode: i.productCode || i.productId!,
            itemName: i.productName,
            quantity: Number(i.deliveredQuantity),
            rate: 0,
            uom: i.uom || 'Nos',
            fromLocationId: warehouseId,
          })),
        } as any);
        stockEntry = { id: entry.id, entryNumber: entry.entryNumber };
        await this.stock.submit(entry.id);
        await this.stock.post(entry.id);
      }
    } catch (e) {
      if (stockEntry) {
        // Leave nothing half done: the unposted entry is removed with the claim.
        await this.prisma.stockEntry
          .deleteMany({ where: { id: stockEntry.id, isPosted: false } })
          .catch(() => undefined);
      }
      await this.prisma.deliveryNote.updateMany({
        where: { id, status: 'issued' },
        data: { status: 'draft', issuedAt: null, issuedBy: null } as any,
      });
      throw e;
    }

    for (const i of note.items) {
      if (!i.orderItemId) continue;
      await this.prisma.salesOrderItem.updateMany({
        where: { id: i.orderItemId },
        data: { deliveredQuantity: { increment: Number(i.deliveredQuantity) } },
      });
    }
    await this.prisma.deliveryNote.update({
      where: { id },
      data: {
        stockEntryId: stockEntry?.id ?? null,
        stockEntryNumber: stockEntry?.entryNumber ?? null,
      } as any,
    });
    if (note.orderId) {
      await this.syncPending(note.orderId);
      if (await this.fullyIssued(note.orderId)) {
        await this.orders.syncFromEvent(note.orderId, 'ship');
        await this.prisma.salesOrder.updateMany({
          where: { id: note.orderId, carrier: null },
          data: {
            carrier: (note as any).carrier ?? null,
            trackingNumber: (note as any).trackingNumber ?? null,
          },
        });
      }
    }
    return this.findOne(id);
  }

  /** The customer signed for the goods. */
  async acknowledge(
    id: string,
    input: { receivedBy: string; receivedDate?: string; signatureUrl?: string },
  ) {
    if (!input?.receivedBy?.trim()) throw new BadRequestException('Who received the goods?');
    const r = await this.prisma.deliveryNote.updateMany({
      where: { id, status: { in: ['issued', 'disputed'] } },
      data: {
        status: 'acknowledged',
        receivedBy: input.receivedBy.trim(),
        receivedDate: input.receivedDate ? new Date(input.receivedDate) : new Date(),
        signatureUrl: input.signatureUrl?.trim() || null,
      },
    });
    if (!r.count) {
      const note = await this.findOne(id);
      throw new BadRequestException(
        `Only an issued delivery note can be acknowledged (this one is ${note.status})`,
      );
    }
    const note = await this.findOne(id);
    if (note.orderId && (await this.fullyDelivered(note.orderId))) {
      await this.orders.syncFromEvent(note.orderId, 'deliver');
    }
    return note;
  }

  async dispute(id: string, reason: string) {
    if (!reason?.trim()) throw new BadRequestException('Describe what the customer reported');
    const r = await this.prisma.deliveryNote.updateMany({
      where: { id, status: 'issued' },
      data: { status: 'disputed', disputeReason: reason.trim() } as any,
    });
    if (!r.count) {
      const note = await this.findOne(id);
      throw new BadRequestException(
        `Only an issued delivery note can be disputed (this one is ${note.status})`,
      );
    }
    return this.findOne(id);
  }

  async cancel(id: string) {
    const r = await this.prisma.deliveryNote.updateMany({
      where: { id, status: 'draft' },
      data: { status: 'cancelled' },
    });
    if (!r.count) {
      const note = await this.findOne(id);
      throw new BadRequestException(
        `Only a draft delivery note can be cancelled (this one is ${note.status})`,
      );
    }
    return this.findOne(id);
  }

  // ---------------------------------------------------------------- helpers

  private async draftQuantities(orderIds: string[]): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    if (!orderIds.length) return out;
    const drafts = await this.prisma.deliveryNote.findMany({
      where: { orderId: { in: orderIds }, status: 'draft' },
      include: { items: true },
    });
    for (const d of drafts) {
      for (const i of d.items) {
        if (i.orderItemId)
          out.set(i.orderItemId, (out.get(i.orderItemId) ?? 0) + Number(i.deliveredQuantity));
      }
    }
    return out;
  }

  private async syncPending(orderId: string) {
    const items = await this.prisma.salesOrderItem.findMany({ where: { orderId } });
    for (const i of items) {
      await this.prisma.salesOrderItem.updateMany({
        where: { id: i.id },
        data: { pendingQuantity: Math.max(0, Number(i.quantity) - Number(i.deliveredQuantity)) },
      });
    }
  }

  private async fullyIssued(orderId: string): Promise<boolean> {
    const items = await this.prisma.salesOrderItem.findMany({ where: { orderId } });
    return (
      items.length > 0 &&
      items.every((i) => Number(i.deliveredQuantity) + EPS >= Number(i.quantity))
    );
  }

  private async fullyDelivered(orderId: string): Promise<boolean> {
    if (!(await this.fullyIssued(orderId))) return false;
    const open = await this.prisma.deliveryNote.count({
      where: { orderId, status: { in: ['issued', 'disputed'] } },
    });
    return open === 0;
  }
}
