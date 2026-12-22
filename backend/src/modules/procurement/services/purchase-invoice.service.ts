import { isUUID } from 'class-validator';
import { Vendor } from '../../core/entities/vendor.entity';
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { TransactionType } from '../../finance/entities/general-ledger.entity';
import { JournalEntry } from '../../finance/entities/journal-entry.entity';
import { LedgerPostingService, PostingLine } from '../../finance/posting/ledger-posting.service';
import { PostingKey } from '../../finance/posting/posting-keys';
import {
  InvoiceType,
  PurchaseInvoice,
  PurchaseInvoiceStatus,
  MatchingStatus,
} from '../entities/purchase-invoice.entity';
import { PurchaseOrderItem } from '../entities/purchase-order-item.entity';
import { GoodsReceipt, GRNStatus } from '../entities/goods-receipt.entity';
import { GoodsReceiptItem } from '../entities/goods-receipt-item.entity';
import {
  ApprovePurchaseInvoiceDto,
  CreatePurchaseInvoiceDto,
  UpdatePurchaseInvoiceDto,
  PurchaseInvoiceResponseDto,
} from '../dto';
import type { PurchaseInvoiceLineDto } from '../dto/create-purchase-invoice.dto';
import { nextDocumentNumber } from '../../../common/numbering';

/** Statuses an invoice waits in for an approver. */
const AWAITING_APPROVAL = [
  PurchaseInvoiceStatus.SUBMITTED,
  PurchaseInvoiceStatus.UNDER_VERIFICATION,
  PurchaseInvoiceStatus.MATCHED,
  PurchaseInvoiceStatus.MISMATCH,
];
/** Invoices that no longer claim quantity against the order. */
const NOT_CLAIMING = [
  PurchaseInvoiceStatus.DRAFT,
  PurchaseInvoiceStatus.REJECTED,
  PurchaseInvoiceStatus.CANCELLED,
];
/** Receipts whose accepted quantity can be invoiced. */
const INSPECTED = [
  GRNStatus.QUALITY_CHECK_PASSED,
  GRNStatus.PARTIALLY_ACCEPTED,
  GRNStatus.ACCEPTED,
  GRNStatus.POSTED,
];
const EDITABLE = [PurchaseInvoiceStatus.DRAFT, PurchaseInvoiceStatus.REJECTED];
const n = (v: unknown) => Number(v ?? 0) || 0;
const r4 = (v: number) => Math.round(v * 10000) / 10000;

/**
 * Tolerances for matching an invoice to its order and receipts, in percent.
 * Billing more than received, or above the order price by more than this,
 * stops the invoice as a mismatch; billing less is always accepted.
 */
export function matchTolerances(env: NodeJS.ProcessEnv = process.env) {
  const pctOf = (v: string | undefined, d: number) => {
    const x = Number(v);
    return Number.isFinite(x) && x >= 0 ? x : d;
  };
  return {
    pricePct: pctOf(env.PURCHASE_MATCH_PRICE_TOLERANCE_PCT, 2),
    quantityPct: pctOf(env.PURCHASE_MATCH_QTY_TOLERANCE_PCT, 0),
  };
}

type MatchDetail = NonNullable<PurchaseInvoice['matchingDetails']>[number];
type MatchException = NonNullable<PurchaseInvoice['matchingExceptions']>[number];

@Injectable()
export class PurchaseInvoiceService {
  constructor(
    @InjectRepository(PurchaseInvoice)
    private readonly invoiceRepository: Repository<PurchaseInvoice>,
    private readonly dataSource: DataSource,
    private readonly ledger: LedgerPostingService,
  ) {}

  async create(createDto: CreatePurchaseInvoiceDto): Promise<PurchaseInvoiceResponseDto> {
    const internalInvoiceNumber = await this.generateInvoiceNumber();
    const items = await this.buildLines(createDto.items, createDto.purchaseOrderId);
    const totals = this.totalsOf(items);

    const vendor = isUUID(createDto.vendorId)
      ? await this.dataSource.getRepository(Vendor).findOne({ where: { id: createDto.vendorId } })
      : null;
    if (!vendor) throw new BadRequestException('Choose a vendor from the vendor master');

    const invoice = this.invoiceRepository.create({
      ...createDto,
      vendorCode: vendor.vendorCode,
      vendorName: createDto.vendorName || vendor.vendorName,
      items,
      internalInvoiceNumber,
      ...totals,
      balanceAmount: totals.totalAmount,
      status: PurchaseInvoiceStatus.DRAFT,
      matchingStatus: MatchingStatus.NOT_MATCHED,
      createdBy: this.actor().id,
    });

    const saved = await this.invoiceRepository.save(invoice);
    return this.mapToResponse(saved);
  }

