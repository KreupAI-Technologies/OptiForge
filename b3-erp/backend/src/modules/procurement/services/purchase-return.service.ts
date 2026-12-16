import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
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

  async dispatch(id: string, dto: DispatchPurchaseReturnDto): Promise<PurchaseReturnResponseDto> {
    const r = await this.load(id);
    this.expect(r, [PurchaseReturnStatus.APPROVED], 'dispatched');
    Object.assign(r, {
      status: PurchaseReturnStatus.DISPATCHED,
      dispatchDate: dto.dispatchDate ? new Date(dto.dispatchDate) : new Date(),
      dispatchedBy: actor(),
      vehicleNumber: dto.vehicleNumber,
      driverName: dto.driverName,
      transporterName: dto.transporterName,
      lrNumber: dto.lrNumber,
      eWayBillNumber: dto.eWayBillNumber,
    });
    return this.mapToResponse(await this.returnRepository.save(r));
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
    };
  }
}
