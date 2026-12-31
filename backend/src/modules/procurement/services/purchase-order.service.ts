import { Injectable, NotFoundException, BadRequestException, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { announceEvent } from '../../../common/events/announce';
import { WorkflowEventType } from '../../workflow/events/event-types';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PurchaseOrder, POStatus, POType } from '../entities/purchase-order.entity';
import { PurchaseOrderItem, POItemStatus } from '../entities/purchase-order-item.entity';
import { CreatePurchaseOrderDto, UpdatePurchaseOrderDto, PurchaseOrderResponseDto } from '../dto';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { ConvertRequisitionToPoDto } from '../dto/purchase-requisition-actions.dto';
import { PurchaseRequisition, PRStatus } from '../entities/purchase-requisition.entity';
import { commitBudget, releaseBudget } from './budget-commitment';

const num = (v: unknown): number => Number(v) || 0;
const round2 = (v: number): number => Math.round(v * 100) / 100;

/** The discount on the whole order, never more than the lines come to. */
export function orderDiscount(
  o: { discountPercentage?: number; discountAmount?: number },
  subtotal: number,
): number {
  const pct = num(o.discountPercentage);
  return round2(Math.min(subtotal, pct > 0 ? (subtotal * pct) / 100 : num(o.discountAmount)));
}

/** Who is acting: the signed-in user, falling back to what the caller passed. */
function actor(fallbackId?: string, fallbackName?: string): { id: string; name: string } {
  const ctx = TenantContext.current();
  const id = ctx?.userId || fallbackId || '';
  return { id, name: ctx?.username || fallbackName || id };
}