  /**
   * Normalises billed lines: quantity (or its older alias), discount and tax
   * give the line total, tax and total; a line that names a purchase order
   * line (or an item on the order) takes its item details and tax rate.
   */
  private async buildLines(
    lines: PurchaseInvoiceLineDto[],
    purchaseOrderId?: string,
  ): Promise<PurchaseInvoice['items']> {
    const poItems = purchaseOrderId
      ? await this.dataSource.getRepository(PurchaseOrderItem).find({ where: { purchaseOrderId } })
      : [];
    return lines.map((l, idx) => {
      const po =
        poItems.find((p) => l.poItemId && p.id === l.poItemId) ??
        poItems.find((p) => l.itemId && p.itemId === l.itemId) ??
        poItems.find((p) => l.itemCode && p.itemCode === l.itemCode);
      if (l.poItemId && !po) {
        throw new BadRequestException(`Line ${idx + 1}: not a line of the purchase order`);
      }
      const qty = n(l.invoicedQuantity ?? l.quantity);
      if (qty <= 0) {
        throw new BadRequestException(
          `Line ${idx + 1}: the billed quantity must be greater than zero`,
        );
      }
      const price = n(l.unitPrice);
      const discPct = n(l.discountPercentage);
      const gross = qty * price;
      const discountAmount = r4((gross * discPct) / 100);
      const lineTotal = r4(gross - discountAmount);
      const taxRate = l.taxRate ?? (po ? n(po.taxRate) : 0);
      const taxAmount =
        l.taxAmount !== undefined ? r4(n(l.taxAmount)) : r4((lineTotal * taxRate) / 100);
      return {
        lineNumber: idx + 1,
        poItemId: po?.id ?? l.poItemId,
        grnItemId: l.grnItemId,
        itemId: l.itemId ?? po?.itemId ?? '',
        itemCode: l.itemCode ?? po?.itemCode ?? '',
        itemName: l.itemName ?? po?.itemName ?? l.description ?? '',
        description: l.description ?? po?.description ?? l.itemName ?? '',
        uom: l.uom ?? po?.uom ?? '',
        invoicedQuantity: qty,
        orderedQuantity: po ? n(po.orderedQuantity) : undefined,
        unitPrice: price,
        discountPercentage: discPct,
        discountAmount,
        netUnitPrice: r4(price * (1 - discPct / 100)),
        taxCode: l.taxCode ?? '',
        taxRate,
        taxAmount,
        lineTotal,
        totalAmount: r4(lineTotal + taxAmount),
        accountCode: l.accountCode ?? '',
        costCenter: l.costCenter,
        project: l.project,
      };
    });
  }

  private totalsOf(items: PurchaseInvoice['items']) {
    const subtotal = r4(items.reduce((sum, i) => sum + n(i.lineTotal), 0));
    const discountAmount = r4(items.reduce((sum, i) => sum + n(i.discountAmount), 0));
    const totalTaxAmount = r4(items.reduce((sum, i) => sum + n(i.taxAmount), 0));
    return {
      subtotal,
      discountAmount,
      taxableAmount: subtotal,
      totalTaxAmount,
      totalAmount: r4(subtotal + totalTaxAmount),
    };
  }

  async findAll(filters?: any): Promise<PurchaseInvoiceResponseDto[]> {
    const query = this.invoiceRepository.createQueryBuilder('invoice');

    if (filters?.status) {
      query.andWhere('invoice.status = :status', { status: filters.status });
    }

    if (filters?.vendorId) {
      query.andWhere('invoice.vendorId = :vendorId', { vendorId: filters.vendorId });
    }

    query.orderBy('invoice.createdAt', 'DESC');
    const invoices = await query.getMany();
    return invoices.map((inv) => this.mapToResponse(inv));
  }

