import { Injectable, NotFoundException, BadRequestException, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { TransactionType } from '../../finance/entities/general-ledger.entity';
import { LedgerPostingService } from '../../finance/posting/ledger-posting.service';
import { PostingKey } from '../../finance/posting/posting-keys';
import { StockEntryType } from '../../inventory/entities/stock-entry.entity';
import {
  STOCK_MOVEMENT_OUTBOX_EVENT,
  StockMovementOutboxEntry,
} from '../../inventory/outbox/stock-movement-outbox.entity';
import { GoodsReceipt, GRNStatus, GRNType } from '../entities/goods-receipt.entity';
import { GoodsReceiptItem, GRNItemStatus } from '../entities/goods-receipt-item.entity';
import { PurchaseInvoice } from '../entities/purchase-invoice.entity';
import {
  CreateGoodsReceiptDto,
  UpdateGoodsReceiptDto,
  GoodsReceiptResponseDto,
  GRNQualityCheckDto,
  CreateGRNFromPODto,
} from '../dto';
import { PurchaseOrder, POStatus } from '../entities/purchase-order.entity';
import { PurchaseOrderItem, POItemStatus } from '../entities/purchase-order-item.entity';
import { EventBusService } from '../../workflow/services/event-bus.service';
import { nextDocumentNumber } from '../../../common/numbering';

/** Line value at the unit price for what was received, plus its tax, unless given. */
const lineAmounts = (item: any) => {
  const lineTotal =
    item.lineTotal ?? Number(item.receivedQuantity ?? 0) * Number(item.unitPrice ?? 0);
  return { lineTotal, totalAmount: item.totalAmount ?? lineTotal + Number(item.taxAmount ?? 0) };
};

const GRN_SERIES = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return { format: (next: number) => `GRN-${year}${month}-${String(next).padStart(5, '0')}` };
};

