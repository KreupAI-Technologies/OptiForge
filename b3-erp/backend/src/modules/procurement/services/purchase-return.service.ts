import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { PurchaseReturn, PurchaseReturnStatus, ReturnReason } from '../entities/purchase-return.entity';
import { GoodsReceipt } from '../entities/goods-receipt.entity';
import { GoodsReceiptItem, GRNItemStatus } from '../entities/goods-receipt-item.entity';
import {
  CompletePurchaseReturnDto,
  CreatePurchaseReturnDto,
  DispatchPurchaseReturnDto,
  PurchaseReturnResponseDto,
  ReturnRejectedGoodsDto,
  UpdatePurchaseReturnDto,
} from '../dto';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { PurchaseInvoice, PurchaseInvoiceStatus, InvoiceType } from '../entities/purchase-invoice.entity';
import {
  STOCK_MOVEMENT_OUTBOX_EVENT,
  StockMovementOutboxEntry,
} from '../../inventory/outbox/stock-movement-outbox.entity';
import { StockEntryType } from '../../inventory/entities/stock-entry.entity';

const actor = (): string => TenantContext.current()?.username ?? 'system';
const round2 = (v: number): number => Math.round(v * 100) / 100;
const RETURN_SERIES = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return { format: (next: number) => `PRN-${year}${month}-${String(next).padStart(5, '0')}` };
};

