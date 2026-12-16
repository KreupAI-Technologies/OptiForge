import { Injectable, NotFoundException, BadRequestException, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { TransactionType } from '../../finance/entities/general-ledger.entity';
import { LedgerPostingService } from '../../finance/posting/ledger-posting.service';
import { PostingKey } from '../../finance/posting/posting-keys';
import { StockEntryType } from '../../inventory/entities/stock-entry.entity';
import {
  STOCK_MOVEMENT_OUTBOX_EVENT,
  StockMovementOutboxEntry,
} from '../../inventory/outbox/stock-movement-outbox.entity';
import { GoodsReceipt, GRNStatus } from '../entities/goods-receipt.entity';
import { GoodsReceiptItem, GRNItemStatus } from '../entities/goods-receipt-item.entity';
import { PurchaseInvoice } from '../entities/purchase-invoice.entity';
import { CreateGoodsReceiptDto, UpdateGoodsReceiptDto, GoodsReceiptResponseDto } from '../dto';
import { EventBusService } from '../../workflow/services/event-bus.service';
import { nextDocumentNumber } from '../../../common/numbering';

/** Line value at the unit price for what was received, plus its tax, unless given. */
const lineAmounts = (item: any) => {
  const lineTotal =
    item.lineTotal ?? Number(item.receivedQuantity ?? 0) * Number(item.unitPrice ?? 0);
  return { lineTotal, totalAmount: item.totalAmount ?? lineTotal + Number(item.taxAmount ?? 0) };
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

  async findAll(filters?: any): Promise<GoodsReceiptResponseDto[]> {
    const grns = await this.grnRepository.find({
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

  async update(id: string, updateDto: UpdateGoodsReceiptDto): Promise<GoodsReceiptResponseDto> {
    const grn = await this.grnRepository.findOne({ where: { id } });
    if (!grn) {
      throw new NotFoundException(`Goods Receipt with ID ${id} not found`);
    }

    Object.assign(grn, updateDto);
    const updated = await this.grnRepository.save(grn);
    return this.mapToResponse(updated);
  }

  async remove(id: string): Promise<void> {
    await this.grnRepository.delete(id);
  }

  async qualityCheck(id: string, checkData: any): Promise<GoodsReceiptResponseDto> {
    const grn = await this.grnRepository.findOne({ where: { id } });
    if (!grn) {
      throw new NotFoundException(`Goods Receipt with ID ${id} not found`);
    }

    grn.qualityCheckCompleted = true;
    grn.qualityCheckPassed = checkData.passed;
    grn.qualityCheckRemarks = checkData.remarks;
    grn.qualityCheckResults = checkData.results;
    grn.status = checkData.passed ? GRNStatus.QUALITY_CHECK_PASSED : GRNStatus.QUALITY_CHECK_FAILED;

    const updated = await this.grnRepository.save(grn);
    return this.mapToResponse(updated);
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
      totalReceivedAmount: grn.totalReceivedAmount,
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
      totalReceivedAmount: grn.totalReceivedAmount,
      totalAcceptedAmount: grn.totalAcceptedAmount,
      isPostedToInventory: grn.isPostedToInventory,
      createdAt: grn.createdAt,
    };
  }
}