@Injectable()
export class PurchaseOrderService {
  constructor(
    @InjectRepository(PurchaseOrder)
    private readonly poRepository: Repository<PurchaseOrder>,
    @InjectRepository(PurchaseOrderItem)
    private readonly poItemRepository: Repository<PurchaseOrderItem>,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  /**
   * Raises a purchase order event (for its listeners, the live feed and
   * notification rules) with the order and its lines as they now stand.
   * Never fails the action that raised it.
   */
  private async announcePO(type: WorkflowEventType, poId: string): Promise<void> {
    if (!this.events) return;
    try {
      const po = await this.poRepository.findOne({ where: { id: poId } });
      if (!po) return;
      const lines = await this.poItemRepository.find({
        where: { purchaseOrderId: poId },
        order: { lineNumber: 'ASC' },
      });
      announceEvent(
        this.events,
        type,
        {
          purchaseOrderId: po.id,
          poNumber: po.poNumber,
          vendorId: po.vendorId,
          vendorName: po.vendorName,
          totalAmount: num(po.totalAmount),
          currency: po.currency,
          department: po.department,
          items: lines.map((l) => ({
            itemId: l.itemId,
            itemCode: l.itemCode,
            itemName: l.itemName,
            quantity: num(l.orderedQuantity),
            unit: l.uom,
            unitPrice: num(l.unitPrice),
            expectedDate: l.requiredDate ?? undefined,
          })),
          expectedDeliveryDate: po.deliveryDate,
          status: po.status,
        },
        po.companyId,
      );
    } catch {
      // an event is a side effect; the order is already saved
    }
  }

  async create(createDto: CreatePurchaseOrderDto): Promise<PurchaseOrderResponseDto> {
    const poNumber = await this.generatePONumber();

    // Calculate financial details
    const subtotal = createDto.items.reduce((sum, item) => {
      const lineTotal = item.orderedQuantity * item.unitPrice;
      const discount = (lineTotal * (item.discountPercentage || 0)) / 100;
      return sum + (lineTotal - discount);
    }, 0);

    const taxAmount = createDto.items.reduce((sum, item) => {
      const lineTotal = item.orderedQuantity * item.unitPrice;
      const discount = (lineTotal * (item.discountPercentage || 0)) / 100;
      const netAmount = lineTotal - discount;
      return sum + (netAmount * (item.taxRate || 0)) / 100;
    }, 0);

    const discountAmount = orderDiscount(createDto, subtotal);
    const totalAmount = subtotal - discountAmount + taxAmount;

    const me = actor(createDto.buyerId, createDto.buyerName);
    // Lines are saved below, priced; keep the raw DTO lines off the cascade.
    const { items: _lines, formDetails, ...header } = createDto;
    const po = this.poRepository.create({
      ...header,
      poDate: createDto.poDate ? new Date(createDto.poDate) : new Date(),
      deliveryDate: new Date(createDto.deliveryDate),
      poType: createDto.poType ?? POType.STANDARD,
      deliveryAddress: createDto.deliveryAddress || 'Main warehouse',
      buyerId: createDto.buyerId || me.id || 'system',
      buyerName: createDto.buyerName || me.name || 'System',
      poNumber,
      subtotal,
      discountAmount,
      taxAmount,
      totalAmount,
      balanceAmount: totalAmount,
      customFields: formDetails ? { formDetails } : undefined,
      status: POStatus.DRAFT,
      createdBy: actor().id || undefined,
    });

    const savedPO = await this.poRepository.save(po);

    // Create PO items
    const poItems = createDto.items.map((item, index) => {
      const lineTotal = item.orderedQuantity * item.unitPrice;
      const discountAmount = (lineTotal * (item.discountPercentage || 0)) / 100;
      const netUnitPrice = item.unitPrice - discountAmount / item.orderedQuantity;
      const netLineTotal = lineTotal - discountAmount;
      const itemTaxAmount = (netLineTotal * (item.taxRate || 0)) / 100;

      return this.poItemRepository.create({
        purchaseOrderId: savedPO.id,
        lineNumber: item.lineNumber,
        itemId: item.itemId,
        itemCode: item.itemCode,
        itemName: item.itemName,
        description: item.description,
        uom: item.uom,
        orderedQuantity: item.orderedQuantity,
        pendingQuantity: item.orderedQuantity,
        unitPrice: item.unitPrice,
        discountPercentage: item.discountPercentage || 0,
        discountAmount: discountAmount,
        netUnitPrice: netUnitPrice,
        lineTotal: netLineTotal,
        taxCode: item.taxCode,
        taxRate: item.taxRate || 0,
        taxAmount: itemTaxAmount,
        totalAmount: netLineTotal + itemTaxAmount,
        requiredDate: item.requiredDate ? new Date(item.requiredDate) : undefined,
        accountCode: item.accountCode,
        status: POItemStatus.PENDING,
      });
    });

    await this.poItemRepository.save(poItems);
    await this.announcePO(WorkflowEventType.PURCHASE_ORDER_CREATED, savedPO.id);

    return this.mapToResponse(savedPO);
  }

  async findAll(filters?: any): Promise<PurchaseOrderResponseDto[]> {
    const query = this.poRepository.createQueryBuilder('po').leftJoinAndSelect('po.items', 'items');

    if (filters?.status) {
      query.andWhere('po.status = :status', { status: filters.status });
    }

    if (filters?.vendorId) {
      query.andWhere('po.vendorId = :vendorId', { vendorId: filters.vendorId });
    }

    if (filters?.buyerId) {
      query.andWhere('po.buyerId = :buyerId', { buyerId: filters.buyerId });
    }

    if (filters?.prId) {
      query.andWhere('po.prId = :prId', { prId: filters.prId });
    }

    if (filters?.search) {
      query.andWhere('(po.poNumber ILIKE :q OR po.vendorName ILIKE :q OR po.prNumber ILIKE :q)', {
        q: `%${filters.search}%`,
      });
    }

    query.orderBy('po.createdAt', 'DESC');
    const pos = await query.getMany();
    return pos.map((po) => this.mapToResponse(po));
  }

  async findOne(id: string): Promise<PurchaseOrderResponseDto> {
    const po = await this.poRepository.findOne({
      where: { id },
      relations: ['items'],
    });

    if (!po) {
      throw new NotFoundException(`Purchase Order with ID ${id} not found`);
    }

    return this.mapToResponse(po);
  }

  async update(id: string, updateDto: UpdatePurchaseOrderDto): Promise<PurchaseOrderResponseDto> {
    const po = await this.poRepository.findOne({ where: { id } });
    if (!po) {
      throw new NotFoundException(`Purchase Order with ID ${id} not found`);
    }

    if (po.status !== POStatus.DRAFT && po.status !== POStatus.REJECTED) {
      throw new BadRequestException('Only draft or rejected POs can be updated');
    }

    const { items, formDetails, ...header } = updateDto;
    Object.assign(po, header);
    if (formDetails) {
      const kept = po.customFields?.formDetails ?? {};
      po.customFields = { ...(po.customFields ?? {}), formDetails: { ...kept, ...formDetails } };
    }
    // An amount in place of a percent leaves the old percent behind.
    if (header.discountAmount !== undefined && header.discountPercentage === undefined)
      po.discountPercentage = 0;
    // 0% on its own takes the discount away; the amount worked out before must not stay.
    if (header.discountAmount === undefined && header.discountPercentage === 0)
      po.discountAmount = 0;
    const setTotals = () => {
      po.discountAmount = orderDiscount(po, num(po.subtotal));
      po.totalAmount = round2(num(po.subtotal) - po.discountAmount + num(po.taxAmount));
      po.balanceAmount = po.totalAmount;
    };
    if (po.status === POStatus.REJECTED) {
      // Editing a rejected PO reopens it as a draft to resubmit.
      po.status = POStatus.DRAFT;
    }
    po.updatedBy = actor().id || po.updatedBy;

    if (items) {
      const lines = items.map((item) => this.priceLine(item));
      po.subtotal = round2(lines.reduce((sum, l) => sum + l.lineTotal, 0));
      po.taxAmount = round2(lines.reduce((sum, l) => sum + l.taxAmount, 0));
      setTotals();
      const saved = await this.poRepository.manager.transaction(async (m) => {
        await m.getRepository(PurchaseOrderItem).delete({ purchaseOrderId: po.id });
        const savedPO = await m.getRepository(PurchaseOrder).save(po);
        await m
          .getRepository(PurchaseOrderItem)
          .save(
            lines.map((l) =>
              m.getRepository(PurchaseOrderItem).create({ ...l, purchaseOrderId: po.id }),
            ),
          );
        return savedPO;
      });
      return this.findOne(saved.id);
    }

    if (header.discountAmount !== undefined || header.discountPercentage !== undefined) setTotals();
    const updatedPO = await this.poRepository.save(po);
    return this.mapToResponse(updatedPO);
  }

  async remove(id: string): Promise<void> {
    const po = await this.poRepository.findOne({ where: { id } });
    if (!po) {
      throw new NotFoundException(`Purchase Order with ID ${id} not found`);
    }

    if (po.status !== POStatus.DRAFT) {
      throw new BadRequestException('Only draft POs can be deleted');
    }

    await this.poRepository.remove(po);
  }

  private async load(id: string): Promise<PurchaseOrder> {
    const po = await this.poRepository.findOne({ where: { id } });
    if (!po) {
      throw new NotFoundException(`Purchase Order with ID ${id} not found`);
    }
    return po;
  }

  private assertStatus(po: PurchaseOrder, allowed: POStatus[], action: string): void {
    if (!allowed.includes(po.status)) {
      throw new BadRequestException(`A PO that is ${po.status} cannot be ${action}`);
    }
  }

  async submit(id: string): Promise<PurchaseOrderResponseDto> {
    const po = await this.load(id);
    this.assertStatus(po, [POStatus.DRAFT, POStatus.REJECTED], 'submitted');
    if (num(po.totalAmount) <= 0) {
      throw new BadRequestException('A PO needs at least one priced line before it is submitted');
    }

    po.status = POStatus.SUBMITTED;
    po.infoRequested = false;
    po.updatedBy = actor().id || po.updatedBy;
    const updatedPO = await this.poRepository.save(po);
    return this.mapToResponse(updatedPO);
  }

  /**
   * Approve a submitted PO. The order is checked against its department's
   * budget and committed there in the same transaction (budget-commitment.ts).
   */
  async approve(
    id: string,
    approverData: { approvedBy?: string; approverName?: string; notes?: string } = {},
  ): Promise<PurchaseOrderResponseDto> {
    const saved = await this.poRepository.manager.transaction(async (m) => {
      const repo = m.getRepository(PurchaseOrder);
      const po = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!po) {
        throw new NotFoundException(`Purchase Order with ID ${id} not found`);
      }
      this.assertStatus(po, [POStatus.SUBMITTED], 'approved');
      if (po.infoRequested) {
        throw new BadRequestException(
          'Information was requested on this PO; it must be resubmitted first',
        );
      }

      assertNotOwnRecord(po as unknown as Record<string, unknown>);
      const commitment = await commitBudget(m, po.companyId, po.department, num(po.totalAmount));
      const me = actor(approverData.approvedBy, approverData.approverName);
      po.status = POStatus.APPROVED;
      po.isApproved = true;
      po.approvedBy = me.id;
      po.approverName = me.name;
      po.approvedAt = new Date();
      po.approvalNotes = approverData.notes ?? '';
      po.customFields = { ...(po.customFields ?? {}), budgetCommitment: commitment };
      return repo.save(po);
    });
    return this.mapToResponse(saved);
  }

