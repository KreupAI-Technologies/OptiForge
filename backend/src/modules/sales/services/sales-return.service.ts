import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { nextDocumentNumberPrisma } from '../../../common/numbering/document-sequence';
import { Invoice, InvoiceStatus, InvoiceType } from '../../finance/entities/invoice.entity';
import { InvoiceService } from '../../finance/services/invoice.service';
import { StockEntryType } from '../../inventory/entities/stock-entry.entity';
import { StockEntryService } from '../../inventory/services/stock-entry.service';
import { PrismaService } from '../../prisma/prisma.service';
import { OrderStatus } from '../entities/order.entity';
import { OrderService } from './order.service';
import { companyCurrency } from '../../../common/tenancy';

/**
 * Sales returns (RMA): a customer sends goods back against a shipped order.
 *
 *   pending -> approved (RA issued) | rejected
 *   approved -> received (what actually came back, per line)
 *   received -> inspected (pass/fail and disposition: restock, scrap, repair)
 *   inspected -> completed: restocked lines go back into a warehouse
 *     (Sales Return stock entry at the current valuation rate), and the
 *     customer gets a credit note in finance (refund) or a no-charge
 *     replacement order (replacement).
 *
 * Every step checks the status and updates in one statement, so two people
 * acting on the same return can't both succeed.
 */
export const RETURN_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'received',
  'inspected',
  'completed',
] as const;
export type ReturnStatus = (typeof RETURN_STATUSES)[number];
export type ReturnResolution = 'refund' | 'replacement';
export type Disposition = 'restock' | 'scrap' | 'repair';

const RETURNABLE_ORDER: string[] = [
  OrderStatus.SHIPPED,
  OrderStatus.DELIVERED,
  OrderStatus.COMPLETED,
];
const LIVE_RETURN = ['pending', 'approved', 'received', 'inspected', 'completed'];

export interface CreateReturnInput {
  orderId: string;
  resolution?: ReturnResolution;
  reasonCategory?: string;
  returnReason: string;
  description?: string;
  restockingFee?: number;
  shippingRefund?: number;
  lines: Array<{ orderItemId: string; quantity: number; reason?: string }>;
}

export interface ReceiveInput {
  carrier?: string;
  trackingNumber?: string;
  lines: Array<{ id: string; receivedQuantity: number; condition?: string }>;
}