@Injectable()
export class GoodsReceiptService {
  constructor(
    @InjectRepository(GoodsReceipt)
    private readonly grnRepository: Repository<GoodsReceipt>,
    @InjectRepository(GoodsReceiptItem)
    private readonly grnItemRepository: Repository<GoodsReceiptItem>,
    @InjectRepository(PurchaseInvoice)
    private readonly invoiceRepository: Repository<PurchaseInvoice>,
    private readonly eventBus: EventBusService,
    private readonly dataSource: DataSource,
    private readonly ledger: LedgerPostingService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  async create(createDto: CreateGoodsReceiptDto): Promise<GoodsReceiptResponseDto> {
    const grnNumber = await this.generateGRNNumber();

    // Lines are saved below with their amounts; left on the header they would
    // cascade-insert as given.
    const { items: _lines, ...header } = createDto;
    const grn = this.grnRepository.create({
      ...header,
      vendorCode: createDto.vendorCode || createDto.vendorId,
      grnNumber,
      receiptDateTime: new Date(),
      status: GRNStatus.DRAFT,
    });

    const savedGRN = await this.grnRepository.save(grn);

    // Create GRN items
    const grnItems = createDto.items.map(
      (item: any) =>
        this.grnItemRepository.create({
          goodsReceiptId: savedGRN.id,
          ...item,
          ...lineAmounts(item),
          status: GRNItemStatus.PENDING_INSPECTION,
        } as any) as unknown as GoodsReceiptItem,
    );

    await this.grnItemRepository.save(grnItems);

    // Emit goods received event
    await this.eventBus.emitGoodsReceived({
      receiptId: savedGRN.id,
      receiptNumber: savedGRN.grnNumber,
      purchaseOrderId: savedGRN.purchaseOrderId,
      poNumber: savedGRN.purchaseOrderNumber,
      vendorId: savedGRN.vendorId,
      warehouseId: savedGRN.warehouseId,
      items: grnItems.map((item) => ({
        itemId: item.itemId,
        itemName: item.itemName,
        orderedQty: item.orderedQuantity,
        receivedQty: item.receivedQuantity,
        unit: item.uom,
        batchNumber: item.batchNumber,
        inspectionRequired: item.requiresQualityCheck !== false,
      })),
      userId: savedGRN.createdBy || 'system',
    });

    return this.mapToResponse(savedGRN);
  }

  /**
   * Receive goods against an approved purchase order (GAP-23). Lines come
   * from the PO; each received quantity may not exceed what is still open
   * on its PO line. The PO lines' received/pending quantities and the PO
   * status move in the same transaction. Inspection follows (qualityCheck).
   */
  async createFromPurchaseOrder(dto: CreateGRNFromPODto): Promise<GoodsReceiptResponseDto> {
    const actor = TenantContext.current()?.username ?? 'system';
    const arrivedAt = dto.receivedAt ? new Date(dto.receivedAt) : new Date();
    const headerExtras = {
      ...(dto.gateEntryNumber && { gateEntryNumber: dto.gateEntryNumber }),
      ...(dto.invoiceValue != null && { invoiceValue: dto.invoiceValue }),
      ...(dto.freightCharges != null && { freightCharges: dto.freightCharges }),
      ...(dto.freightPaidBy && { freightPaidBy: dto.freightPaidBy }),
    };
    const grnId = await this.dataSource.transaction(async (manager) => {
      const po = await manager.findOne(PurchaseOrder, {
        where: { id: dto.purchaseOrderId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!po) throw new NotFoundException(`Purchase order ${dto.purchaseOrderId} not found`);
      if (
        ![POStatus.APPROVED, POStatus.IN_PROGRESS, POStatus.PARTIALLY_RECEIVED].includes(po.status)
      ) {
        throw new BadRequestException(
          `Purchase order ${po.poNumber} is ${po.status}; goods can be received only against an approved order`,
        );
      }
      const poItems = await manager.find(PurchaseOrderItem, { where: { purchaseOrderId: po.id } });
      const byId = new Map(poItems.map((i) => [i.id, i]));
      const lines = dto.items.filter((l) => l.receivedQuantity > 0);
      if (!lines.length)
        throw new BadRequestException('Enter a received quantity for at least one line');
      const seen = new Set<string>();
      for (const l of lines) {
        const item = byId.get(l.poItemId);
        if (!item) throw new BadRequestException(`Line ${l.poItemId} is not on ${po.poNumber}`);
        if (seen.has(l.poItemId)) throw new BadRequestException(`${item.itemCode} is listed twice`);
        seen.add(l.poItemId);
        const open = Number(item.orderedQuantity) - Number(item.receivedQuantity ?? 0);
        if (l.receivedQuantity > open + 1e-6) {
          throw new BadRequestException(
            `${item.itemCode}: receiving ${l.receivedQuantity} but only ${open} is still open`,
          );
        }
      }

      const grnNumber = await nextDocumentNumber(manager, GoodsReceipt, 'grnNumber', GRN_SERIES());
      const grn = await manager.save(
        manager.create(GoodsReceipt, {
          grnNumber,
          grnDate: arrivedAt,
          receiptDateTime: arrivedAt,
          status: GRNStatus.QUALITY_CHECK_PENDING,
          grnType: GRNType.AGAINST_PO,
          purchaseOrderId: po.id,
          purchaseOrderNumber: po.poNumber,
          purchaseOrderDate: po.poDate,
          vendorId: po.vendorId,
          vendorName: po.vendorName,
          vendorCode: po.vendorCode || po.vendorId,
          deliveryNoteNumber: dto.deliveryNoteNumber,
          deliveryNoteDate: dto.deliveryDate ? new Date(dto.deliveryDate) : undefined,
          vehicleNumber: dto.vehicleNumber,
          driverName: dto.driverName,
          driverPhone: dto.driverPhone,
          transporterName: dto.transporterName,
          lrNumber: dto.lrNumber,
          lrDate: dto.lrDate ? new Date(dto.lrDate) : undefined,
          customFields: Object.keys(headerExtras).length ? headerExtras : undefined,
          warehouseId: dto.warehouseId,
          warehouseName: dto.warehouseName || dto.warehouseId,
          receivedBy: actor,
          receivedByName: actor,
          currency: po.currency,
          notes: dto.notes,
          createdBy: actor,
        } as Partial<GoodsReceipt>),
      );
      let total = 0;
      const grnItems = lines.map((l, index) => {
        const item = byId.get(l.poItemId)!;
        const unitPrice = Number(item.netUnitPrice ?? item.unitPrice ?? 0);
        const lineTotal = Math.round(l.receivedQuantity * unitPrice * 100) / 100;
        const ordered = Number(item.orderedQuantity);
        const taxAmount =
          ordered > 0
            ? Math.round(((Number(item.taxAmount ?? 0) * l.receivedQuantity) / ordered) * 100) / 100
            : 0;
        total += lineTotal + taxAmount;
        return manager.create(GoodsReceiptItem, {
          goodsReceiptId: grn.id,
          lineNumber: index + 1,
          purchaseOrderItemId: item.id,
          itemId: item.itemId,
          itemCode: item.itemCode,
          itemName: item.itemName,
          description: item.description,
          uom: item.uom,
          orderedQuantity: ordered,
          receivedQuantity: l.receivedQuantity,
          acceptedQuantity: 0,
          rejectedQuantity: 0,
          unitPrice,
          lineTotal,
          taxAmount,
          totalAmount: lineTotal + taxAmount,
          batchNumber: l.batchNumber,
          binLocation: l.binLocation,
          notes: l.notes,
          customFields: l.lotNumber ? { lotNumber: l.lotNumber } : undefined,
          warehouseId: dto.warehouseId,
          project: item.project,
          status: GRNItemStatus.PENDING_INSPECTION,
        } as Partial<GoodsReceiptItem>);
      });
      await manager.save(grnItems);
      grn.totalReceivedAmount = Math.round(total * 100) / 100;
      await manager.save(grn);

      for (const l of lines) {
        const item = byId.get(l.poItemId)!;
        item.receivedQuantity = Number(item.receivedQuantity ?? 0) + l.receivedQuantity;
        item.pendingQuantity = Math.max(Number(item.orderedQuantity) - item.receivedQuantity, 0);
        item.status =
          item.pendingQuantity > 0 ? POItemStatus.PARTIALLY_RECEIVED : POItemStatus.FULLY_RECEIVED;
      }
      await manager.save(poItems);
      const allIn = poItems.every(
        (i) => Number(i.receivedQuantity ?? 0) >= Number(i.orderedQuantity) - 1e-6,
      );
      await manager.update(
        PurchaseOrder,
        { id: po.id },
        {
          status: allIn ? POStatus.FULLY_RECEIVED : POStatus.PARTIALLY_RECEIVED,
        },
      );
      return grn.id;
    });
    const received = await this.findOne(grnId);
    await this.announceReceived(grnId);
    return received;
  }

  /** goods.received for a GRN raised against a purchase order (procurement, quality, rules). */
  private async announceReceived(grnId: string): Promise<void> {
    try {
      const grn = await this.grnRepository.findOne({ where: { id: grnId } });
      if (!grn) return;
      const lines = await this.grnItemRepository.find({ where: { goodsReceiptId: grnId } });
      await this.eventBus.emitGoodsReceived({
        receiptId: grn.id,
        receiptNumber: grn.grnNumber,
        purchaseOrderId: grn.purchaseOrderId,
        poNumber: grn.purchaseOrderNumber,
        vendorId: grn.vendorId,
        warehouseId: grn.warehouseId,
        items: lines.map((item) => ({
          itemId: item.itemId,
          itemName: item.itemName,
          orderedQty: item.orderedQuantity,
          receivedQty: item.receivedQuantity,
          unit: item.uom,
          batchNumber: item.batchNumber,
          inspectionRequired: item.requiresQualityCheck !== false,
        })),
        userId: grn.createdBy || 'system',
      });
    } catch {
      // the receipt is saved; an alert failing must not undo it
    }
  }

  async findAll(filters?: any): Promise<GoodsReceiptResponseDto[]> {
    const grns = await this.grnRepository.find({
      relations: ['items'],
      order: { createdAt: 'DESC' },
    });
    return grns.map((grn) => this.mapToResponse(grn));
  }

  async findOne(id: string): Promise<GoodsReceiptResponseDto> {
    const grn = await this.grnRepository.findOne({
      where: { id },
      relations: ['items'],
    });

    if (!grn) {
      throw new NotFoundException(`Goods Receipt with ID ${id} not found`);
    }

    return this.mapToResponse(grn);
  }

  async update(id: string, dto: UpdateGoodsReceiptDto): Promise<GoodsReceiptResponseDto> {
    const grn = await this.grnRepository.findOne({ where: { id }, relations: ['items'] });
    if (!grn) {
      throw new NotFoundException(`Goods Receipt with ID ${id} not found`);
    }
    if (grn.isPostedToInventory || grn.qualityCheckCompleted) {
      throw new BadRequestException('A goods receipt can be corrected only before inspection');
    }
    if (dto.deliveryNoteNumber !== undefined) grn.deliveryNoteNumber = dto.deliveryNoteNumber;
    if (dto.notes !== undefined) grn.notes = dto.notes;
    for (const k of [
      'vehicleNumber',
      'driverName',
      'driverPhone',
      'transporterName',
      'lrNumber',
      'receivedByName',
    ] as const) {
      if (dto[k] !== undefined) grn[k] = dto[k];
    }
    if (dto.grnDate) grn.grnDate = new Date(dto.grnDate);
    if (dto.receivedAt) grn.receiptDateTime = new Date(dto.receivedAt);
    if (dto.deliveryDate) grn.deliveryNoteDate = new Date(dto.deliveryDate);
    if (dto.lrDate) grn.lrDate = new Date(dto.lrDate);
    const extras: Record<string, unknown> = {};
    for (const k of ['gateEntryNumber', 'invoiceValue', 'freightCharges', 'freightPaidBy'] as const)
      if (dto[k] !== undefined) extras[k] = dto[k];
    if (Object.keys(extras).length) grn.customFields = { ...(grn.customFields ?? {}), ...extras };
    const lines = grn.items ?? [];
    for (const change of dto.items ?? []) {
      const line = lines.find((l) => l.id === change.id);
      if (!line) throw new BadRequestException(`Line ${change.id} is not on this goods receipt`);
      if (
        change.receivedQuantity !== undefined &&
        Math.abs(change.receivedQuantity - Number(line.receivedQuantity)) > 1e-6
      ) {
        throw new BadRequestException(
          `${line.itemCode}: the received quantity cannot be changed; record another receipt instead`,
        );
      }
      if (change.batchNumber !== undefined) line.batchNumber = change.batchNumber;
      if (change.locationId !== undefined) line.binLocation = change.locationId;
    }
    const { items: _lines, ...header } = grn;
    await this.grnRepository.save(header as GoodsReceipt);
    if (lines.length) await this.grnItemRepository.save(lines);
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    const grn = await this.grnRepository.findOne({ where: { id } });
    if (!grn) throw new NotFoundException(`Goods Receipt with ID ${id} not found`);
    if (grn.isPostedToInventory)
      throw new BadRequestException('A posted goods receipt cannot be deleted');
    if (grn.qualityCheckCompleted)
      throw new BadRequestException('An inspected goods receipt cannot be deleted');
    await this.dataSource.transaction(async (manager) => {
      // Give the quantities back to the purchase order lines.
      const items = await manager.find(GoodsReceiptItem, { where: { goodsReceiptId: id } });
      const poLineIds = items.map((i) => i.purchaseOrderItemId).filter(Boolean);
      if (poLineIds.length) {
        const poLines = await manager.find(PurchaseOrderItem, { where: { id: In(poLineIds) } });
        for (const pl of poLines) {
          const back = items
            .filter((i) => i.purchaseOrderItemId === pl.id)
            .reduce((sum, i) => sum + Number(i.receivedQuantity ?? 0), 0);
          pl.receivedQuantity = Math.max(Number(pl.receivedQuantity ?? 0) - back, 0);
          pl.pendingQuantity = Number(pl.orderedQuantity) - pl.receivedQuantity;
          pl.status =
            pl.receivedQuantity > 0 ? POItemStatus.PARTIALLY_RECEIVED : POItemStatus.PENDING;
        }
        await manager.save(poLines);
        if (grn.purchaseOrderId) {
          const all = await manager.find(PurchaseOrderItem, {
            where: { purchaseOrderId: grn.purchaseOrderId },
          });
          const any = all.some((l) => Number(l.receivedQuantity ?? 0) > 0);
          await manager.update(
            PurchaseOrder,
            { id: grn.purchaseOrderId },
            {
              status: any ? POStatus.PARTIALLY_RECEIVED : POStatus.APPROVED,
            },
          );
        }
      }
      await manager.delete(GoodsReceiptItem, { goodsReceiptId: id });
      await manager.delete(GoodsReceipt, { id });
    });
  }

  /**
   * Record the inspection (GAP-23): for every received line how much was
   * accepted and how much rejected. Accepted quantities are what
   * postToInventory books into stock; rejected ones can go back to the
   * vendor on a purchase return. Can be re-run until the receipt is posted.
   */
  async qualityCheck(id: string, dto: GRNQualityCheckDto): Promise<GoodsReceiptResponseDto> {
    const inspector = TenantContext.current()?.username ?? 'system';
    await this.dataSource.transaction(async (manager) => {
      const grn = await manager.findOne(GoodsReceipt, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!grn) throw new NotFoundException(`Goods Receipt with ID ${id} not found`);
      if (grn.isPostedToInventory) {
        throw new BadRequestException('Goods receipt is already posted; inspection is closed');
      }
      if (grn.status === GRNStatus.CANCELLED)
        throw new BadRequestException('Goods receipt is cancelled');
      const items = await manager.find(GoodsReceiptItem, { where: { goodsReceiptId: id } });
      const byId = new Map(items.map((i) => [i.id, i]));
      const now = new Date();
      for (const line of dto.items) {
        const item = byId.get(line.itemId);
        if (!item)
          throw new BadRequestException(`Line ${line.itemId} is not on this goods receipt`);
        if (item.isReturnedToVendor) {
          throw new BadRequestException(`${item.itemCode} has already been returned to the vendor`);
        }
        const received = Number(item.receivedQuantity ?? 0);
        const inspected = line.acceptedQuantity + line.rejectedQuantity;
        if (Math.abs(inspected - received) > 1e-6) {
          throw new BadRequestException(
            `${item.itemCode}: accepted (${line.acceptedQuantity}) + rejected (${line.rejectedQuantity}) must equal received (${received})`,
          );
        }
        if (line.rejectedQuantity > 0 && !(line.rejectionReason || line.notes)) {
          throw new BadRequestException(
            `${item.itemCode}: give a reason for the rejected quantity`,
          );
        }
        item.acceptedQuantity = line.acceptedQuantity;
        item.rejectedQuantity = line.rejectedQuantity;
        item.status =
          line.rejectedQuantity === 0
            ? GRNItemStatus.ACCEPTED
            : line.acceptedQuantity === 0
              ? GRNItemStatus.REJECTED
              : GRNItemStatus.PARTIALLY_ACCEPTED;
        // Read off the goods during inspection; blank leaves what the GRN had.
        if (line.batchNumber?.trim()) item.batchNumber = line.batchNumber.trim();
        if (line.serialNumber?.trim()) item.serialNumber = line.serialNumber.trim();
        item.qualityCheckCompleted = true;
        item.qualityCheckPassed = line.acceptedQuantity > 0;
        item.qualityCheckRemarks = line.notes ?? '';
        item.rejectionReason =
          line.rejectedQuantity > 0 ? (line.rejectionReason ?? line.notes ?? '') : '';
        item.inspectedBy = inspector;
        item.inspectedAt = now;
      }
      const uninspected = items.filter(
        (i) => !dto.items.some((l) => l.itemId === i.id) && !i.qualityCheckCompleted,
      );
      if (uninspected.length) {
        throw new BadRequestException(
          `Inspect every line: ${uninspected.map((i) => i.itemCode).join(', ')} missing`,
        );
      }
      await manager.save(items);

      const accepted = items.reduce((s, i) => s + Number(i.acceptedQuantity ?? 0), 0);
      const rejected = items.reduce((s, i) => s + Number(i.rejectedQuantity ?? 0), 0);
      grn.qualityCheckCompleted = true;
      grn.qualityCheckPassed = accepted > 0;
      grn.qualityCheckRemarks = dto.overallNotes ?? '';
      grn.qualityCheckResults = dto.items.map((l) => ({
        parameter: byId.get(l.itemId)?.itemCode ?? l.itemId,
        standard: 'Incoming inspection',
        result:
          l.result ??
          (l.rejectedQuantity === 0
            ? 'Passed'
            : l.acceptedQuantity === 0
              ? 'Failed'
              : 'Conditional Pass'),
        remarks: l.notes ?? '',
      })) as unknown as GoodsReceipt['qualityCheckResults'];
      grn.inspectedBy = inspector;
      grn.inspectedByName = inspector;
      grn.inspectionDateTime = now;
      grn.totalAcceptedAmount = items.reduce(
        (s, i) => s + Number(i.acceptedQuantity ?? 0) * Number(i.unitPrice ?? 0),
        0,
      );
      grn.status =
        rejected === 0
          ? GRNStatus.QUALITY_CHECK_PASSED
          : accepted === 0
            ? GRNStatus.REJECTED
            : GRNStatus.PARTIALLY_ACCEPTED;
      await manager.save(grn);
    });
    return this.findOne(id);
  }

  /**
   * Books accepted goods into stock value (GAP-14): Dr Inventory, Cr Goods
   * Received Not Invoiced at the purchase price, in the same transaction that
   * marks the receipt posted. The supplier invoice later clears GRNI. The
   * accepted quantities are queued for the inventory module in the same
   * transaction (stock_movement_outbox) and land in stock right after commit.
   */
  async postToInventory(id: string): Promise<GoodsReceiptResponseDto> {
    const actor = TenantContext.current()?.username ?? 'system';
    let queued = false;
    await this.dataSource.transaction(async (manager) => {
      const grn = await manager.findOne(GoodsReceipt, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!grn) {
        throw new NotFoundException(`Goods Receipt with ID ${id} not found`);
      }
      if (grn.isPostedToInventory) {
        throw new BadRequestException('Goods receipt is already posted');
      }
      if (!grn.qualityCheckPassed) {
        throw new BadRequestException('Quality check must pass before posting to inventory');
      }
      const items = await manager.find(GoodsReceiptItem, { where: { goodsReceiptId: id } });
      const value = (i: GoodsReceiptItem) =>
        Number(i.acceptedQuantity ?? 0) * Number(i.unitPrice ?? 0);
      const total = items.reduce((sum, i) => sum + value(i), 0);
      if (total > 0) {
        const party = { partyId: grn.vendorId, partyName: grn.vendorName, partyType: 'Vendor' };
        await this.ledger.post(manager, {
          sourceType: 'Goods Receipt',
          sourceId: grn.id,
          reference: grn.grnNumber,
          date: new Date(grn.grnDate ?? Date.now()),
          description: `Goods receipt ${grn.grnNumber} - ${grn.vendorName ?? ''}`.trim(),
          transactionType: TransactionType.INVENTORY,
          lines: [
            ...items.map((i) => ({
              key: PostingKey.INVENTORY,
              debit: value(i),
              description: `${i.itemCode ?? ''} ${i.itemName ?? ''} x ${i.acceptedQuantity}`.trim(),
              project: i.project ?? undefined,
            })),
            { key: PostingKey.GRNI, credit: total, ...party },
          ],
          postedBy: actor,
        });
      }
      // The accepted quantities go into stock through the inventory module
      // (Prisma), queued in this transaction; the journal above already
      // carries their value, so that stock entry posts no second one.
      const accepted = items.filter((i) => Number(i.acceptedQuantity ?? 0) > 0);
      if (accepted.length) {
        const unplaced = accepted.filter((i) => !(i.warehouseId || grn.warehouseId));
        if (unplaced.length) {
          throw new BadRequestException(
            `Choose a warehouse for ${unplaced.map((i) => i.itemCode).join(', ')} before posting`,
          );
        }
        await manager.save(
          manager.create(StockMovementOutboxEntry, {
            companyId: grn.companyId ?? null,
            sourceType: 'Goods Receipt',
            sourceId: grn.id,
            reference: grn.grnNumber,
            document: {
              entryType: StockEntryType.PURCHASE_RECEIPT,
              postingDate: new Date(grn.grnDate ?? Date.now()).toISOString().slice(0, 10),
              referenceType: 'Goods Receipt',
              referenceId: grn.id,
              referenceNumber: grn.grnNumber,
              supplierId: grn.vendorId,
              supplierName: grn.vendorName,
              remarks: `Goods receipt ${grn.grnNumber}`,
              createdBy: actor,
              lines: accepted.map((i) => ({
                itemId: i.itemId,
                itemCode: i.itemCode,
                itemName: i.itemName,
                quantity: Number(i.acceptedQuantity),
                uom: i.uom,
                rate: Number(i.unitPrice ?? 0),
                toLocationId: i.warehouseId || grn.warehouseId,
              })),
            },
          }),
        );
        queued = true;
      }
      await manager.update(
        GoodsReceipt,
        { id },
        {
          isPostedToInventory: true,
          inventoryPostedAt: new Date(),
          status: GRNStatus.POSTED,
        },
      );
    });
    if (queued) this.events?.emit(STOCK_MOVEMENT_OUTBOX_EVENT);
    return this.findOne(id);
  }

  async matchInvoice(
    id: string,
    matchData: { invoiceId?: string; invoiceNumber?: string; matchedBy?: string; notes?: string },
  ): Promise<GoodsReceiptResponseDto> {
    const grn = await this.grnRepository.findOne({ where: { id } });
    if (!grn) {
      throw new NotFoundException(`Goods Receipt with ID ${id} not found`);
    }

    if (!matchData?.invoiceId && !matchData?.invoiceNumber) {
      throw new BadRequestException('invoiceId or invoiceNumber is required to match an invoice');
    }

    let invoice: PurchaseInvoice | null = null;
    if (matchData.invoiceId) {
      invoice = await this.invoiceRepository.findOne({ where: { id: matchData.invoiceId } });
    } else if (matchData.invoiceNumber) {
      invoice =
        (await this.invoiceRepository.findOne({
          where: { internalInvoiceNumber: matchData.invoiceNumber },
        })) ??
        (await this.invoiceRepository.findOne({
          where: { vendorInvoiceNumber: matchData.invoiceNumber },
        }));
    }

    if (!invoice) {
      throw new NotFoundException('Referenced purchase invoice not found');
    }

    grn.isInvoiceMatched = true;
    grn.matchedInvoiceId = invoice.id;
    grn.matchedInvoiceNumber = invoice.internalInvoiceNumber || invoice.vendorInvoiceNumber;
    grn.invoiceMatchedAt = new Date();
    grn.invoiceMatchedBy = matchData.matchedBy || '';
    grn.invoiceMatchNotes = matchData.notes || '';

    const updated = await this.grnRepository.save(grn);
    return this.mapToResponse(updated);
  }

  async getPendingReceipts(): Promise<any[]> {
    const grns = await this.grnRepository.find({
      where: [{ status: GRNStatus.QUALITY_CHECK_PENDING }, { status: GRNStatus.DRAFT }],
    });

    return grns.map((grn) => ({
      id: grn.id,
      grnNumber: grn.grnNumber,
      grnDate: grn.grnDate,
      vendorName: grn.vendorName,
      poNumber: grn.purchaseOrderNumber,
      totalReceivedAmount: Number(grn.totalReceivedAmount ?? 0),
      status: grn.status,
    }));
  }

  private async generateGRNNumber(): Promise<string> {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return nextDocumentNumber(this.grnRepository, 'grnNumber', {
      format: (next) => {
        const sequence = String(next).padStart(5, '0');
        return `GRN-${year}${month}-${sequence}`;
      },
    });
  }

  private mapToResponse(grn: GoodsReceipt): GoodsReceiptResponseDto {
    return {
      id: grn.id,
      grnNumber: grn.grnNumber,
      grnDate: grn.grnDate,
      status: grn.status,
      grnType: grn.grnType,
      vendorName: grn.vendorName,
      warehouseName: grn.warehouseName,
      totalReceivedAmount: Number(grn.totalReceivedAmount ?? 0),
      totalAcceptedAmount: Number(grn.totalAcceptedAmount ?? 0),
      isPostedToInventory: grn.isPostedToInventory,
      createdAt: grn.createdAt,
      vendorId: grn.vendorId,
      vendorCode: grn.vendorCode,
      purchaseOrderId: grn.purchaseOrderId,
      poNumber: grn.purchaseOrderNumber,
      warehouseId: grn.warehouseId,
      deliveryNoteNumber: grn.deliveryNoteNumber,
      receivedByName: grn.receivedByName,
      receiptDateTime: grn.receiptDateTime ?? undefined,
      deliveryNoteDate: grn.deliveryNoteDate ?? undefined,
      vehicleNumber: grn.vehicleNumber ?? undefined,
      driverName: grn.driverName ?? undefined,
      driverPhone: grn.driverPhone ?? undefined,
      transporterName: grn.transporterName ?? undefined,
      lrNumber: grn.lrNumber ?? undefined,
      lrDate: grn.lrDate ?? undefined,
      gateEntryNumber: grn.customFields?.gateEntryNumber,
      invoiceValue: grn.customFields?.invoiceValue,
      freightCharges: grn.customFields?.freightCharges,
      freightPaidBy: grn.customFields?.freightPaidBy,
      notes: grn.notes ?? undefined,
      qualityCheckCompleted: grn.qualityCheckCompleted,
      qualityCheckPassed: grn.qualityCheckPassed,
      qualityCheckRemarks: grn.qualityCheckRemarks,
      ...(grn.items && {
        items: [...grn.items]
          .sort((a, b) => (a.lineNumber ?? 0) - (b.lineNumber ?? 0))
          .map((i) => ({
            id: i.id,
            lineNumber: i.lineNumber,
            itemId: i.itemId,
            itemCode: i.itemCode,
            itemName: i.itemName,
            description: i.description ?? undefined,
            unit: i.uom,
            orderedQuantity: Number(i.orderedQuantity ?? 0),
            receivedQuantity: Number(i.receivedQuantity ?? 0),
            acceptedQuantity: Number(i.acceptedQuantity ?? 0),
            rejectedQuantity: Number(i.rejectedQuantity ?? 0),
            unitPrice: Number(i.unitPrice ?? 0),
            batchNumber: i.batchNumber ?? undefined,
            lotNumber: i.customFields?.lotNumber,
            binLocation: i.binLocation ?? undefined,
            notes: i.notes ?? undefined,
            serialNumber: i.serialNumber ?? undefined,
            status: i.status,
            qualityCheckNotes: i.qualityCheckRemarks ?? undefined,
            rejectionReason: i.rejectionReason ?? undefined,
            isReturnedToVendor: Boolean(i.isReturnedToVendor),
            purchaseReturnNumber: i.purchaseReturnNumber ?? undefined,
          })),
      }),
    };
  }
}