  async reject(id: string, reason: string): Promise<PurchaseOrderResponseDto> {
    const po = await this.load(id);
    this.assertStatus(po, [POStatus.SUBMITTED], 'rejected');
    if (!reason) {
      throw new BadRequestException('A rejection reason is required');
    }
    po.status = POStatus.REJECTED;
    po.rejectedBy = actor().id;
    po.rejectedAt = new Date();
    po.rejectionReason = reason;
    return this.mapToResponse(await this.poRepository.save(po));
  }

  /**
   * Record that an approved PO was issued to the vendor. Moves it to
   * In Progress (open for receipt). Sending the document itself (email or
   * portal) is up to the buyer; this records when and to whom.
   */
  async send(
    id: string,
    data: { sentTo?: string; notes?: string } = {},
  ): Promise<PurchaseOrderResponseDto> {
    const po = await this.load(id);
    this.assertStatus(po, [POStatus.APPROVED], 'sent to the vendor');
    po.status = POStatus.IN_PROGRESS;
    po.customFields = {
      ...(po.customFields ?? {}),
      sentAt: new Date().toISOString(),
      sentBy: actor().id,
      sentTo: data.sentTo || po.vendorEmail || po.vendorName,
      sendNotes: data.notes,
    };
    const saved = await this.poRepository.save(po);
    await this.announcePO(WorkflowEventType.PURCHASE_ORDER_SENT, saved.id);
    return this.mapToResponse(saved);
  }