export interface InspectInput {
  notes?: string;
  lines: Array<{
    id: string;
    inspectionResult: 'pass' | 'fail';
    disposition: Disposition;
    notes?: string;
  }>;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const actor = () => TenantContext.current()?.username ?? 'system';
const extras = (r: { attachments?: unknown }): Record<string, any> =>
  r.attachments && typeof r.attachments === 'object' && !Array.isArray(r.attachments)
    ? (r.attachments as Record<string, any>)
    : {};

@Injectable()
export class SalesReturnService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrderService,
    @Optional()
    @Inject(forwardRef(() => InvoiceService))
    private readonly invoices?: InvoiceService,
    @Optional()
    @Inject(forwardRef(() => StockEntryService))
    private readonly stock?: StockEntryService,
    @Optional() private readonly dataSource?: DataSource,
  ) {}

  async findAll(filters: { status?: string; resolution?: string; search?: string } = {}) {
    const where: any = {};
    if (filters.status) where.status = { in: filters.status.split(',') };
    if (filters.resolution === 'replacement') where.returnType = 'replacement';
    if (filters.resolution === 'refund') where.returnType = { not: 'replacement' };
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { returnNumber: { contains: q, mode: 'insensitive' } },
        { customerName: { contains: q, mode: 'insensitive' } },
        { orderNumber: { contains: q, mode: 'insensitive' } },
      ];
    }
    const rows = await this.prisma.salesReturn.findMany({
      where,
      include: { items: { orderBy: { lineNumber: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.view(r));
  }

  async findOne(id: string) {
    return this.view(await this.row(id));
  }

  /** The order's lines with what can still be returned (shipped less live returns). */
  async returnable(orderId: string) {
    const order = await this.prisma.salesOrder.findFirst({
      where: { id: orderId },
      include: { items: { orderBy: { lineNumber: 'asc' } } },
    });
    if (!order) throw new NotFoundException('Sales order not found');
    const claimed = await this.claimed(orderId);
    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      customerId: order.customerId,
      customerName: order.customerName,
      canReturn: RETURNABLE_ORDER.includes(order.status),
      lines: order.items.map((i) => {
        const shipped = Number(i.quantity) || 0;
        const already = claimed.get(this.lineKey(i.itemId, i.itemCode, i.itemName)) ?? 0;
        return {
          orderItemId: i.id,
          itemId: i.itemId,
          itemCode: i.itemCode,
          itemName: i.itemName,
          uom: i.uom,
          unitPrice: this.netPrice(i),
          orderedQuantity: shipped,
          returnedQuantity: already,
          returnableQuantity: Math.max(0, shipped - already),
        };
      }),
    };
  }

  async create(input: CreateReturnInput) {
    if (!input.returnReason?.trim())
      throw new BadRequestException('Give the reason for the return');
    const lines = (input.lines ?? []).filter((l) => Number(l.quantity) > 0);
    if (!lines.length)
      throw new BadRequestException('Choose at least one line and quantity to return');
    const info = await this.returnable(input.orderId);
    if (!info.canReturn) {
      throw new BadRequestException(
        `Order ${info.orderNumber} is ${info.status.replace(/_/g, ' ')}; only shipped or delivered orders can be returned`,
      );
    }
    const byId = new Map(info.lines.map((l) => [l.orderItemId, l]));
    const items = lines.map((l, i) => {
      const src = byId.get(l.orderItemId);
      if (!src) throw new BadRequestException('A return line is not on this order');
      const qty = Number(l.quantity);
      if (qty > src.returnableQuantity + 1e-9) {
        throw new BadRequestException(
          `${src.itemName}: only ${src.returnableQuantity} can still be returned (${src.returnedQuantity} already on other returns)`,
        );
      }
      return {
        lineNumber: i + 1,
        productId: src.itemId || null,
        productCode: src.itemCode || null,
        productName: src.itemName,
        orderedQuantity: src.orderedQuantity,
        returnQuantity: qty,
        uom: src.uom,
        unitPrice: src.unitPrice,
        lineTotal: round2(qty * src.unitPrice),
        refundAmount: round2(qty * src.unitPrice),
        returnReason: l.reason?.trim() || null,
        serialNumbers: [],
      };
    });
    const companyId = TenantContext.companyId();
    const invoice = await this.liveSalesInvoice(input.orderId);
    const subtotal = round2(items.reduce((s, i) => s + i.lineTotal, 0));
    const restockingFee = round2(Number(input.restockingFee) || 0);
    const shippingRefund = round2(Number(input.shippingRefund) || 0);
    if (restockingFee < 0 || shippingRefund < 0)
      throw new BadRequestException('Fees cannot be negative');
    const returnNumber = await nextDocumentNumberPrisma(
      this.prisma,
      'SalesReturn',
      'returnNumber',
      {
        companyId: companyId ?? undefined,
        format: (n) => `RET-${new Date().getFullYear()}-${String(n).padStart(5, '0')}`,
      },
    );
    const order = await this.prisma.salesOrder.findFirst({ where: { id: input.orderId } });
    const created = await this.prisma.salesReturn.create({
      data: {
        returnNumber,
        returnType: input.resolution === 'replacement' ? 'replacement' : 'refund',
        orderId: input.orderId,
        orderNumber: info.orderNumber,
        invoiceId: invoice?.id ?? null,
        invoiceNumber: invoice?.invoiceNumber ?? null,
        customerId: info.customerId,
        customerName: info.customerName,
        customerEmail: order?.customerEmail ?? null,
        customerPhone: order?.customerPhone ?? null,
        returnReason: input.returnReason.trim(),
        reasonCategory: input.reasonCategory?.trim() || null,
        description: input.description?.trim() || null,
        currency: order?.currency ?? companyCurrency(),
        subtotal,
        restockingFee,
        shippingRefund,
        totalRefundAmount: round2(Math.max(0, subtotal - restockingFee + shippingRefund)),
        status: 'pending',
        companyId,
        createdBy: actor(),
        items: { create: items },
      } as any,
      include: { items: true },
    });
    return this.view(created);
  }

  async approve(id: string) {
    const r = await this.row(id);
    const raNumber = r.raNumber
      ? r.raNumber
      : await nextDocumentNumberPrisma(this.prisma, 'SalesReturn', 'raNumber', {
          companyId: TenantContext.companyId() ?? undefined,
          format: (n) => `RA-${new Date().getFullYear()}-${String(n).padStart(5, '0')}`,
        });
    return this.step(id, ['pending'], 'approve', {
      status: 'approved',
      approvedAt: new Date(),
      approvedBy: actor(),
      raNumber,
      raExpiryDate: new Date(Date.now() + 30 * 86_400_000),
    });
  }

  async reject(id: string, reason: string) {
    if (!reason?.trim()) throw new BadRequestException('Give the reason for rejecting the return');
    return this.step(id, ['pending', 'approved'], 'reject', {
      status: 'rejected',
      rejectedAt: new Date(),
      rejectionReason: reason.trim(),
    });
  }

  async receive(id: string, input: ReceiveInput) {
    const r = await this.row(id);
    if (r.status !== 'approved') throw this.wrongStatus(r, 'receive');
    const got = new Map((input.lines ?? []).map((l) => [l.id, l]));
    let any = false;
    for (const item of r.items) {
      const qty = Number(got.get(item.id)?.receivedQuantity ?? 0);
      if (qty < 0 || qty > Number(item.returnQuantity) + 1e-9) {
        throw new BadRequestException(
          `${item.productName}: received quantity must be 0 to ${item.returnQuantity}`,
        );
      }
      if (qty > 0) any = true;
    }
    if (!any)
      throw new BadRequestException('Nothing was received; enter the quantities that came back');
    return this.prisma.$transaction(async (tx) => {
      const moved = await tx.salesReturn.updateMany({
        where: { id, status: 'approved' },
        data: {
          status: 'received',
          receivedAt: new Date(),
          receivedBy: actor(),
          returnCarrier: input.carrier?.trim() || r.returnCarrier,
          returnTrackingNumber: input.trackingNumber?.trim() || r.returnTrackingNumber,
        },
      });
      if (moved.count !== 1) throw this.changed(r);
      for (const item of r.items) {
        const l = got.get(item.id);
        const qty = Number(l?.receivedQuantity ?? 0);
        await tx.salesReturnItem.update({
          where: { id: item.id },
          data: {
            receivedQuantity: qty,
            condition: l?.condition?.trim() || null,
            refundAmount: round2(qty * Number(item.unitPrice)),
          },
        });
      }
      await this.retotal(tx, id);
      return this.view(await this.row(id, tx));
    });
  }

  async inspect(id: string, input: InspectInput) {
    const r = await this.row(id);
    if (r.status !== 'received') throw this.wrongStatus(r, 'inspect');
    const by = new Map((input.lines ?? []).map((l) => [l.id, l]));
    for (const item of r.items.filter((i) => Number(i.receivedQuantity) > 0)) {
      const l = by.get(item.id);
      if (
        !l ||
        !['pass', 'fail'].includes(l.inspectionResult) ||
        !['restock', 'scrap', 'repair'].includes(l.disposition)
      ) {
        throw new BadRequestException(
          `${item.productName}: give the inspection result and what to do with it`,
        );
      }
      if (l.disposition === 'restock' && !item.productId) {
        throw new BadRequestException(
          `${item.productName} has no item code in inventory, so it cannot be restocked`,
        );
      }
    }
    return this.prisma.$transaction(async (tx) => {
      const moved = await tx.salesReturn.updateMany({
        where: { id, status: 'received' },
        data: {
          status: 'inspected',
          inspectedAt: new Date(),
          inspectionNotes: input.notes?.trim() || null,
        },
      });
      if (moved.count !== 1) throw this.changed(r);
      for (const item of r.items) {
        const l = by.get(item.id);
        if (!l || Number(item.receivedQuantity) <= 0) continue;
        await tx.salesReturnItem.update({
          where: { id: item.id },
          data: {
            inspectionResult: l.inspectionResult,
            disposition: l.disposition,
            inspectionNotes: l.notes?.trim() || null,
          },
        });
      }
      return this.view(await this.row(id, tx));
    });
  }

  /**
   * Closes the return: restocks, then raises the credit note or the
   * replacement order. The status moves first, so a second click fails
   * before anything is raised twice.
   */
  async complete(id: string, input: { warehouseId?: string } = {}) {
    const r = await this.row(id);
    if (r.status !== 'inspected') throw this.wrongStatus(r, 'complete');
    const received = r.items.filter((i) => Number(i.receivedQuantity) > 0);
    const restock = received.filter((i) => i.disposition === 'restock');
    if (restock.length && !input.warehouseId?.trim()) {
      throw new BadRequestException('Choose the warehouse the restocked goods go back into');
    }
    if (restock.length && !this.stock) throw new BadRequestException('Inventory is not available');
    const replacement = r.returnType === 'replacement';
    if (!replacement && (!this.invoices || !this.dataSource))
      throw new BadRequestException('Invoicing is not available');

    const moved = await this.prisma.salesReturn.updateMany({
      where: { id, status: 'inspected' },
      data: { status: 'completed', completedAt: new Date() },
    });
    if (moved.count !== 1) throw this.changed(r);

    const done: Record<string, unknown> = {};
    try {
      // A restock posted by an earlier attempt that then failed isn't repeated.
      if (restock.length && !extras(r).stockEntryId) {
        const warehouseId = input.warehouseId!.trim();
        const lines = [];
        for (const i of restock) {
          const bal = await this.prisma.stockBalance.findFirst({
            where: { itemId: i.productId!, warehouseId },
            select: { valuationRate: true },
          });
          lines.push({
            itemId: i.productId!,
            itemCode: i.productCode || i.productId!,
            itemName: i.productName,
            quantity: Number(i.receivedQuantity),
            rate: Number(bal?.valuationRate) || 0,
            uom: i.uom || 'Nos',
            toLocationId: warehouseId,
          });
        }
        const entry = await this.stock!.create({
          entryType: StockEntryType.SALES_RETURN,
          postingDate: new Date().toISOString().slice(0, 10),
          referenceType: 'Sales Return',
          referenceId: r.id,
          referenceNumber: r.returnNumber,
          toWarehouseId: warehouseId,
          lines,
        } as any);
        await this.stock!.submit(entry.id);
        await this.stock!.post(entry.id);
        Object.assign(done, {
          stockEntryId: entry.id,
          stockEntryNumber: entry.entryNumber,
          warehouseId,
        });
      }

      if (replacement) {
        const order = await this.orders.create({
          customerId: r.customerId ?? '',
          customerName: r.customerName,
          contactEmail: r.customerEmail ?? '',
          contactPhone: r.customerPhone ?? '',
          status: OrderStatus.APPROVED,
          paymentTerms: 'No charge',
          specialInstructions: `Replacement for return ${r.returnNumber} (order ${r.orderNumber ?? ''})`,
          items: received.map((i, n) => ({
            id: '', // new line: the order assigns its own id
            itemId: i.productId ?? '',
            itemCode: i.productCode ?? '',
            itemName: i.productName,
            quantity: Number(i.receivedQuantity),
            unit: i.uom ?? 'Nos',
            unitPrice: 0,
            discount: 0,
            discountType: 'amount',
            taxRate: 0,
            taxAmount: 0,
            lineTotal: 0,
          })),
          createdBy: actor(),
        } as any);
        await this.prisma.salesReturn.update({
          where: { id },
          data: {
            replacementOrderId: order.id,
            replacementOrderNumber: order.orderNumber,
            refundStatus: 'not_applicable',
          },
        });
      } else {
        const original = r.invoiceId
          ? await this.dataSource!.getRepository(Invoice).findOne({ where: { id: r.invoiceId } })
          : null;
        const orderLines = r.orderId
          ? await this.prisma.salesOrderItem.findMany({ where: { orderId: r.orderId } })
          : [];
        const taxRate = (i: (typeof received)[number]) =>
          Number(
            orderLines.find(
              (o) =>
                this.lineKey(o.itemId, o.itemCode, o.itemName) ===
                this.lineKey(i.productId, i.productCode, i.productName),
            )?.taxRate,
          ) || 0;
        const note: any = await this.invoices!.create({
          invoiceType: InvoiceType.CREDIT_NOTE,
          invoiceDate: new Date().toISOString().slice(0, 10),
          dueDate: new Date().toISOString().slice(0, 10),
          partyId: r.customerId,
          partyName: r.customerName,
          partyType: 'Customer',
          currency: r.currency,
          referenceId: original?.id ?? r.id,
          referenceNumber: original?.invoiceNumber ?? r.returnNumber,
          discountAmount: Number(r.restockingFee) || 0,
          shippingCharges: Number(r.shippingRefund) || 0,
          notes: `Sales return ${r.returnNumber}${r.orderNumber ? ` against order ${r.orderNumber}` : ''}: ${r.returnReason}`,
          lines: received.map((i, n) => {
            const amount = round2(Number(i.receivedQuantity) * Number(i.unitPrice));
            const rate = taxRate(i);
            return {
              lineNumber: n + 1,
              productId: i.productId || undefined,
              productName: i.productName,
              productCode: i.productCode || undefined,
              quantity: Number(i.receivedQuantity),
              unit: i.uom || 'Nos',
              unitPrice: Number(i.unitPrice),
              taxRate: rate,
              taxAmount: round2((amount * rate) / 100),
            };
          }),
          createdBy: actor(),
        } as any);
        await this.prisma.salesReturn.update({
          where: { id },
          data: {
            refundStatus: 'credit_note_raised',
            refundReference: note.invoiceNumber,
            refundMethod: 'credit_note',
          },
        });
        Object.assign(done, { creditNoteId: note.id, creditNoteNumber: note.invoiceNumber });
      }
    } catch (err) {
      // Put the return back so the user can fix the cause and try again; a
      // posted stock entry stays recorded on the return so it isn't repeated.
      await this.prisma.salesReturn.update({
        where: { id },
        data: { status: 'inspected', completedAt: null, attachments: { ...extras(r), ...done } },
      });
      throw err;
    }
    await this.prisma.salesReturn.update({
      where: { id },
      data: { attachments: { ...extras(r), ...done } },
    });
    return this.findOne(id);
  }

  // ---------------------------------------------------------------------------

  private async row(id: string, client: any = this.prisma) {
    const r = await client.salesReturn.findFirst({
      where: { id },
      include: { items: { orderBy: { lineNumber: 'asc' } } },
    });
    if (!r) throw new NotFoundException('Sales return not found');
    return r as Awaited<ReturnType<PrismaService['salesReturn']['findFirst']>> & {
      items: any[];
    } & Record<string, any>;
  }

  private async step(id: string, from: string[], action: string, data: Record<string, unknown>) {
    const r = await this.row(id);
    if (!from.includes(r.status)) throw this.wrongStatus(r, action);
    const moved = await this.prisma.salesReturn.updateMany({
      where: { id, status: { in: from } },
      data: data as any,
    });
    if (moved.count !== 1) throw this.changed(r);
    return this.findOne(id);
  }

  private async retotal(tx: any, id: string) {
    const r = await tx.salesReturn.findFirst({ where: { id }, include: { items: true } });
    const subtotal = round2(r.items.reduce((s: number, i: any) => s + Number(i.refundAmount), 0));
    await tx.salesReturn.update({
      where: { id },
      data: {
        subtotal,
        totalRefundAmount: round2(
          Math.max(0, subtotal - Number(r.restockingFee) + Number(r.shippingRefund)),
        ),
      },
    });
  }

  /** Quantity already on live returns of an order, per order line. */
  private async claimed(orderId: string): Promise<Map<string, number>> {
    const returns = await this.prisma.salesReturn.findMany({
      where: { orderId, status: { in: LIVE_RETURN } },
      include: { items: true },
    });
    const out = new Map<string, number>();
    for (const r of returns) {
      for (const i of r.items) {
        // After receipt, what came back is what counts.
        const qty = ['received', 'inspected', 'completed'].includes(r.status)
          ? Number(i.receivedQuantity)
          : Number(i.returnQuantity);
        const key = this.lineKey(i.productId, i.productCode, i.productName);
        out.set(key, (out.get(key) ?? 0) + qty);
      }
    }
    return out;
  }

  private lineKey(id?: string | null, code?: string | null, name?: string | null) {
    return id || code || name || '';
  }

  /** Unit price after the line discount, so a refund never exceeds what was charged. */
  private netPrice(i: {
    quantity: number;
    unitPrice: number;
    discountPercent: number;
    discountAmount: number;
  }) {
    const qty = Number(i.quantity) || 0;
    const price = Number(i.unitPrice) || 0;
    const pct = Number(i.discountPercent) || 0;
    if (pct > 0) return round2(price * (1 - pct / 100));
    const amt = Number(i.discountAmount) || 0;
    return qty ? round2(price - amt / qty) : price;
  }

  private async liveSalesInvoice(orderId: string): Promise<Invoice | null> {
    if (!this.dataSource) return null;
    const found = await this.dataSource
      .getRepository(Invoice)
      .find({ where: { referenceId: orderId } });
    return (
      found.find(
        (i) =>
          i.invoiceType === InvoiceType.SALES_INVOICE &&
          ![InvoiceStatus.CANCELLED, InvoiceStatus.VOID].includes(i.status),
      ) ?? null
    );
  }

  private wrongStatus(r: { returnNumber: string; status: string }, action: string) {
    return new BadRequestException(
      `Return ${r.returnNumber} is ${r.status}; you cannot ${action} it now`,
    );
  }

  private changed(r: { returnNumber: string }) {
    return new BadRequestException(
      `Return ${r.returnNumber} changed meanwhile; reload and try again`,
    );
  }

  private view(r: any) {
    const x = extras(r);
    return {
      id: r.id,
      returnNumber: r.returnNumber,
      raNumber: r.raNumber ?? null,
      raExpiryDate: r.raExpiryDate ?? null,
      resolution: (r.returnType === 'replacement' ? 'replacement' : 'refund') as ReturnResolution,
      status: r.status as ReturnStatus,
      orderId: r.orderId,
      orderNumber: r.orderNumber,
      invoiceId: r.invoiceId,
      invoiceNumber: r.invoiceNumber,
      customerId: r.customerId,
      customerName: r.customerName,
      customerEmail: r.customerEmail,
      customerPhone: r.customerPhone,
      returnDate: r.returnDate,
      reasonCategory: r.reasonCategory,
      returnReason: r.returnReason,
      description: r.description,
      currency: r.currency,
      subtotal: Number(r.subtotal) || 0,
      restockingFee: Number(r.restockingFee) || 0,
      shippingRefund: Number(r.shippingRefund) || 0,
      totalRefundAmount: Number(r.totalRefundAmount) || 0,
      approvedAt: r.approvedAt,
      approvedBy: r.approvedBy,
      rejectedAt: r.rejectedAt,
      rejectionReason: r.rejectionReason,
      receivedAt: r.receivedAt,
      receivedBy: r.receivedBy,
      returnCarrier: r.returnCarrier,
      returnTrackingNumber: r.returnTrackingNumber,
      inspectedAt: r.inspectedAt,
      inspectionNotes: r.inspectionNotes,
      completedAt: r.completedAt,
      refundStatus: r.refundStatus,
      refundReference: r.refundReference,
      creditNoteId: x.creditNoteId ?? null,
      creditNoteNumber: x.creditNoteNumber ?? r.refundReference ?? null,
      replacementOrderId: r.replacementOrderId,
      replacementOrderNumber: r.replacementOrderNumber,
      stockEntryNumber: x.stockEntryNumber ?? null,
      createdBy: r.createdBy,
      createdAt: r.createdAt,
      items: ((r.items ?? []) as any[]).map((i: any) => ({
        id: i.id,
        lineNumber: i.lineNumber,
        productId: i.productId,
        productCode: i.productCode,
        productName: i.productName,
        uom: i.uom,
        orderedQuantity: Number(i.orderedQuantity) || 0,
        returnQuantity: Number(i.returnQuantity) || 0,
        receivedQuantity: Number(i.receivedQuantity) || 0,
        unitPrice: Number(i.unitPrice) || 0,
        refundAmount: Number(i.refundAmount) || 0,
        condition: i.condition,
        inspectionResult: i.inspectionResult,
        inspectionNotes: i.inspectionNotes,
        disposition: i.disposition,
        returnReason: i.returnReason,
      })),
    };
  }
}