  async findOne(id: string): Promise<PurchaseInvoiceResponseDto> {
    const invoice = await this.invoiceRepository.findOne({ where: { id } });
    if (!invoice) {
      throw new NotFoundException(`Purchase Invoice with ID ${id} not found`);
    }
    return this.mapToResponse(invoice);
  }

  async update(
    id: string,
    updateDto: UpdatePurchaseInvoiceDto,
  ): Promise<PurchaseInvoiceResponseDto> {
    const invoice = await this.invoiceRepository.findOne({ where: { id } });
    if (!invoice) {
      throw new NotFoundException(`Purchase Invoice with ID ${id} not found`);
    }
    if (!EDITABLE.includes(invoice.status)) {
      throw new BadRequestException(`A ${invoice.status.toLowerCase()} invoice cannot be edited`);
    }
    const {
      status: _s,
      isApproved: _a,
      approvedBy: _b,
      isPostedToAccounting: _p,
      createdBy: _c,
      ...changes
    } = updateDto as any;
    const { items: lines, ...header } = changes as UpdatePurchaseInvoiceDto;
    Object.assign(invoice, header);
    if (Array.isArray(lines)) {
      invoice.items = await this.buildLines(lines, invoice.purchaseOrderId);
      Object.assign(invoice, this.totalsOf(invoice.items));
      invoice.balanceAmount = r4(invoice.totalAmount - n(invoice.paidAmount));
    }
    // An edited invoice goes back through matching and approval.
    invoice.status = PurchaseInvoiceStatus.DRAFT;
    invoice.matchingStatus = MatchingStatus.NOT_MATCHED;
    invoice.isMatched = false;
    const updated = await this.invoiceRepository.save(invoice);
    return this.mapToResponse(updated);
  }

  async remove(id: string): Promise<void> {
    const invoice = await this.invoiceRepository.findOne({ where: { id } });
    if (!invoice) {
      throw new NotFoundException(`Purchase Invoice with ID ${id} not found`);
    }
    if (invoice.status !== PurchaseInvoiceStatus.DRAFT) {
      throw new BadRequestException(
        'Only a draft invoice can be deleted; reject or cancel it instead',
      );
    }
    await this.invoiceRepository.delete(id);
  }

  /** Sends a draft (or rejected and corrected) invoice for approval, matching it first. */
  async submit(id: string): Promise<any> {
    return this.dataSource.transaction(async (manager) => {
      const invoice = await this.lockInvoice(manager, id);
      if (!EDITABLE.includes(invoice.status)) {
        throw new BadRequestException(
          `A ${invoice.status.toLowerCase()} invoice cannot be submitted`,
        );
      }
      return this.applyMatch(manager, invoice);
    });
  }

  /**
   * Matches the invoice to its purchase order (2-way) and, where goods were
   * received, to the accepted receipt quantity (3-way), net of what other
   * invoices already claimed. Records per-line variances and exceptions.
   */
  async performThreeWayMatching(id: string): Promise<any> {
    return this.dataSource.transaction(async (manager) => {
      const invoice = await this.lockInvoice(manager, id);
      if (!EDITABLE.includes(invoice.status) && !AWAITING_APPROVAL.includes(invoice.status)) {
        throw new BadRequestException(
          `A ${invoice.status.toLowerCase()} invoice is not matched again`,
        );
      }
      return this.applyMatch(manager, invoice);
    });
  }

  async approve(
    id: string,
    dto: ApprovePurchaseInvoiceDto = {},
  ): Promise<PurchaseInvoiceResponseDto> {
    const actor = this.actor();
    await this.dataSource.transaction(async (manager) => {
      const invoice = await this.lockInvoice(manager, id);
      if (!AWAITING_APPROVAL.includes(invoice.status)) {
        throw new BadRequestException(
          invoice.status === PurchaseInvoiceStatus.DRAFT
            ? 'Submit the invoice for approval first'
            : `A ${invoice.status.toLowerCase()} invoice cannot be approved`,
        );
      }
      const notes = dto.notes?.trim();
      if (invoice.status !== PurchaseInvoiceStatus.MATCHED && !notes) {
        throw new BadRequestException(
          'This invoice did not match its order and receipts; give a reason to approve it anyway',
        );
      }
      invoice.status = PurchaseInvoiceStatus.APPROVED;
      invoice.isApproved = true;
      invoice.approvedBy = actor.id;
      invoice.approverName = actor.name;
      invoice.approvedAt = new Date();
      invoice.approvalNotes = notes ?? (null as any);
      await manager.save(invoice);
    });
    return this.findOne(id);
  }