  async delegate(
    id: string,
    delegateData: { delegatedTo: string; delegatedBy?: string; notes?: string },
  ): Promise<PurchaseOrderResponseDto> {
    const po = await this.load(id);

    if (!delegateData?.delegatedTo) {
      throw new BadRequestException('delegatedTo is required');
    }
    this.assertStatus(po, [POStatus.SUBMITTED], 'delegated');

    po.delegatedTo = delegateData.delegatedTo;
    po.delegatedBy = delegateData.delegatedBy || actor().id;
    po.delegatedAt = new Date();
    po.delegationNotes = delegateData.notes || '';

    const updatedPO = await this.poRepository.save(po);
    return this.mapToResponse(updatedPO);
  }

  async requestInfo(
    id: string,
    infoData: { message: string; requestedBy?: string },
  ): Promise<PurchaseOrderResponseDto> {
    const po = await this.load(id);

    if (!infoData?.message) {
      throw new BadRequestException('message is required');
    }
    this.assertStatus(po, [POStatus.SUBMITTED], 'returned for information');

    po.infoRequested = true;
    po.infoRequestedBy = infoData.requestedBy || actor().id;
    po.infoRequestMessage = infoData.message;
    po.infoRequestedAt = new Date();

    const updatedPO = await this.poRepository.save(po);
    return this.mapToResponse(updatedPO);
  }