@Injectable()
export class PurchaseReturnService {
  constructor(
    @InjectRepository(PurchaseReturn)
    private readonly returnRepository: Repository<PurchaseReturn>,
    private readonly dataSource: DataSource,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  async create(createDto: CreatePurchaseReturnDto): Promise<PurchaseReturnResponseDto> {
    const returnNumber = await this.generateReturnNumber();

    const subtotal = createDto.items.reduce((sum, item) => sum + item.lineTotal, 0);
    const taxAmount = createDto.items.reduce((sum, item) => sum + item.taxAmount, 0);

    const purchaseReturn = this.returnRepository.create({
      ...createDto,
      returnNumber,
      subtotal,
      taxAmount,
      totalAmount: subtotal + taxAmount,
      status: PurchaseReturnStatus.DRAFT,
    });

    const saved = await this.returnRepository.save(purchaseReturn);
    return this.mapToResponse(saved);
  }

  async findAll(filters?: any): Promise<PurchaseReturnResponseDto[]> {
    const returns = await this.returnRepository.find({
      order: { createdAt: 'DESC' },
    });
    return returns.map(r => this.mapToResponse(r));
  }

  async findOne(id: string): Promise<PurchaseReturnResponseDto> {
    const purchaseReturn = await this.returnRepository.findOne({ where: { id } });
    if (!purchaseReturn) {
      throw new NotFoundException(`Purchase Return with ID ${id} not found`);
    }
    return this.mapToResponse(purchaseReturn);
  }

  async update(id: string, updateDto: UpdatePurchaseReturnDto): Promise<PurchaseReturnResponseDto> {
    const purchaseReturn = await this.load(id);
    if (purchaseReturn.status !== PurchaseReturnStatus.DRAFT) {
      throw new BadRequestException('Only a draft purchase return can be edited');
    }
    Object.assign(purchaseReturn, updateDto);
    const updated = await this.returnRepository.save(purchaseReturn);
    return this.mapToResponse(updated);
  }

  async remove(id: string): Promise<void> {
    const purchaseReturn = await this.load(id);
    if (purchaseReturn.status !== PurchaseReturnStatus.DRAFT) {
      throw new BadRequestException('Only a draft purchase return can be deleted; cancel it instead');
    }
    await this.dataSource.transaction(async (manager) => {
      await this.releaseGoodsReceiptLines(manager, purchaseReturn);
      await manager.delete(PurchaseReturn, { id });
    });
  }

  /**
   * Return what inspection rejected on a goods receipt (GAP-23). One return
   * per receipt line at most: a line already on a return is skipped. The
   * rejected goods never went into stock (only accepted quantities post),
   * so no stock leaves here; the vendor owes a credit note.
   */
  async createFromGoodsReceipt(grnId: string, dto: ReturnRejectedGoodsDto): Promise<PurchaseReturnResponseDto> {
    const saved = await this.dataSource.transaction(async (manager) => {
      const grn = await manager.findOne(GoodsReceipt, { where: { id: grnId }, lock: { mode: 'pessimistic_write' } });
      if (!grn) throw new NotFoundException(`Goods Receipt with ID ${grnId} not found`);
      if (!grn.qualityCheckCompleted) {
        throw new BadRequestException('Inspect the goods receipt before returning rejected goods');
      }
      const lines = (await manager.find(GoodsReceiptItem, { where: { goodsReceiptId: grnId } })).filter(
        (i) => Number(i.rejectedQuantity ?? 0) > 0 && !i.isReturnedToVendor,
      );
      if (!lines.length) throw new BadRequestException('Nothing rejected on this goods receipt is waiting to be returned');

      const items = lines.map((i, index) => {
        const lineTotal = round2(Number(i.rejectedQuantity) * Number(i.unitPrice ?? 0));
        // Tax pro rata to the received line's tax.
        const received = Number(i.receivedQuantity ?? 0);
        const taxAmount = received > 0 ? round2((Number(i.taxAmount ?? 0) * Number(i.rejectedQuantity)) / received) : 0;
        return {
          lineNumber: index + 1,
          grnItemId: i.id,
          poItemId: i.purchaseOrderItemId ?? undefined,
          itemId: i.itemId,
          itemCode: i.itemCode,
          itemName: i.itemName,
          description: i.description ?? '',
          uom: i.uom,
          receivedQuantity: Number(i.receivedQuantity),
          returnQuantity: Number(i.rejectedQuantity),
          unitPrice: Number(i.unitPrice ?? 0),
          lineTotal,
          taxAmount,
          totalAmount: round2(lineTotal + taxAmount),
          batchNumber: i.batchNumber ?? undefined,
          returnReason: i.rejectionReason || dto.reason,
          remarks: i.qualityCheckRemarks ?? '',
        };
      });
      const subtotal = round2(items.reduce((s, i) => s + i.lineTotal, 0));
      const taxAmount = round2(items.reduce((s, i) => s + i.taxAmount, 0));
      const returnNumber = await nextDocumentNumber(manager, PurchaseReturn, 'returnNumber', RETURN_SERIES());
      const row = await manager.save(
        manager.create(PurchaseReturn, {
          returnNumber,
          returnDate: new Date(),
          status: PurchaseReturnStatus.DRAFT,
          goodsReceiptId: grn.id,
          goodsReceiptNumber: grn.grnNumber,
          purchaseOrderId: grn.purchaseOrderId,
          purchaseOrderNumber: grn.purchaseOrderNumber,
          vendorId: grn.vendorId,
          vendorName: grn.vendorName,
          vendorCode: grn.vendorCode,
          returnReason: dto.returnReason ?? ReturnReason.QUALITY_ISSUE,
          returnReasonDescription: dto.reason,
          items,
          currency: grn.currency ?? 'INR',
          subtotal,
          taxAmount,
          totalAmount: round2(subtotal + taxAmount),
          createdBy: actor(),
        } as Partial<PurchaseReturn>),
      );
      for (const line of lines) {
        line.isReturnedToVendor = true;
        line.purchaseReturnId = row.id;
        line.purchaseReturnNumber = row.returnNumber;
        line.status = Number(line.acceptedQuantity ?? 0) > 0 ? line.status : GRNItemStatus.RETURNED;
      }
      await manager.save(lines);
      return row;
    });
    return this.mapToResponse(saved);
  }

  async submit(id: string): Promise<PurchaseReturnResponseDto> {
    const r = await this.load(id);
    this.expect(r, [PurchaseReturnStatus.DRAFT], 'submitted');
    r.status = PurchaseReturnStatus.SUBMITTED;
    return this.mapToResponse(await this.returnRepository.save(r));
  }

  async approve(id: string, notes?: string): Promise<PurchaseReturnResponseDto> {
    const r = await this.load(id);
    this.expect(r, [PurchaseReturnStatus.DRAFT, PurchaseReturnStatus.SUBMITTED], 'approved');
    const by = actor();
    r.status = PurchaseReturnStatus.APPROVED;
    r.isApproved = true;
    r.approvedBy = by;
    r.approverName = by;
    r.approvedAt = new Date();
    r.approvalNotes = notes ?? '';
    return this.mapToResponse(await this.returnRepository.save(r));
  }

  async reject(id: string, reason: string): Promise<PurchaseReturnResponseDto> {
    const r = await this.load(id);
    this.expect(r, [PurchaseReturnStatus.SUBMITTED], 'rejected');
    r.status = PurchaseReturnStatus.REJECTED;
    r.rejectedBy = actor();
    r.rejectedAt = new Date();
    r.rejectionReason = reason;
    await this.dataSource.transaction(async (manager) => {
      await this.releaseGoodsReceiptLines(manager, r);
      await manager.save(r);
    });
    return this.mapToResponse(r);
  }

  /**
   * The goods leave for the supplier (GAP-23). In one transaction with the
   * status change:
   * - the returned stock is queued to leave its warehouse (a Purchase Return
   *   stock entry through stock_movement_outbox, posted right after commit:
   *   Dr Purchase Returns / Cr Inventory at the stock's valuation). Goods
   *   that inspection rejected never went into stock, so they move nothing;
   * - a draft supplier debit note is raised for the return value and tax,
   *   against the supplier invoice that billed the receipt when there is
   *   one. Posted, it is Dr Accounts Payable / Cr Purchase Returns, Cr GST
   *   input, and reduces that invoice's balance.
   * The return is locked and must be Approved, and the outbox row and the
   * debit note are unique per return, so a second dispatch moves nothing.
   */
  async dispatch(id: string, dto: DispatchPurchaseReturnDto): Promise<PurchaseReturnResponseDto> {
    let queued = false;
    const saved = await this.dataSource.transaction(async (manager) => {
      const r = await manager.findOne(PurchaseReturn, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!r) throw new NotFoundException(`Purchase Return with ID ${id} not found`);
      this.expect(r, [PurchaseReturnStatus.APPROVED], 'dispatched');
      const by = actor();
      const dispatchDate = dto.dispatchDate ? new Date(dto.dispatchDate) : new Date();

      const lines = await this.stockLines(manager, r);
      if (lines.length) {
        await manager.save(
          manager.create(StockMovementOutboxEntry, {
            companyId: r.companyId ?? null,
            sourceType: 'Purchase Return',
            sourceId: r.id,
            reference: r.returnNumber,
            document: {
              entryType: StockEntryType.PURCHASE_RETURN,
              postingDate: dispatchDate.toISOString().slice(0, 10),
              referenceType: 'Purchase Return',
              referenceId: r.id,
              referenceNumber: r.returnNumber,
              supplierId: r.vendorId,
              supplierName: r.vendorName,
              remarks: `Return ${r.returnNumber} to ${r.vendorName}`,
              createdBy: by,
              lines,
            },
          }),
        );
        queued = true;
        r.isInventoryAdjusted = true;
        r.inventoryAdjustedAt = new Date();
        r.inventoryAdjustedBy = by;
      }

      const note = await this.raiseDebitNote(manager, r, dispatchDate, by);
      Object.assign(r, {
        status: PurchaseReturnStatus.DISPATCHED,
        dispatchDate,
        dispatchedBy: by,
        vehicleNumber: dto.vehicleNumber,
        driverName: dto.driverName,
        transporterName: dto.transporterName,
        lrNumber: dto.lrNumber,
        eWayBillNumber: dto.eWayBillNumber,
        debitNoteId: note?.id ?? null,
        debitNoteNumber: note?.internalInvoiceNumber ?? null,
      });
      return manager.save(r);
    });
    if (queued) this.events?.emit(STOCK_MOVEMENT_OUTBOX_EVENT);
    return this.mapToResponse(saved);
  }

  /**
   * The quantities that leave stock: each line returns from the warehouse
   * its goods receipt line put it in. A line for goods that inspection
   * rejected on the receipt (and that this return was raised for) moves
   * nothing, because rejected goods never went into stock.
   */
  private async stockLines(manager: EntityManager, r: PurchaseReturn) {
    const grnItemIds = (r.items ?? []).map((i) => i.grnItemId).filter(Boolean);
    const grnItems = grnItemIds.length
      ? await manager.find(GoodsReceiptItem, { where: { id: In(grnItemIds) } })
      : [];
    const byId = new Map(grnItems.map((g) => [g.id, g]));
    const grnIds = [...new Set([r.goodsReceiptId, ...grnItems.map((g) => g.goodsReceiptId)].filter(Boolean))];
    const grns = grnIds.length ? await manager.find(GoodsReceipt, { where: { id: In(grnIds) } }) : [];
    const grnById = new Map(grns.map((g) => [g.id, g]));

    const out: Array<{
      itemId: string;
      itemCode: string;
      itemName: string;
      quantity: number;
      uom: string;
      rate: number;
      fromLocationId: string;
    }> = [];
    for (const line of r.items ?? []) {
      const qty = Number(line.returnQuantity ?? 0);
      if (!(qty > 0)) continue;
      const g = line.grnItemId ? byId.get(line.grnItemId) : undefined;
      const rejectedOnReceipt =
        !!g && g.purchaseReturnId === r.id && Number(g.rejectedQuantity ?? 0) >= qty;
      if (rejectedOnReceipt) continue;
      const grn = grnById.get(g?.goodsReceiptId ?? r.goodsReceiptId);
      const warehouseId = g?.warehouseId || grn?.warehouseId;
      if (!warehouseId) {
        throw new BadRequestException(
          `Line ${line.lineNumber} (${line.itemCode}): no goods receipt warehouse to return it from`,
        );
      }
      if (!line.itemId) {
        throw new BadRequestException(`Line ${line.lineNumber} (${line.itemCode}) has no item`);
      }
      out.push({
        itemId: line.itemId,
        itemCode: line.itemCode,
        itemName: line.itemName,
        quantity: qty,
        uom: line.uom,
        rate: 0,
        fromLocationId: warehouseId,
      });
    }
    return out;
  }

  /**
   * A draft supplier debit note for the return (a purchase_invoices row of
   * type Debit Note, one per return), against the posted supplier invoice
   * that billed the return's goods receipt (or its order) when there is one.
   */
  private async raiseDebitNote(
    manager: EntityManager,
    r: PurchaseReturn,
    date: Date,
    by: string,
  ): Promise<PurchaseInvoice | null> {
    const existing = await manager.findOne(PurchaseInvoice, { where: { purchaseReturnId: r.id } });
    if (existing) return existing;
    const subtotal = round2(Number(r.subtotal ?? 0));
    const tax = round2(Number(r.taxAmount ?? 0));
    if (subtotal + tax <= 0) return null;

    const candidates = await manager.find(PurchaseInvoice, {
      where: { vendorId: r.vendorId, isPostedToAccounting: true },
      order: { invoiceDate: 'DESC' },
    });
    const usable = candidates.filter(
      (i) =>
        i.invoiceType !== InvoiceType.DEBIT_NOTE &&
        i.invoiceType !== InvoiceType.CREDIT_NOTE &&
        ![PurchaseInvoiceStatus.CANCELLED, PurchaseInvoiceStatus.REJECTED].includes(i.status),
    );
    const against =
      (r.goodsReceiptId &&
        usable.find((i) => (i.goodsReceipts ?? []).some((g) => g.grnId === r.goodsReceiptId))) ||
      (r.purchaseOrderId && usable.find((i) => i.purchaseOrderId === r.purchaseOrderId)) ||
      null;

    const ym = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`;
    const internalInvoiceNumber = await nextDocumentNumber(manager, PurchaseInvoice, 'internalInvoiceNumber', {
      prefix: `DN-${ym}-`,
      width: 5,
    });
    const day = date.toISOString().slice(0, 10);
    return manager.save(
      manager.create(PurchaseInvoice, {
        internalInvoiceNumber,
        vendorInvoiceNumber: r.returnNumber,
        invoiceDate: day as unknown as Date,
        dueDate: day as unknown as Date,
        status: PurchaseInvoiceStatus.DRAFT,
        invoiceType: InvoiceType.DEBIT_NOTE,
        purchaseReturnId: r.id,
        againstInvoiceId: against?.id ?? null,
        vendorId: r.vendorId,
        vendorName: r.vendorName,
        vendorCode: r.vendorCode,
        currency: r.currency ?? 'INR',
        exchangeRate: against?.exchangeRate ?? 1,
        items: (r.items ?? []).map((l, idx) => ({
          lineNumber: idx + 1,
          poItemId: l.poItemId,
          grnItemId: l.grnItemId,
          itemId: l.itemId,
          itemCode: l.itemCode,
          itemName: l.itemName,
          description: l.description || l.itemName,
          uom: l.uom,
          invoicedQuantity: Number(l.returnQuantity),
          unitPrice: Number(l.unitPrice),
          discountPercentage: 0,
          discountAmount: 0,
          netUnitPrice: Number(l.unitPrice),
          taxCode: '',
          taxRate: Number(l.lineTotal) > 0 ? round2((Number(l.taxAmount) / Number(l.lineTotal)) * 100) : 0,
          taxAmount: Number(l.taxAmount),
          lineTotal: Number(l.lineTotal),
          totalAmount: Number(l.totalAmount),
          accountCode: '',
        })),
        subtotal,
        taxableAmount: subtotal,
        totalTaxAmount: tax,
        totalAmount: round2(subtotal + tax),
        balanceAmount: round2(subtotal + tax),
        notes: `Debit note for purchase return ${r.returnNumber}${r.goodsReceiptNumber ? ` (goods receipt ${r.goodsReceiptNumber})` : ''}${against ? `, against invoice ${against.internalInvoiceNumber}` : ''}`,
        createdBy: by,
      } as Partial<PurchaseInvoice>),
    );
  }

  /** The vendor's credit note closes the return. */
  async complete(id: string, dto: CompletePurchaseReturnDto): Promise<PurchaseReturnResponseDto> {
    const r = await this.load(id);
    this.expect(r, [PurchaseReturnStatus.DISPATCHED, PurchaseReturnStatus.RECEIVED_BY_VENDOR], 'completed');
    if (dto.creditNoteAmount > Number(r.totalAmount) + 0.01) {
      throw new BadRequestException(`Credit note (${dto.creditNoteAmount}) exceeds the return value (${r.totalAmount})`);
    }
    Object.assign(r, {
      status: PurchaseReturnStatus.COMPLETED,
      isCreditNoteReceived: true,
      creditNoteNumber: dto.creditNoteNumber,
      creditNoteAmount: dto.creditNoteAmount,
      creditNoteDate: dto.creditNoteDate ? new Date(dto.creditNoteDate) : new Date(),
      isAcknowledgedByVendor: true,
      vendorAcknowledgmentDate: r.vendorAcknowledgmentDate ?? new Date(),
    });
    return this.mapToResponse(await this.returnRepository.save(r));
  }

  async cancel(id: string): Promise<PurchaseReturnResponseDto> {
    const r = await this.load(id);
    this.expect(r, [PurchaseReturnStatus.DRAFT, PurchaseReturnStatus.SUBMITTED, PurchaseReturnStatus.APPROVED], 'cancelled');
    r.status = PurchaseReturnStatus.CANCELLED;
    await this.dataSource.transaction(async (manager) => {
      await this.releaseGoodsReceiptLines(manager, r);
      await manager.save(r);
    });
    return this.mapToResponse(r);
  }

  private async load(id: string): Promise<PurchaseReturn> {
    const r = await this.returnRepository.findOne({ where: { id } });
    if (!r) throw new NotFoundException(`Purchase Return with ID ${id} not found`);
    return r;
  }

  private expect(r: PurchaseReturn, allowed: PurchaseReturnStatus[], verb: string): void {
    if (!allowed.includes(r.status)) {
      throw new BadRequestException(`Purchase return ${r.returnNumber} is ${r.status} and cannot be ${verb}`);
    }
  }

  /** Lines of a return that will not go ahead can be returned again later. */
  private async releaseGoodsReceiptLines(manager: EntityManager, r: PurchaseReturn): Promise<void> {
    const ids = (r.items ?? []).map((i) => i.grnItemId).filter(Boolean);
    if (!ids.length) return;
    const lines = await manager.find(GoodsReceiptItem, { where: { id: In(ids), purchaseReturnId: r.id } });
    for (const line of lines) {
      line.isReturnedToVendor = false;
      line.purchaseReturnId = null as unknown as string;
      line.purchaseReturnNumber = null as unknown as string;
      if (line.status === GRNItemStatus.RETURNED) line.status = GRNItemStatus.REJECTED;
    }
    if (lines.length) await manager.save(lines);
  }

  private async generateReturnNumber(): Promise<string> {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return nextDocumentNumber(this.returnRepository, 'returnNumber', {
      format: (next) => {
        const sequence = String(next).padStart(5, '0');
        return `PRN-${year}${month}-${sequence}`;
      },
    });
  }

  private mapToResponse(purchaseReturn: PurchaseReturn): PurchaseReturnResponseDto {
    return {
      id: purchaseReturn.id,
      returnNumber: purchaseReturn.returnNumber,
      returnDate: purchaseReturn.returnDate,
      status: purchaseReturn.status,
      vendorName: purchaseReturn.vendorName,
      returnReason: purchaseReturn.returnReason,
      totalAmount: Number(purchaseReturn.totalAmount ?? 0),
      isApproved: purchaseReturn.isApproved,
      isCreditNoteReceived: purchaseReturn.isCreditNoteReceived,
      createdAt: purchaseReturn.createdAt,
      goodsReceiptId: purchaseReturn.goodsReceiptId,
      goodsReceiptNumber: purchaseReturn.goodsReceiptNumber,
      vendorId: purchaseReturn.vendorId,
      returnReasonDescription: purchaseReturn.returnReasonDescription,
      items: purchaseReturn.items,
      creditNoteNumber: purchaseReturn.creditNoteNumber,
      creditNoteAmount: purchaseReturn.creditNoteAmount != null ? Number(purchaseReturn.creditNoteAmount) : undefined,
      debitNoteId: purchaseReturn.debitNoteId ?? null,
      debitNoteNumber: purchaseReturn.debitNoteNumber ?? null,
      isInventoryAdjusted: purchaseReturn.isInventoryAdjusted,
    };
  }
}