  async reject(id: string, reason: string): Promise<PurchaseInvoiceResponseDto> {
    const why = reason?.trim();
    if (!why) {
      throw new BadRequestException('Give the reason for rejecting the invoice');
    }
    const actor = this.actor();
    await this.dataSource.transaction(async (manager) => {
      const invoice = await this.lockInvoice(manager, id);
      if (!AWAITING_APPROVAL.includes(invoice.status)) {
        throw new BadRequestException(
          `A ${invoice.status.toLowerCase()} invoice cannot be rejected`,
        );
      }
      invoice.status = PurchaseInvoiceStatus.REJECTED;
      invoice.isApproved = false;
      invoice.rejectedBy = actor.id;
      invoice.rejectedAt = new Date();
      invoice.rejectionReason = why;
      await manager.save(invoice);
    });
    return this.findOne(id);
  }

  private actor() {
    const ctx = TenantContext.current();
    return { id: ctx?.userId ?? ctx?.username ?? 'system', name: ctx?.username ?? 'system' };
  }

  private async lockInvoice(manager: EntityManager, id: string): Promise<PurchaseInvoice> {
    const invoice = await manager.findOne(PurchaseInvoice, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!invoice) {
      throw new NotFoundException(`Purchase Invoice with ID ${id} not found`);
    }
    return invoice;
  }

  private async applyMatch(manager: EntityManager, invoice: PurchaseInvoice) {
    if (invoice.purchaseReturnId) {
      // A debit note for a purchase return is priced from the return itself:
      // there is no order quantity to match it against.
      invoice.matchingStatus = MatchingStatus.NOT_MATCHED;
      invoice.isMatched = true;
      invoice.matchedAt = new Date();
      invoice.matchedBy = this.actor().name;
      invoice.matchingDetails = [];
      invoice.matchingExceptions = [];
      invoice.status = PurchaseInvoiceStatus.MATCHED;
      const saved = await manager.save(invoice);
      return {
        invoice: this.mapToResponse(saved),
        matchingDetails: {
          matched: true,
          isMatched: true,
          matchingStatus: saved.matchingStatus,
          details: [],
          exceptions: [],
        },
      };
    }
    const result = await this.match(manager, invoice);
    invoice.matchingStatus = result.status;
    invoice.isMatched = result.matched;
    invoice.matchedAt = new Date();
    invoice.matchedBy = this.actor().name;
    invoice.matchingDetails = result.details;
    invoice.matchingExceptions = result.exceptions;
    invoice.status = !invoice.purchaseOrderId
      ? PurchaseInvoiceStatus.UNDER_VERIFICATION
      : result.matched
        ? PurchaseInvoiceStatus.MATCHED
        : PurchaseInvoiceStatus.MISMATCH;
    const saved = await manager.save(invoice);
    return {
      invoice: this.mapToResponse(saved),
      matchingDetails: { ...result, isMatched: result.matched, matchingStatus: result.status },
    };
  }