  /**
   * Raise a draft PO from an approved requisition: its lines become the PO
   * lines, priced at the requisition's estimates, and the requisition is
   * marked ordered with a link to the PO. One transaction.
   */
  async createFromRequisition(
    prId: string,
    dto: ConvertRequisitionToPoDto,
  ): Promise<{ poId: string; poNumber: string }> {
    const created = await this.poRepository.manager.transaction(async (m) => {
      const prRepo = m.getRepository(PurchaseRequisition);
      const pr = await prRepo.findOne({ where: { id: prId }, lock: { mode: 'pessimistic_write' } });
      if (!pr) {
        throw new NotFoundException(`Purchase Requisition with ID ${prId} not found`);
      }
      if (pr.status !== PRStatus.APPROVED) {
        throw new BadRequestException('Only approved PRs can be converted to PO');
      }
      if (!pr.items?.length) {
        throw new BadRequestException('The requisition has no items');
      }

      const lines = pr.items.map((it, i) =>
        this.priceLine({
          lineNumber: it.lineNumber || i + 1,
          itemId: it.itemId,
          itemCode: it.itemCode,
          itemName: it.itemName,
          description: it.description,
          uom: it.uom,
          orderedQuantity: num(it.quantity),
          unitPrice: num(it.estimatedUnitPrice),
          taxRate: dto.taxRate ?? 0,
          requiredDate: it.requiredDate ? String(it.requiredDate) : undefined,
          accountCode: it.accountCode,
        }),
      );
      const subtotal = round2(lines.reduce((sum, l) => sum + l.lineTotal, 0));
      const taxAmount = round2(lines.reduce((sum, l) => sum + l.taxAmount, 0));
      const totalAmount = round2(subtotal + taxAmount);
      const me = actor();

      const poRepo = m.getRepository(PurchaseOrder);
      const poNumber = await this.generatePONumber(poRepo);
      const po = await poRepo.save(
        poRepo.create({
          poNumber,
          poDate: new Date(),
          deliveryDate: dto.deliveryDate ? new Date(dto.deliveryDate) : pr.requiredByDate,
          status: POStatus.DRAFT,
          prId: pr.id,
          prNumber: pr.prNumber,
          vendorId: dto.vendorId,
          vendorName: dto.vendorName,
          deliveryAddress: dto.deliveryAddress || 'Main warehouse',
          paymentTerms: dto.paymentTerms,
          deliveryTerms: dto.deliveryTerms,
          buyerId: me.id || 'system',
          buyerName: me.name || 'System',
          department: pr.department,
          costCenter: pr.costCenter,
          project: pr.project,
          subtotal,
          taxAmount,
          totalAmount,
          balanceAmount: totalAmount,
          notes: dto.notes,
          createdBy: me.id || undefined,
        }),
      );
      const itemRepo = m.getRepository(PurchaseOrderItem);
      await itemRepo.save(lines.map((l) => itemRepo.create({ ...l, purchaseOrderId: po.id })));

      pr.purchaseOrders = [
        ...(pr.purchaseOrders ?? []),
        { poId: po.id, poNumber, createdAt: new Date() },
      ];
      pr.status = PRStatus.FULLY_ORDERED;
      await prRepo.save(pr);
      return { poId: po.id, poNumber };
    });
    await this.announcePO(WorkflowEventType.PURCHASE_ORDER_CREATED, created.poId);
    return created;
  }

  private priceLine(item: {
    lineNumber: number;
    itemId: string;
    itemCode?: string;
    itemName: string;
    description?: string;
    uom?: string;
    orderedQuantity: number;
    unitPrice: number;
    discountPercentage?: number;
    taxCode?: string;
    taxRate?: number;
    requiredDate?: string;
    accountCode?: string;
  }) {
    const qty = num(item.orderedQuantity);
    const price = num(item.unitPrice);
    const gross = qty * price;
    const discountAmount = round2((gross * num(item.discountPercentage)) / 100);
    const lineTotal = round2(gross - discountAmount);
    const taxAmount = round2((lineTotal * num(item.taxRate)) / 100);
    return {
      lineNumber: item.lineNumber,
      itemId: item.itemId,
      itemCode: item.itemCode,
      itemName: item.itemName,
      description: item.description,
      uom: item.uom,
      orderedQuantity: qty,
      pendingQuantity: qty,
      unitPrice: price,
      discountPercentage: num(item.discountPercentage),
      discountAmount,
      netUnitPrice: qty > 0 ? round2(price - discountAmount / qty) : price,
      lineTotal,
      taxCode: item.taxCode,
      taxRate: num(item.taxRate),
      taxAmount,
      totalAmount: round2(lineTotal + taxAmount),
      requiredDate: item.requiredDate ? new Date(item.requiredDate) : undefined,
      accountCode: item.accountCode,
      status: POItemStatus.PENDING,
    };
  }

  async bulkImport(
    rows: any[],
    meta?: {
      vendorId?: string;
      vendorName?: string;
      deliveryDate?: string;
      buyerId?: string;
      buyerName?: string;
      deliveryAddress?: string;
    },
  ): Promise<PurchaseOrderResponseDto> {
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new BadRequestException('rows must be a non-empty array of line items');
    }

    const poNumber = await this.generatePONumber();

    const normalized = rows.map((r, index) => {
      const orderedQuantity = Number(r.orderedQuantity ?? r.quantity ?? 0);
      const unitPrice = Number(r.unitPrice ?? r.price ?? 0);
      const discountPercentage = Number(r.discountPercentage ?? r.discount ?? 0);
      const taxRate = Number(r.taxRate ?? r.tax ?? 0);
      const lineTotal = orderedQuantity * unitPrice;
      const discountAmount = (lineTotal * discountPercentage) / 100;
      const netLineTotal = lineTotal - discountAmount;
      const itemTaxAmount = (netLineTotal * taxRate) / 100;
      return {
        lineNumber: Number(r.lineNumber ?? index + 1),
        itemId: String(r.itemId ?? r.itemCode ?? r.description ?? ''),
        itemCode: r.itemCode ?? null,
        itemName: r.itemName ?? r.description ?? '',
        description: r.description ?? null,
        uom: r.uom ?? r.unit ?? null,
        orderedQuantity,
        unitPrice,
        discountPercentage,
        discountAmount,
        netUnitPrice:
          orderedQuantity > 0 ? unitPrice - discountAmount / orderedQuantity : unitPrice,
        lineTotal: netLineTotal,
        taxCode: r.taxCode ?? null,
        taxRate,
        taxAmount: itemTaxAmount,
        totalAmount: netLineTotal + itemTaxAmount,
        accountCode: r.accountCode ?? null,
        requiredDate: r.requiredDate ? new Date(r.requiredDate) : undefined,
      };
    });

    const subtotal = normalized.reduce((sum, i) => sum + i.lineTotal, 0);
    const taxAmount = normalized.reduce((sum, i) => sum + i.taxAmount, 0);
    const totalAmount = subtotal + taxAmount;

    const po = this.poRepository.create({
      poNumber,
      poDate: new Date(),
      deliveryDate: meta?.deliveryDate ? new Date(meta.deliveryDate) : new Date(),
      status: POStatus.DRAFT,
      vendorId: meta?.vendorId || 'IMPORTED',
      vendorName: meta?.vendorName || 'Imported Vendor',
      deliveryAddress: meta?.deliveryAddress || 'N/A',
      buyerId: meta?.buyerId || 'IMPORT',
      buyerName: meta?.buyerName || 'Bulk Import',
      subtotal,
      taxAmount,
      totalAmount,
      balanceAmount: totalAmount,
    });

    const savedPO = await this.poRepository.save(po);

    const poItems = normalized.map((item) =>
      this.poItemRepository.create({
        purchaseOrderId: savedPO.id,
        lineNumber: item.lineNumber,
        itemId: item.itemId,
        itemCode: item.itemCode,
        itemName: item.itemName,
        description: item.description,
        uom: item.uom,
        orderedQuantity: item.orderedQuantity,
        pendingQuantity: item.orderedQuantity,
        unitPrice: item.unitPrice,
        discountPercentage: item.discountPercentage,
        discountAmount: item.discountAmount,
        netUnitPrice: item.netUnitPrice,
        lineTotal: item.lineTotal,
        taxCode: item.taxCode,
        taxRate: item.taxRate,
        taxAmount: item.taxAmount,
        totalAmount: item.totalAmount,
        requiredDate: item.requiredDate,
        accountCode: item.accountCode,
        status: POItemStatus.PENDING,
      }),
    );

    await this.poItemRepository.save(poItems);