  async match(
    manager: EntityManager,
    invoice: PurchaseInvoice,
  ): Promise<{
    status: MatchingStatus;
    matched: boolean;
    details: MatchDetail[];
    exceptions: MatchException[];
  }> {
    const tol = matchTolerances();
    if (!invoice.purchaseOrderId) {
      return {
        status: MatchingStatus.NOT_MATCHED,
        matched: false,
        details: [],
        exceptions: [
          {
            type: 'NO_PURCHASE_ORDER',
            description: 'No purchase order: the approver confirms the charge',
            variance: 0,
            threshold: 0,
            isWithinTolerance: false,
            requiresApproval: true,
          },
        ],
      };
    }
    const poItems = await manager.find(PurchaseOrderItem, {
      where: { purchaseOrderId: invoice.purchaseOrderId },
    });
    const listed = (invoice.goodsReceipts ?? []).map((g) => g.grnId).filter(Boolean);
    const receipts = await manager.find(GoodsReceipt, {
      where: listed.length ? { id: In(listed) } : { purchaseOrderId: invoice.purchaseOrderId },
    });
    const inspected = receipts.filter((g) => INSPECTED.includes(g.status));
    const grnItems = receipts.length
      ? await manager.find(GoodsReceiptItem, {
          where: { goodsReceiptId: In(receipts.map((g) => g.id)) },
        })
      : [];
    const inspectedIds = new Set(inspected.map((g) => g.id));

    // Quantity other live invoices already claimed per order line.
    const others = (
      await manager.find(PurchaseInvoice, { where: { purchaseOrderId: invoice.purchaseOrderId } })
    ).filter((o) => o.id !== invoice.id && !NOT_CLAIMING.includes(o.status));

    const lineFor = (it: { poItemId?: string; itemId?: string; itemCode?: string }) =>
      poItems.find((p) => it.poItemId && p.id === it.poItemId) ??
      poItems.find((p) => it.itemId && p.itemId === it.itemId) ??
      poItems.find((p) => it.itemCode && p.itemCode === it.itemCode);
    const claimed = new Map<string, number>();
    for (const o of others) {
      for (const it of o.items ?? []) {
        const po = lineFor(it);
        if (po) claimed.set(po.id, n(claimed.get(po.id)) + n(it.invoicedQuantity));
      }
    }

    const details: MatchDetail[] = [];
    const exceptions: MatchException[] = [];
    let qtyProblem = false;
    let priceProblem = false;
    let threeWay = false;
    for (const it of invoice.items ?? []) {
      const po = lineFor(it);
      const invQty = n(it.invoicedQuantity);
      const invPrice = n(it.netUnitPrice) || n(it.unitPrice);
      if (!po) {
        qtyProblem = true;
        exceptions.push({
          type: 'NOT_ON_ORDER',
          description:
            `${it.itemCode || it.itemName}: not on purchase order ${invoice.purchaseOrderNumber ?? ''}`.trim(),
          variance: invQty,
          threshold: 0,
          isWithinTolerance: false,
          requiresApproval: true,
        });
        details.push({
          itemId: it.itemId,
          itemCode: it.itemCode,
          poQuantity: 0,
          grnQuantity: 0,
          invoiceQuantity: invQty,
          poPrice: 0,
          grnPrice: 0,
          invoicePrice: invPrice,
          poAmount: 0,
          grnAmount: 0,
          invoiceAmount: r4(invQty * invPrice),
          quantityVariance: invQty,
          priceVariance: 0,
          amountVariance: r4(invQty * invPrice),
          status: 'Not on order',
          remarks: 'Line is not on the purchase order',
        });
        continue;
      }
      const received = grnItems.filter(
        (g) =>
          g.purchaseOrderItemId === po.id || (!g.purchaseOrderItemId && g.itemId === po.itemId),
      );
      const goods = received.length > 0;
      threeWay = threeWay || goods;
      const accepted = received
        .filter((g) => inspectedIds.has(g.goodsReceiptId))
        .reduce((s, g) => s + n(g.acceptedQuantity), 0);
      const pendingInspection = received
        .filter((g) => !inspectedIds.has(g.goodsReceiptId))
        .reduce((s, g) => s + n(g.receivedQuantity), 0);
      const basis = goods ? accepted : n(po.orderedQuantity);
      const available = r4(basis - n(claimed.get(po.id)));
      const qtyVariance = r4(invQty - available);
      const qtyOk = qtyVariance <= (available * tol.quantityPct) / 100 + 1e-6;
      const poPrice = n(po.netUnitPrice) || n(po.unitPrice);
      const pricePct = poPrice ? ((invPrice - poPrice) / poPrice) * 100 : invPrice > 0 ? 100 : 0;
      const priceOk = pricePct <= tol.pricePct + 1e-6;
      if (!qtyOk) {
        qtyProblem = true;
        exceptions.push({
          type: 'QUANTITY',
          description:
            `${po.itemCode}: invoiced ${invQty}, ${goods ? 'accepted' : 'ordered'} ${r4(basis)}` +
            (claimed.get(po.id) ? `, already invoiced ${r4(n(claimed.get(po.id)))}` : '') +
            (pendingInspection ? `, ${r4(pendingInspection)} awaiting inspection` : ''),
          variance: qtyVariance,
          threshold: tol.quantityPct,
          isWithinTolerance: false,
          requiresApproval: true,
        });
      }
      if (!priceOk) {
        priceProblem = true;
        exceptions.push({
          type: 'PRICE',
          description: `${po.itemCode}: billed ${invPrice} against order price ${poPrice} (${r4(pricePct)}%)`,
          variance: r4(invPrice - poPrice),
          threshold: tol.pricePct,
          isWithinTolerance: false,
          requiresApproval: true,
        });
      }
      details.push({
        itemId: po.itemId,
        itemCode: po.itemCode,
        poQuantity: n(po.orderedQuantity),
        grnQuantity: r4(accepted),
        invoiceQuantity: invQty,
        poPrice,
        grnPrice: received.length ? n(received[0].unitPrice) : 0,
        invoicePrice: invPrice,
        poAmount: r4(n(po.orderedQuantity) * poPrice),
        grnAmount: r4(accepted * poPrice),
        invoiceAmount: r4(invQty * invPrice),
        quantityVariance: qtyVariance,
        priceVariance: r4(invPrice - poPrice),
        amountVariance: r4(invQty * invPrice - Math.min(invQty, Math.max(available, 0)) * poPrice),
        status: qtyOk && priceOk ? 'Matched' : !qtyOk ? 'Quantity mismatch' : 'Price mismatch',
        remarks: goods
          ? '3-way: order, accepted receipt, invoice'
          : '2-way: order and invoice (no receipt)',
      });
    }
    const status = qtyProblem
      ? priceProblem
        ? MatchingStatus.TOLERANCE_EXCEEDED
        : MatchingStatus.QUANTITY_MISMATCH
      : priceProblem
        ? MatchingStatus.PRICE_MISMATCH
        : threeWay
          ? MatchingStatus.THREE_WAY_MATCHED
          : MatchingStatus.TWO_WAY_MATCHED;
    return { status, matched: !qtyProblem && !priceProblem, details, exceptions };
  }