    return this.mapToResponse(savedPO);
  }

  /**
   * Close an order that is done with: what was received counts as spent
   * against the budget and the rest of the commitment is released.
   */
  async close(id: string): Promise<PurchaseOrderResponseDto> {
    const saved = await this.poRepository.manager.transaction(async (m) => {
      const repo = m.getRepository(PurchaseOrder);
      const po = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!po) {
        throw new NotFoundException(`Purchase Order with ID ${id} not found`);
      }
      this.assertStatus(
        po,
        [
          POStatus.APPROVED,
          POStatus.IN_PROGRESS,
          POStatus.PARTIALLY_RECEIVED,
          POStatus.FULLY_RECEIVED,
        ],
        'closed',
      );
      await releaseBudget(m, po.customFields?.budgetCommitment, num(po.receivedAmount));
      po.status = POStatus.CLOSED;
      po.customFields = {
        ...(po.customFields ?? {}),
        budgetCommitment: null,
        closedAt: new Date().toISOString(),
        closedBy: actor().id,
      };
      return repo.save(po);
    });
    return this.mapToResponse(saved);
  }

  /** Cancel an order nothing has been received against; releases its budget. */
  async cancel(id: string, reason: string): Promise<PurchaseOrderResponseDto> {
    const saved = await this.poRepository.manager.transaction(async (m) => {
      const repo = m.getRepository(PurchaseOrder);
      const po = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!po) {
        throw new NotFoundException(`Purchase Order with ID ${id} not found`);
      }
      this.assertStatus(
        po,
        [
          POStatus.DRAFT,
          POStatus.SUBMITTED,
          POStatus.REJECTED,
          POStatus.APPROVED,
          POStatus.IN_PROGRESS,
        ],
        'cancelled',
      );
      if (num(po.receivedAmount) > 0) {
        throw new BadRequestException(
          'Goods were received against this PO; close it instead of cancelling',
        );
      }
      await releaseBudget(m, po.customFields?.budgetCommitment, 0);
      po.status = POStatus.CANCELLED;
      po.customFields = {
        ...(po.customFields ?? {}),
        budgetCommitment: null,
        cancelledAt: new Date().toISOString(),
        cancelledBy: actor().id,
        cancellationReason: reason || undefined,
      };
      return repo.save(po);
    });
    return this.mapToResponse(saved);
  }

  async getOutstandingOrders(): Promise<any[]> {
    const pos = await this.poRepository.find({
      where: [
        { status: POStatus.APPROVED },
        { status: POStatus.IN_PROGRESS },
        { status: POStatus.PARTIALLY_RECEIVED },
      ],
    });

    return pos.map((po) => ({
      id: po.id,
      poNumber: po.poNumber,
      poDate: po.poDate,
      vendorName: po.vendorName,
      totalAmount: po.totalAmount,
      receivedAmount: po.receivedAmount,
      balanceAmount: po.totalAmount - po.receivedAmount,
      status: po.status,
    }));
  }

  private async generatePONumber(
    repo: Repository<PurchaseOrder> = this.poRepository,
  ): Promise<string> {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return nextDocumentNumber(repo, 'poNumber', {
      format: (next) => {
        const sequence = String(next).padStart(5, '0');
        return `PO-${year}${month}-${sequence}`;
      },
    });
  }

  private mapToResponse(po: PurchaseOrder): PurchaseOrderResponseDto {
    return {
      id: po.id,
      poNumber: po.poNumber,
      poDate: po.poDate,
      deliveryDate: po.deliveryDate,
      status: po.status,
      poType: po.poType,
      vendorId: po.vendorId,
      vendorName: po.vendorName,
      prId: po.prId,
      prNumber: po.prNumber,
      department: po.department,
      approverName: po.approverName,
      approvalNotes: po.approvalNotes,
      rejectionReason: po.rejectionReason,
      rejectedAt: po.rejectedAt,
      infoRequested: po.infoRequested,
      infoRequestMessage: po.infoRequestMessage,
      delegatedTo: po.delegatedTo,
      balanceAmount: po.balanceAmount,
      budgetCommitment: po.customFields?.budgetCommitment ?? null,
      sentAt: po.customFields?.sentAt,
      sentTo: po.customFields?.sentTo,
      cancellationReason: po.customFields?.cancellationReason,
      items: po.items,
      itemCount: Array.isArray(po.items) ? po.items.length : 0,
      deliveryAddress: po.deliveryAddress,
      deliveryTerms: po.deliveryTerms,
      currency: po.currency,
      paymentTerms: po.paymentTerms,
      subtotal: po.subtotal,
      taxAmount: po.taxAmount,
      totalAmount: po.totalAmount,
      buyerId: po.buyerId,
      buyerName: po.buyerName,
      isApproved: po.isApproved,
      approvedBy: po.approvedBy,
      approvedAt: po.approvedAt,
      receivedAmount: po.receivedAmount,
      receivedPercentage: po.receivedPercentage,
      notes: po.notes,
      rfqNumber: po.rfqNumber,
      vendorAddress: po.vendorAddress,
      vendorContactPerson: po.vendorContactPerson,
      vendorPhone: po.vendorPhone,
      vendorEmail: po.vendorEmail,
      shippingMethod: po.shippingMethod,
      costCenter: po.costCenter,
      project: po.project,
      discountPercentage: po.discountPercentage,
      discountAmount: po.discountAmount,
      termsAndConditions: po.termsAndConditions,
      specialInstructions: po.specialInstructions,
      packingInstructions: po.packingInstructions,
      formDetails: po.customFields?.formDetails,
      createdBy: po.createdBy,
      createdAt: po.createdAt,
      updatedAt: po.updatedAt,
    };
  }
}