  /**
   * Posts an approved supplier invoice (GAP-14): clears Goods Received Not
   * Invoiced for the receipts it covers (the price difference goes to
   * purchase price variance), takes GST as input credit and credits the
   * supplier. Debit and credit notes post the reverse. Exactly once, in the
   * same transaction that marks it posted.
   */
  async postToAccounting(id: string): Promise<PurchaseInvoiceResponseDto> {
    const actor = TenantContext.current()?.username ?? 'system';
    await this.dataSource.transaction(async (manager) => {
      const invoice = await manager.findOne(PurchaseInvoice, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!invoice) {
        throw new NotFoundException(`Purchase Invoice with ID ${id} not found`);
      }
      if (!invoice.isApproved) {
        throw new BadRequestException('Invoice must be approved before posting to accounting');
      }
      if (invoice.isPostedToAccounting) {
        throw new BadRequestException('Invoice is already posted to accounting');
      }
      const journal = await this.ledger.post(manager, {
        sourceType: 'Purchase Invoice',
        sourceId: invoice.id,
        reference: invoice.internalInvoiceNumber,
        date: new Date(invoice.invoiceDate),
        description: `Supplier invoice ${invoice.vendorInvoiceNumber ?? invoice.internalInvoiceNumber} - ${invoice.vendorName}`,
        transactionType: TransactionType.INVOICE,
        lines: await this.postingLines(manager, invoice),
        postedBy: actor,
      });
      const owed =
        Math.round((n(invoice.totalAmount) - n(invoice.tdsAmount) - n(invoice.paidAmount)) * 100) /
        100;
      let balanceAmount = owed;
      if (invoice.invoiceType === InvoiceType.DEBIT_NOTE) {
        // A debit note is owed by the supplier: applied to the invoice it is
        // against (up to that invoice's balance); what is left stays as a
        // credit with the supplier (a negative balance).
        const applied = invoice.againstInvoiceId
          ? await this.applyDebitNote(manager, invoice, owed)
          : 0;
        balanceAmount = -Math.round((owed - applied) * 100) / 100 || 0;
      }
      await manager.update(
        PurchaseInvoice,
        { id },
        {
          isPostedToAccounting: true,
          accountingPostedAt: new Date(),
          accountingPostedBy: actor,
          journalEntryId: journal.id,
          journalEntryNumber: journal.journalNumber,
          status: PurchaseInvoiceStatus.POSTED,
          // What is owed to the supplier: the total less TDS withheld, less anything paid.
          balanceAmount,
        },
      );
    });
    return this.findOne(id);
  }

  /**
   * Reduces the balance of the invoice a posted debit note is against, by the
   * note's amount up to what is still owed on it. Returns the amount applied.
   */
  private async applyDebitNote(
    manager: EntityManager,
    note: PurchaseInvoice,
    amount: number,
  ): Promise<number> {
    const target = await manager.findOne(PurchaseInvoice, {
      where: { id: note.againstInvoiceId! },
      lock: { mode: 'pessimistic_write' },
    });
    if (
      !target ||
      !target.isPostedToAccounting ||
      target.vendorId !== note.vendorId ||
      target.invoiceType === InvoiceType.DEBIT_NOTE ||
      [PurchaseInvoiceStatus.CANCELLED, PurchaseInvoiceStatus.REJECTED].includes(target.status)
    ) {
      return 0;
    }
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const open = Math.max(0, n(target.balanceAmount));
    const applied = r2(Math.min(open, Math.max(0, amount)));
    if (applied <= 0) return 0;
    const balance = r2(open - applied);
    await manager.update(
      PurchaseInvoice,
      { id: target.id },
      {
        debitNoteAmount: r2(n(target.debitNoteAmount) + applied),
        balanceAmount: balance,
        ...(balance === 0 ? { status: PurchaseInvoiceStatus.PAID } : {}),
      },
    );
    return applied;
  }

  async postingLines(manager: EntityManager, invoice: PurchaseInvoice): Promise<PostingLine[]> {
    const n = (v: unknown) => Number(v ?? 0) || 0;
    const rate = n(invoice.exchangeRate) || 1;
    const taxable = n(invoice.taxableAmount) || n(invoice.subtotal) - n(invoice.discountAmount);
    const gst =
      n(invoice.cgstAmount) + n(invoice.sgstAmount) + n(invoice.igstAmount) + n(invoice.cessAmount);
    const tax = gst || n(invoice.totalTaxAmount);
    const charges =
      n(invoice.shippingCharges) + n(invoice.otherCharges) + n(invoice.roundOffAmount);
    const tcs = n(invoice.tcsAmount);
    const tds = n(invoice.tdsAmount);
    const total = n(invoice.totalAmount);
    if (Math.abs(taxable + tax + charges + tcs - total) > 0.05) {
      throw new BadRequestException(
        `Invoice ${invoice.internalInvoiceNumber}: taxable ${taxable} + tax ${tax} + charges ${charges} + TCS ${tcs} is not the total ${total}`,
      );
    }
    const party = { partyId: invoice.vendorId, partyName: invoice.vendorName, partyType: 'Vendor' };

    // Value the covered receipts put into GRNI (only receipts actually posted count).
    const grnIds = (invoice.goodsReceipts ?? []).map((g) => g.grnId).filter(Boolean);
    const receipts = grnIds.length
      ? await manager.find(JournalEntry, {
          where: { sourceType: 'Goods Receipt', sourceId: In(grnIds) },
        })
      : [];
    const received = receipts.reduce((sum, j) => sum + n(j.totalDebit), 0);

    const goods: PostingLine[] = invoice.purchaseReturnId
      ? // A debit note for returned goods: they leave at cost through
        // PURCHASE_RETURNS (the stock entry credits inventory against it).
        [
          {
            key: PostingKey.PURCHASE_RETURNS,
            debit: taxable,
            description: 'Goods returned to the supplier',
          },
        ]
      : receipts.length
        ? [
            {
              key: PostingKey.GRNI,
              debit: received / rate,
              description: 'Clear goods received not invoiced',
            },
            {
              key: PostingKey.PURCHASE_PRICE_VARIANCE,
              debit: taxable - received / rate,
              description: 'Purchase price variance',
            },
          ]
        : [{ key: PostingKey.PURCHASE_EXPENSE, debit: taxable, description: 'Purchases' }];
    const lines: PostingLine[] = [
      ...goods,
      { key: PostingKey.GST_INPUT, debit: tax, description: 'GST input credit' },
      {
        key: PostingKey.PURCHASE_EXPENSE,
        debit: charges,
        description: 'Freight, charges and round-off',
      },
      { key: PostingKey.TDS_RECEIVABLE, debit: tcs, description: 'TCS paid' },
      { key: PostingKey.TDS_PAYABLE, credit: tds, description: 'TDS deducted' },
      { key: PostingKey.ACCOUNTS_PAYABLE, credit: total - tds, ...party },
    ].map((l) => ({
      ...l,
      // Ledger is in the company's currency.
      debit: l.debit !== undefined ? l.debit * rate : undefined,
      credit: l.credit !== undefined ? l.credit * rate : undefined,
    }));
    if (
      invoice.invoiceType === InvoiceType.DEBIT_NOTE ||
      invoice.invoiceType === InvoiceType.CREDIT_NOTE
    ) {
      // A note from or to the supplier reduces what is owed: the same entry reversed.
      return lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit }));
    }
    return lines;
  }

  /** Invoices waiting for an approver, oldest due first. */
  async getPendingInvoices(): Promise<PurchaseInvoiceResponseDto[]> {
    const invoices = await this.invoiceRepository.find({
      where: AWAITING_APPROVAL.map((status) => ({ status })),
      order: { dueDate: 'ASC' },
    });
    return invoices.map((inv) => this.mapToResponse(inv));
  }

  private async generateInvoiceNumber(): Promise<string> {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return nextDocumentNumber(this.invoiceRepository, 'internalInvoiceNumber', {
      format: (next) => {
        const sequence = String(next).padStart(5, '0');
        return `PINV-${year}${month}-${sequence}`;
      },
    });
  }

  private mapToResponse(invoice: PurchaseInvoice): PurchaseInvoiceResponseDto {
    return {
      id: invoice.id,
      internalInvoiceNumber: invoice.internalInvoiceNumber,
      vendorInvoiceNumber: invoice.vendorInvoiceNumber,
      invoiceDate: invoice.invoiceDate,
      dueDate: invoice.dueDate,
      status: invoice.status,
      vendorName: invoice.vendorName,
      totalAmount: invoice.totalAmount,
      paidAmount: invoice.paidAmount,
      balanceAmount: invoice.balanceAmount,
      matchingStatus: invoice.matchingStatus,
      isApproved: invoice.isApproved,
      isPostedToAccounting: invoice.isPostedToAccounting,
      createdAt: invoice.createdAt,
      vendorId: invoice.vendorId,
      purchaseOrderId: invoice.purchaseOrderId,
      purchaseOrderNumber: invoice.purchaseOrderNumber,
      goodsReceipts: invoice.goodsReceipts ?? [],
      items: invoice.items ?? [],
      currency: invoice.currency,
      subtotal: invoice.subtotal,
      totalTaxAmount: invoice.totalTaxAmount,
      isMatched: invoice.isMatched,
      matchedAt: invoice.matchedAt,
      matchingDetails: invoice.matchingDetails ?? [],
      matchingExceptions: invoice.matchingExceptions ?? [],
      approvedBy: invoice.approvedBy,
      approverName: invoice.approverName,
      approvedAt: invoice.approvedAt,
      approvalNotes: invoice.approvalNotes,
      rejectedBy: invoice.rejectedBy,
      rejectedAt: invoice.rejectedAt,
      rejectionReason: invoice.rejectionReason,
      journalEntryNumber: invoice.journalEntryNumber,
      createdBy: invoice.createdBy,
      invoiceType: invoice.invoiceType,
      debitNoteAmount: Number(invoice.debitNoteAmount ?? 0),
      purchaseReturnId: invoice.purchaseReturnId ?? null,
      againstInvoiceId: invoice.againstInvoiceId ?? null,
    };
  }
}
