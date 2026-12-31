import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { RFQ, RFQStatus, RFQType } from '../entities/rfq.entity';
import { QuotationStatus, VendorQuotation } from '../entities/vendor-quotation.entity';
import { POType } from '../entities/purchase-order.entity';
import {
  AwardRFQDto,
  ConvertRFQToPODto,
  CreateRFQDto,
  EvaluateRFQQuoteDto,
  RecordRFQQuoteDto,
  RFQCommercialTermsDto,
  RFQItemInputDto,
  RFQListQueryDto,
  RFQVendorInputDto,
  RFQViewStatus,
  UpdateRFQDto,
} from '../dto';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { PurchaseOrderService } from './purchase-order.service';
import { companyCurrency } from '../../../common/tenancy';

type RFQVendorRow = RFQ['vendors'][number];
type RFQItemRow = RFQ['items'][number];

/** RFQ extras without a column of their own live in customFields. */
interface RFQExtras {
  currency?: string;
  requiredDeliveryDate?: string;
  projectId?: string;
  cancelReason?: string;
  cancelledAt?: string;
  awardedQuoteId?: string;
  awardedBy?: string;
  validityDays?: number;
  incoterms?: string;
}

const EVALUATION_LABELS = {
  price: 'Price',
  quality: 'Quality',
  deliveryTime: 'Delivery time',
  paymentTerms: 'Payment terms',
} as const;
type EvaluationKey = keyof typeof EVALUATION_LABELS;

export interface RFQQuoteView {
  id: string;
  rfqId: string;
  vendorId: string;
  vendorCode: string;
  vendorName: string;
  quoteNumber?: string;
  quoteDate?: string;
  validUntil?: string;
  status: 'Pending' | 'Received' | 'Evaluated' | 'Selected' | 'Rejected';
  currency: string;
  subtotal: number;
  discountPercentage: number;
  discountAmount: number;
  taxAmount: number;
  shippingCost: number;
  totalAmount: number;
  paymentTerms?: string;
  deliveryTerms?: string;
  warrantyTerms?: string;
  items: Array<{
    rfqItemId: string;
    itemCode: string;
    itemName: string;
    quotedQuantity: number;
    unit: string;
    unitPrice: number;
    totalPrice: number;
    leadTimeDays: number;
    remarks?: string;
  }>;
  evaluationScore?: number;
  evaluationNotes?: string;
  receivedAt?: string;
  evaluatedAt?: string;
  evaluatedBy?: string;
}

export interface RFQView {
  id: string;
  rfqNumber: string;
  title: string;
  description?: string;
  status: RFQViewStatus;
  prReference?: string;
  projectId?: string;
  department: string;
  requestedBy: string;
  requestedByName: string;
  createdDate: string;
  responseDeadline: string;
  requiredDeliveryDate: string;
  currency: string;
  estimatedBudget?: number;
  items: Array<{
    id: string;
    itemId: string;
    itemCode: string;
    itemName: string;
    description?: string;
    quantity: number;
    unit: string;
    specifications?: string;
    targetPrice?: number;
    requiredDate: string;
  }>;
  invitedVendors: Array<{
    vendorId: string;
    vendorCode: string;
    vendorName: string;
    email: string;
    sentAt?: string;
  }>;
  quotes: RFQQuoteView[];
  awardedVendorId?: string;
  awardedVendorName?: string;
  awardedQuoteId?: string;
  awardedAt?: string;
  awardedBy?: string;
  awardedByName?: string;
  convertedToPOId?: string;
  convertedToPONumber?: string;
  notes?: string;
  terms?: string;
  validityDays?: number;
  commercialTerms?: RFQCommercialTermsDto;
  evaluationCriteria?: Record<EvaluationKey, number>;
  createdAt: string;
  updatedAt: string;
}

const VIEW_STATUS: Record<RFQStatus, RFQViewStatus> = {
  [RFQStatus.DRAFT]: 'Draft',
  [RFQStatus.SENT]: 'Sent',
  [RFQStatus.IN_PROGRESS]: 'Sent',
  [RFQStatus.QUOTES_RECEIVED]: 'Responses Received',
  [RFQStatus.EVALUATED]: 'Under Evaluation',
  [RFQStatus.AWARDED]: 'Awarded',
  [RFQStatus.CLOSED]: 'Awarded',
  [RFQStatus.CANCELLED]: 'Cancelled',
};

const STATUS_FROM_VIEW: Record<RFQViewStatus, RFQStatus[]> = {
  Draft: [RFQStatus.DRAFT],
  Sent: [RFQStatus.SENT, RFQStatus.IN_PROGRESS],
  'Responses Received': [RFQStatus.QUOTES_RECEIVED],
  'Under Evaluation': [RFQStatus.EVALUATED],
  Awarded: [RFQStatus.AWARDED, RFQStatus.CLOSED],
  Cancelled: [RFQStatus.CANCELLED],
  Expired: [],
};

/** States in which vendors may still quote and the RFQ may be awarded. */
const OPEN_FOR_QUOTES = [
  RFQStatus.SENT,
  RFQStatus.IN_PROGRESS,
  RFQStatus.QUOTES_RECEIVED,
  RFQStatus.EVALUATED,
];

const num = (v: unknown): number => Number(v ?? 0) || 0;
const round2 = (v: number): number => Math.round(v * 100) / 100;
const iso = (d: Date | string | null | undefined): string | undefined =>
  d ? new Date(d).toISOString() : undefined;
const day = (d: Date | string | null | undefined): string =>
  d ? new Date(d).toISOString().slice(0, 10) : '';
const actor = () => {
  const ctx = TenantContext.current();
  return { id: ctx?.userId ?? ctx?.username ?? 'system', name: ctx?.username ?? 'system' };
};

/**
 * RFQ workflow (GAP-23): draft -> send to vendors -> record vendor quotes ->
 * compare / evaluate -> award one vendor -> convert the awarded quote into a
 * purchase order through PurchaseOrderService. Quotes are vendor_quotations
 * rows linked by rfqId.
 */
@Injectable()
export class RFQService {
  constructor(
    @InjectRepository(RFQ)
    private readonly rfqRepository: Repository<RFQ>,
    @InjectRepository(VendorQuotation)
    private readonly quotationRepository: Repository<VendorQuotation>,
    private readonly purchaseOrders: PurchaseOrderService,
  ) {}

  async create(dto: CreateRFQDto): Promise<RFQView> {
    const user = actor();
    const rfq = this.rfqRepository.create({
      rfqNumber: await this.generateRFQNumber(),
      rfqDate: dto.issueDate ? new Date(dto.issueDate) : new Date(),
      submissionDeadline: new Date(dto.responseDeadline),
      status: RFQStatus.DRAFT,
      rfqType: RFQType.STANDARD,
      prNumber: dto.prReference,
      title: dto.title,
      description: dto.description ?? '',
      buyerId: user.id,
      buyerName: user.name,
      department: dto.department,
      vendors: this.vendorRows(dto.vendors, dto.vendorIds),
      items: this.itemRows(dto.items),
      estimatedTotal: dto.estimatedBudget ?? this.estimate(dto.items),
      termsAndConditions: dto.terms,
      notes: dto.notes,
      quotationsReceived: 0,
      customFields: {
        currency: dto.currency,
        requiredDeliveryDate: dto.requiredDeliveryDate,
        projectId: dto.projectId,
      } satisfies RFQExtras,
      createdBy: user.name,
    });
    this.applyTerms(rfq, dto);
    rfq.quotationsPending = rfq.vendors.length;
    const saved = await this.rfqRepository.save(rfq);
    return this.toView(saved, []);
  }

  async findAll(filters: RFQListQueryDto = {}): Promise<{ data: RFQView[]; total: number }> {
    const qb = this.rfqRepository.createQueryBuilder('r').orderBy('r.createdAt', 'DESC');
    if (filters.status) {
      const statuses = STATUS_FROM_VIEW[filters.status] ?? [];
      if (!statuses.length) return { data: [], total: 0 };
      qb.andWhere('r.status IN (:...statuses)', { statuses });
    }
    if (filters.department) qb.andWhere('r.department = :dept', { dept: filters.department });
    if (filters.fromDate) qb.andWhere('r.rfqDate >= :from', { from: filters.fromDate });
    if (filters.toDate) qb.andWhere('r.rfqDate <= :to', { to: filters.toDate });
    if (filters.search) {
      qb.andWhere('(r.rfqNumber ILIKE :q OR r.title ILIKE :q OR r.department ILIKE :q)', {
        q: `%${filters.search}%`,
      });
    }
    let rfqs = await qb.getMany();
    if (filters.vendorId) {
      rfqs = rfqs.filter((r) => (r.vendors ?? []).some((v) => v.vendorId === filters.vendorId));
    }
    const quotes = rfqs.length
      ? await this.quotationRepository.find({ where: { rfqId: In(rfqs.map((r) => r.id)) } })
      : [];
    const data = rfqs.map((r) =>
      this.toView(
        r,
        quotes.filter((q) => q.rfqId === r.id),
      ),
    );
    return { data, total: data.length };
  }

  async stats() {
    const { data } = await this.findAll();
    return {
      totalRFQs: data.length,
      draftCount: data.filter((r) => r.status === 'Draft').length,
      sentCount: data.filter((r) => r.status === 'Sent').length,
      underEvaluationCount: data.filter((r) =>
        ['Responses Received', 'Under Evaluation'].includes(r.status),
      ).length,
      awardedCount: data.filter((r) => r.status === 'Awarded').length,
      totalEstimatedValue: round2(data.reduce((s, r) => s + (r.estimatedBudget ?? 0), 0)),
    };
  }

  async findOne(id: string): Promise<RFQView> {
    const rfq = await this.load(id);
    return this.toView(rfq, await this.quotesOf(rfq.id));
  }

  async update(id: string, dto: UpdateRFQDto): Promise<RFQView> {
    const rfq = await this.load(id);
    if (rfq.status !== RFQStatus.DRAFT) {
      throw new BadRequestException('Only a draft RFQ can be edited');
    }
    const extras = this.extras(rfq);
    if (dto.title !== undefined) rfq.title = dto.title;
    if (dto.description !== undefined) rfq.description = dto.description;
    if (dto.prReference !== undefined) rfq.prNumber = dto.prReference;
    if (dto.department !== undefined) rfq.department = dto.department;
    if (dto.responseDeadline !== undefined) rfq.submissionDeadline = new Date(dto.responseDeadline);
    if (dto.notes !== undefined) rfq.notes = dto.notes;
    if (dto.terms !== undefined) rfq.termsAndConditions = dto.terms;
    if (dto.items !== undefined) {
      rfq.items = this.itemRows(dto.items);
      if (dto.estimatedBudget === undefined) rfq.estimatedTotal = this.estimate(dto.items);
    }
    if (dto.estimatedBudget !== undefined) rfq.estimatedTotal = dto.estimatedBudget;
    if (dto.vendors !== undefined || dto.vendorIds !== undefined) {
      rfq.vendors = this.vendorRows(dto.vendors, dto.vendorIds, rfq.vendors);
      rfq.quotationsPending = rfq.vendors.length;
    }
    rfq.customFields = {
      ...extras,
      ...(dto.currency !== undefined && { currency: dto.currency }),
      ...(dto.requiredDeliveryDate !== undefined && {
        requiredDeliveryDate: dto.requiredDeliveryDate,
      }),
      ...(dto.projectId !== undefined && { projectId: dto.projectId }),
    };
    if (dto.issueDate) rfq.rfqDate = new Date(dto.issueDate);
    this.applyTerms(rfq, dto);
    rfq.updatedBy = actor().name;
    return this.toView(await this.rfqRepository.save(rfq), []);
  }

  async remove(id: string): Promise<void> {
    const rfq = await this.load(id);
    if (rfq.status !== RFQStatus.DRAFT) {
      throw new BadRequestException('Only a draft RFQ can be deleted; cancel it instead');
    }
    await this.rfqRepository.delete(rfq.id);
  }

  async sendToVendors(id: string): Promise<RFQView> {
    const rfq = await this.load(id);
    if (rfq.status !== RFQStatus.DRAFT) {
      throw new BadRequestException(`RFQ is ${rfq.status}; only a draft can be sent`);
    }
    if (!rfq.vendors?.length) throw new BadRequestException('No vendors selected for this RFQ');
    if (!rfq.items?.length) throw new BadRequestException('Add at least one item before sending');
    const now = new Date();
    rfq.vendors = rfq.vendors.map((v) => ({ ...v, sentDate: now, status: 'Sent' }));
    rfq.status = RFQStatus.SENT;
    rfq.updatedBy = actor().name;
    return this.toView(await this.rfqRepository.save(rfq), await this.quotesOf(rfq.id));
  }

  async cancel(id: string, reason: string): Promise<RFQView> {
    const rfq = await this.load(id);
    if ([RFQStatus.AWARDED, RFQStatus.CLOSED, RFQStatus.CANCELLED].includes(rfq.status)) {
      throw new BadRequestException(`RFQ is ${rfq.status} and cannot be cancelled`);
    }
    rfq.status = RFQStatus.CANCELLED;
    rfq.customFields = {
      ...this.extras(rfq),
      cancelReason: reason,
      cancelledAt: new Date().toISOString(),
    };
    rfq.updatedBy = actor().name;
    return this.toView(await this.rfqRepository.save(rfq), await this.quotesOf(rfq.id));
  }

  async addVendor(id: string, vendor: RFQVendorInputDto): Promise<RFQView> {
    const rfq = await this.load(id);
    if (![RFQStatus.DRAFT, ...OPEN_FOR_QUOTES].includes(rfq.status)) {
      throw new BadRequestException(`Vendors cannot be added to a ${rfq.status} RFQ`);
    }
    if ((rfq.vendors ?? []).some((v) => v.vendorId === vendor.vendorId)) {
      throw new ConflictException('Vendor already added to this RFQ');
    }
    const [row] = this.vendorRows([vendor], undefined);
    if (rfq.status !== RFQStatus.DRAFT) {
      row.sentDate = new Date();
      row.status = 'Sent';
    }
    rfq.vendors = [...(rfq.vendors ?? []), row];
    rfq.quotationsPending = num(rfq.quotationsPending) + 1;
    return this.toView(await this.rfqRepository.save(rfq), await this.quotesOf(rfq.id));
  }

  async removeVendor(id: string, vendorId: string): Promise<RFQView> {
    const rfq = await this.load(id);
    const quotes = await this.quotesOf(rfq.id);
    if (quotes.some((q) => q.vendorId === vendorId)) {
      throw new BadRequestException('This vendor has already quoted and cannot be removed');
    }
    if (!(rfq.vendors ?? []).some((v) => v.vendorId === vendorId)) {
      throw new NotFoundException('Vendor is not on this RFQ');
    }
    rfq.vendors = rfq.vendors.filter((v) => v.vendorId !== vendorId);
    rfq.quotationsPending = Math.max(rfq.vendors.length - quotes.length, 0);
    return this.toView(await this.rfqRepository.save(rfq), quotes);
  }

  /** Record (or replace) the quote an invited vendor sent back. */
  async recordQuote(id: string, dto: RecordRFQQuoteDto): Promise<RFQView> {
    const rfq = await this.load(id);
    if (!OPEN_FOR_QUOTES.includes(rfq.status)) {
      throw new BadRequestException(
        `RFQ is ${rfq.status}; quotes can be recorded only after it is sent`,
      );
    }
    const vendor = (rfq.vendors ?? []).find((v) => v.vendorId === dto.vendorId);
    if (!vendor) throw new BadRequestException('Vendor was not invited to this RFQ');
    if (!dto.items.length) throw new BadRequestException('A quote needs at least one priced item');

    const lines = dto.items.map((qi, index) => {
      const line = this.findLine(rfq, qi.rfqItemId);
      if (!line) throw new BadRequestException(`Item ${qi.rfqItemId} is not on this RFQ`);
      const quantity = qi.quotedQuantity ?? num(line.quantity);
      const total = round2(quantity * qi.unitPrice);
      return {
        lineNumber: index + 1,
        rfqLineNumber: line.lineNumber,
        itemId: line.itemId,
        itemCode: line.itemCode,
        itemName: line.itemName,
        description: line.description,
        uom: line.uom,
        quantity,
        unitPrice: qi.unitPrice,
        discountPercentage: 0,
        discountAmount: 0,
        netUnitPrice: qi.unitPrice,
        taxRate: 0,
        taxAmount: 0,
        totalAmount: total,
        deliveryDays: qi.leadTimeDays ?? 0,
        warranty: '',
        remarks: qi.remarks ?? '',
        alternativeOffered: false,
      };
    });
    const subtotal = round2(lines.reduce((s, l) => s + l.totalAmount, 0));
    const discountPercentage = dto.discountPercentage ?? 0;
    const discountAmount = round2((subtotal * discountPercentage) / 100);
    const taxAmount = dto.taxAmount ?? 0;
    const shipping = dto.shippingCost ?? 0;
    const totalAmount = round2(subtotal - discountAmount + taxAmount + shipping);
    const leadTimes = lines.map((l) => l.deliveryDays);

    const existing = await this.quotationRepository.findOne({
      where: { rfqId: rfq.id, vendorId: dto.vendorId },
    });
    if (existing?.isAwarded) throw new BadRequestException('The awarded quote cannot be replaced');
    const quote =
      existing ??
      this.quotationRepository.create({
        quotationNumber: await this.generateQuotationNumber(),
        rfqId: rfq.id,
        rfqNumber: rfq.rfqNumber,
        rfqDate: rfq.rfqDate,
        vendorId: vendor.vendorId,
        vendorName: vendor.vendorName,
        vendorCode: (vendor.vendorCode || vendor.vendorId).slice(0, 50),
        vendorEmail: vendor.email || undefined,
      });
    Object.assign(quote, {
      quotationDate: new Date(),
      validUntil: dto.validUntil ? new Date(dto.validUntil) : rfq.submissionDeadline,
      status: QuotationStatus.SUBMITTED,
      items: lines,
      currency: (this.extras(rfq).currency ?? companyCurrency()).slice(0, 3),
      subtotal,
      discountPercentage,
      discountAmount,
      taxAmount,
      shippingCharges: shipping,
      totalAmount,
      paymentTerms: dto.paymentTerms,
      deliveryTerms: dto.deliveryTerms,
      warrantyTerms: dto.warrantyTerms,
      deliveryDays: leadTimes.length ? Math.max(...leadTimes) : 0,
      notes: dto.notes,
      customFields: { ...(quote.customFields ?? {}), vendorQuoteNumber: dto.quoteNumber },
      isEvaluated: false,
      evaluationScore: null,
      isRejected: false,
    });
    await this.quotationRepository.save(quote);

    const quotes = await this.quotesOf(rfq.id);
    rfq.vendors = rfq.vendors.map((v) =>
      v.vendorId === vendor.vendorId
        ? {
            ...v,
            status: 'Received',
            receivedDate: new Date(),
            quotationId: quote.id,
            quotationNumber: quote.quotationNumber,
            quotationAmount: totalAmount,
          }
        : v,
    );
    this.refreshQuoteSummary(rfq, quotes);
    if (rfq.status !== RFQStatus.EVALUATED) rfq.status = RFQStatus.QUOTES_RECEIVED;
    return this.toView(await this.rfqRepository.save(rfq), quotes);
  }

  async evaluateQuote(id: string, quoteId: string, dto: EvaluateRFQQuoteDto): Promise<RFQView> {
    const rfq = await this.load(id);
    if (!OPEN_FOR_QUOTES.includes(rfq.status)) {
      throw new BadRequestException(`RFQ is ${rfq.status}; its quotes can no longer be evaluated`);
    }
    const quote = await this.quotationRepository.findOne({ where: { id: quoteId, rfqId: rfq.id } });
    if (!quote) throw new NotFoundException('Quote not found on this RFQ');
    quote.isEvaluated = true;
    quote.evaluationScore = dto.score;
    quote.evaluationRemarks = dto.notes ?? '';
    quote.evaluatedBy = actor().name;
    quote.evaluatedAt = new Date();
    quote.status = QuotationStatus.UNDER_REVIEW;
    await this.quotationRepository.save(quote);
    rfq.status = RFQStatus.EVALUATED;
    return this.toView(await this.rfqRepository.save(rfq), await this.quotesOf(rfq.id));
  }

  async compareQuotations(id: string) {
    const rfq = await this.load(id);
    const quotes = (await this.quotesOf(rfq.id)).filter(
      (q) => q.status !== QuotationStatus.REJECTED,
    );
    if (!quotes.length) throw new BadRequestException('No quotes available for comparison');

    const items = (rfq.items ?? []).map((line) => {
      const vendorQuotes = quotes
        .map((q) => {
          const qi = (q.items ?? []).find((i) => i.rfqLineNumber === line.lineNumber);
          if (!qi) return null;
          return {
            vendorId: q.vendorId,
            vendorName: q.vendorName,
            unitPrice: num(qi.unitPrice),
            totalPrice: num(qi.totalAmount),
            leadTimeDays: num(qi.deliveryDays),
            isLowest: false,
            isFastest: false,
          };
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);
      const prices = vendorQuotes.map((v) => v.unitPrice);
      const lowest = prices.length ? Math.min(...prices) : 0;
      const fastest = vendorQuotes.length
        ? Math.min(...vendorQuotes.map((v) => v.leadTimeDays))
        : 0;
      vendorQuotes.forEach((v) => {
        v.isLowest = v.unitPrice === lowest;
        v.isFastest = v.leadTimeDays === fastest;
      });
      return {
        itemId: this.lineId(line),
        itemCode: line.itemCode,
        itemName: line.itemName,
        quantity: num(line.quantity),
        unit: line.uom,
        vendorQuotes,
        lowestPrice: lowest,
        averagePrice: prices.length ? round2(prices.reduce((a, b) => a + b, 0) / prices.length) : 0,
        highestPrice: prices.length ? Math.max(...prices) : 0,
      };
    });

    const lowestTotal = Math.min(...quotes.map((q) => num(q.totalAmount)));
    // Once an evaluator has scored any quote, only scored quotes compete.
    const anyEvaluated = quotes.some((q) => q.evaluationScore != null);
    const vendorSummary = quotes.map((q) => {
      const leads = (q.items ?? []).map((i) => num(i.deliveryDays));
      // Score: the evaluator's score when given, else price competitiveness.
      const priceScore =
        num(q.totalAmount) > 0 ? round2((lowestTotal / num(q.totalAmount)) * 100) : 0;
      const overallScore =
        q.evaluationScore != null ? num(q.evaluationScore) : anyEvaluated ? 0 : priceScore;
      return {
        vendorId: q.vendorId,
        vendorName: q.vendorName,
        totalAmount: num(q.totalAmount),
        averageLeadTime: leads.length ? round2(leads.reduce((a, b) => a + b, 0) / leads.length) : 0,
        discountPercentage: num(q.discountPercentage),
        overallScore,
        recommendation: undefined as string | undefined,
      };
    });
    const best = vendorSummary.reduce((a, b) =>
      b.overallScore > a.overallScore ||
      (b.overallScore === a.overallScore && b.totalAmount < a.totalAmount)
        ? b
        : a,
    );
    best.recommendation = 'Recommended';

    return {
      rfqId: rfq.id,
      rfqNumber: rfq.rfqNumber,
      items,
      vendorSummary,
      recommendedVendorId: best.vendorId,
      recommendedVendorName: best.vendorName,
    };
  }

  async awardRFQ(id: string, dto: AwardRFQDto): Promise<RFQView> {
    const rfq = await this.load(id);
    if (!OPEN_FOR_QUOTES.includes(rfq.status)) {
      throw new BadRequestException(`RFQ is ${rfq.status} and cannot be awarded`);
    }
    const quotes = await this.quotesOf(rfq.id);
    const winner = quotes.find(
      (q) => q.vendorId === dto.vendorId && q.status !== QuotationStatus.REJECTED,
    );
    if (!winner) throw new BadRequestException('Quote not found for selected vendor');

    const now = new Date();
    for (const q of quotes) {
      if (q.id === winner.id) {
        Object.assign(q, {
          status: QuotationStatus.AWARDED,
          isAwarded: true,
          awardedDate: now,
          awardRemarks: dto.justification,
        });
      } else {
        Object.assign(q, {
          status: QuotationStatus.REJECTED,
          isRejected: true,
          rejectedDate: now,
          rejectionReason: `RFQ awarded to ${winner.vendorName}`,
        });
      }
    }
    await this.quotationRepository.save(quotes);

    const user = actor();
    rfq.status = RFQStatus.AWARDED;
    rfq.awardedVendorId = winner.vendorId;
    rfq.awardedVendorName = winner.vendorName;
    rfq.awardedAmount = num(winner.totalAmount);
    rfq.awardedDate = now;
    rfq.awardJustification = dto.justification ?? '';
    rfq.customFields = { ...this.extras(rfq), awardedQuoteId: winner.id, awardedBy: user.name };
    rfq.updatedBy = user.name;
    return this.toView(await this.rfqRepository.save(rfq), quotes);
  }

  /** Create a draft purchase order from the awarded quote (once). */
  async convertToPO(id: string, dto: ConvertRFQToPODto = {}) {
    const rfq = await this.load(id);
    if (rfq.status !== RFQStatus.AWARDED) {
      throw new BadRequestException('RFQ must be awarded before converting to PO');
    }
    if (rfq.awardedPOId)
      throw new ConflictException(`RFQ already converted to ${rfq.awardedPONumber}`);
    const quote = (await this.quotesOf(rfq.id)).find((q) => q.isAwarded);
    if (!quote) throw new BadRequestException('Awarded quote not found');

    // Claim the conversion so two clicks cannot create two orders.
    const claim = await this.rfqRepository
      .createQueryBuilder()
      .update(RFQ)
      .set({ awardedPONumber: 'PENDING' })
      .where('id = :id AND "awardedPOId" IS NULL AND "awardedPONumber" IS NULL', { id: rfq.id })
      .execute();
    if (!claim.affected) throw new ConflictException('RFQ is already being converted to a PO');

    const extras = this.extras(rfq);
    const user = actor();
    try {
      const po = await this.purchaseOrders.create({
        poDate: new Date().toISOString().slice(0, 10),
        deliveryDate: extras.requiredDeliveryDate || day(rfq.submissionDeadline),
        poType: POType.STANDARD,
        prNumber: rfq.prNumber || undefined,
        rfqNumber: rfq.rfqNumber,
        vendorId: quote.vendorId,
        vendorName: quote.vendorName,
        deliveryAddress: dto.deliveryAddress || 'As per RFQ',
        currency: quote.currency,
        buyerId: user.id,
        buyerName: user.name,
        department: rfq.department || undefined,
        termsAndConditions: rfq.termsAndConditions || undefined,
        notes: `Created from ${rfq.rfqNumber} (quote ${quote.quotationNumber})`,
        items: (quote.items ?? []).map((qi, index) => ({
          lineNumber: index + 1,
          itemId: qi.itemId,
          itemCode: qi.itemCode,
          itemName: qi.itemName,
          description: qi.description || qi.itemName,
          uom: qi.uom,
          orderedQuantity: num(qi.quantity),
          unitPrice: num(qi.unitPrice),
          discountPercentage: num(quote.discountPercentage),
          requiredDate: extras.requiredDeliveryDate,
        })),
      });
      await this.rfqRepository.update(rfq.id, { awardedPOId: po.id, awardedPONumber: po.poNumber });
      await this.quotationRepository.update(quote.id, {
        purchaseOrderId: po.id,
        purchaseOrderNumber: po.poNumber,
      });
      return { rfq: await this.findOne(rfq.id), poId: po.id, poNumber: po.poNumber };
    } catch (err) {
      await this.rfqRepository.update(rfq.id, { awardedPONumber: null as unknown as string });
      throw err;
    }
  }

  // ---------------------------------------------------------------- helpers

  private async load(id: string): Promise<RFQ> {
    const rfq = await this.rfqRepository.findOne({ where: { id } });
    if (!rfq) throw new NotFoundException(`RFQ with ID ${id} not found`);
    return rfq;
  }

  private quotesOf(rfqId: string): Promise<VendorQuotation[]> {
    return this.quotationRepository.find({ where: { rfqId }, order: { createdAt: 'ASC' } });
  }

  private extras(rfq: RFQ): RFQExtras {
    return (rfq.customFields ?? {}) as RFQExtras;
  }

  private lineId(line: RFQItemRow): string {
    return `line-${line.lineNumber}`;
  }

  private findLine(rfq: RFQ, ref: string): RFQItemRow | undefined {
    const items = rfq.items ?? [];
    return (
      items.find((l) => this.lineId(l) === ref) ??
      items.find((l) => l.itemId === ref) ??
      items.find((l) => l.itemCode === ref)
    );
  }

  private estimate(items: RFQItemInputDto[]): number {
    return round2(items.reduce((s, i) => s + i.quantity * (i.targetPrice ?? 0), 0));
  }

  private itemRows(items: RFQItemInputDto[]): RFQItemRow[] {
    return items.map((i, index) => ({
      lineNumber: index + 1,
      itemId: i.itemId,
      itemCode: i.itemCode || i.itemId,
      itemName: i.itemName || i.description || i.itemCode || i.itemId,
      description: i.description ?? '',
      uom: i.unit || 'Nos',
      quantity: i.quantity,
      specification: i.specifications ?? '',
      requiredDate: new Date(i.requiredDate),
      estimatedPrice: i.targetPrice ?? 0,
      targetPrice: i.targetPrice ?? 0,
      notes: '',
    }));
  }

  private vendorRows(
    vendors: RFQVendorInputDto[] | undefined,
    ids: string[] | undefined,
    current: RFQVendorRow[] = [],
  ): RFQVendorRow[] {
    const byId = new Map<string, RFQVendorInputDto>();
    for (const id of ids ?? []) byId.set(id, { vendorId: id });
    for (const v of vendors ?? []) byId.set(v.vendorId, { ...byId.get(v.vendorId), ...v });
    return [...byId.values()].map((v) => {
      const prior = current.find((c) => c.vendorId === v.vendorId);
      return {
        vendorId: v.vendorId,
        vendorCode: v.vendorCode || prior?.vendorCode || v.vendorId,
        vendorName: v.vendorName || prior?.vendorName || v.vendorCode || v.vendorId,
        email: v.email || prior?.email || '',
        contactPerson: prior?.contactPerson ?? '',
        sentDate: prior?.sentDate as Date,
        status: prior?.status ?? 'Pending',
      };
    });
  }

  private refreshQuoteSummary(rfq: RFQ, quotes: VendorQuotation[]): void {
    const totals = quotes.map((q) => num(q.totalAmount));
    rfq.quotationsReceived = quotes.length;
    rfq.quotationsPending = Math.max((rfq.vendors ?? []).length - quotes.length, 0);
    rfq.lowestQuotationAmount = totals.length ? Math.min(...totals) : (null as unknown as number);
    rfq.highestQuotationAmount = totals.length ? Math.max(...totals) : (null as unknown as number);
  }

  private quoteView(q: VendorQuotation, rfq: RFQ): RFQQuoteView {
    const status: RFQQuoteView['status'] = q.isAwarded
      ? 'Selected'
      : q.isRejected || q.status === QuotationStatus.REJECTED
        ? 'Rejected'
        : q.isEvaluated
          ? 'Evaluated'
          : 'Received';
    return {
      id: q.id,
      rfqId: q.rfqId,
      vendorId: q.vendorId,
      vendorCode: q.vendorCode,
      vendorName: q.vendorName,
      quoteNumber: (q.customFields?.vendorQuoteNumber as string | undefined) ?? q.quotationNumber,
      quoteDate: day(q.quotationDate),
      validUntil: day(q.validUntil),
      status,
      currency: q.currency,
      subtotal: num(q.subtotal),
      discountPercentage: num(q.discountPercentage),
      discountAmount: num(q.discountAmount),
      taxAmount: num(q.taxAmount),
      shippingCost: num(q.shippingCharges),
      totalAmount: num(q.totalAmount),
      paymentTerms: q.paymentTerms ?? undefined,
      deliveryTerms: q.deliveryTerms ?? undefined,
      warrantyTerms: q.warrantyTerms ?? undefined,
      items: (q.items ?? []).map((i) => {
        const line = (rfq.items ?? []).find((l) => l.lineNumber === i.rfqLineNumber);
        return {
          rfqItemId: line ? this.lineId(line) : `line-${i.rfqLineNumber}`,
          itemCode: i.itemCode,
          itemName: i.itemName,
          quotedQuantity: num(i.quantity),
          unit: i.uom,
          unitPrice: num(i.unitPrice),
          totalPrice: num(i.totalAmount),
          leadTimeDays: num(i.deliveryDays),
          remarks: i.remarks || undefined,
        };
      }),
      evaluationScore: q.evaluationScore != null ? num(q.evaluationScore) : undefined,
      evaluationNotes: q.evaluationRemarks ?? undefined,
      receivedAt: iso(q.updatedAt ?? q.createdAt),
      evaluatedAt: iso(q.evaluatedAt),
      evaluatedBy: q.evaluatedBy ?? undefined,
    };
  }

  /** Commercial terms, quote validity and evaluation weights, on create and edit alike. */
  private applyTerms(rfq: RFQ, dto: CreateRFQDto | UpdateRFQDto): void {
    const c = dto.commercialTerms ?? {};
    if (c.paymentTerms !== undefined) rfq.paymentTerms = c.paymentTerms;
    if (c.deliveryTerms !== undefined) rfq.deliveryTerms = c.deliveryTerms;
    if (c.inspectionRequirements !== undefined) rfq.qualityRequirements = c.inspectionRequirements;
    rfq.customFields = {
      ...this.extras(rfq),
      ...(c.incoterms !== undefined && { incoterms: c.incoterms }),
      ...(dto.validityDays !== undefined && { validityDays: dto.validityDays }),
    } satisfies RFQExtras;
    if (dto.evaluationCriteria) {
      const weights = dto.evaluationCriteria;
      rfq.evaluationCriteria = (Object.keys(EVALUATION_LABELS) as EvaluationKey[]).map((key) => ({
        criterion: EVALUATION_LABELS[key],
        weightage: num(weights[key]),
        description: '',
      }));
    }
  }

  private evaluationWeights(rfq: RFQ): Record<EvaluationKey, number> | undefined {
    if (!rfq.evaluationCriteria?.length) return undefined;
    const weightOf = (key: EvaluationKey) =>
      num(rfq.evaluationCriteria.find((e) => e.criterion === EVALUATION_LABELS[key])?.weightage);
    return {
      price: weightOf('price'),
      quality: weightOf('quality'),
      deliveryTime: weightOf('deliveryTime'),
      paymentTerms: weightOf('paymentTerms'),
    };
  }

  private toView(rfq: RFQ, quotes: VendorQuotation[]): RFQView {
    const extras = this.extras(rfq);
    const awardedPONumber = rfq.awardedPONumber === 'PENDING' ? undefined : rfq.awardedPONumber;
    return {
      id: rfq.id,
      rfqNumber: rfq.rfqNumber,
      title: rfq.title,
      description: rfq.description || undefined,
      status: VIEW_STATUS[rfq.status] ?? 'Draft',
      prReference: rfq.prNumber || undefined,
      projectId: extras.projectId,
      department: rfq.department ?? '',
      requestedBy: rfq.buyerId,
      requestedByName: rfq.buyerName,
      createdDate: day(rfq.rfqDate),
      responseDeadline: day(rfq.submissionDeadline),
      requiredDeliveryDate: extras.requiredDeliveryDate ?? '',
      currency: extras.currency ?? companyCurrency(),
      estimatedBudget: rfq.estimatedTotal != null ? num(rfq.estimatedTotal) : undefined,
      items: (rfq.items ?? []).map((l) => ({
        id: this.lineId(l),
        itemId: l.itemId,
        itemCode: l.itemCode,
        itemName: l.itemName,
        description: l.description || undefined,
        quantity: num(l.quantity),
        unit: l.uom,
        specifications: l.specification || undefined,
        targetPrice: l.targetPrice ? num(l.targetPrice) : undefined,
        requiredDate: day(l.requiredDate),
      })),
      invitedVendors: (rfq.vendors ?? []).map((v) => ({
        vendorId: v.vendorId,
        vendorCode: v.vendorCode,
        vendorName: v.vendorName,
        email: v.email,
        sentAt: iso(v.sentDate),
      })),
      quotes: quotes.map((q) => this.quoteView(q, rfq)),
      awardedVendorId: rfq.awardedVendorId ?? undefined,
      awardedVendorName: rfq.awardedVendorName ?? undefined,
      awardedQuoteId: extras.awardedQuoteId,
      awardedAt: iso(rfq.awardedDate),
      awardedBy: extras.awardedBy,
      awardedByName: extras.awardedBy,
      convertedToPOId: rfq.awardedPOId ?? undefined,
      convertedToPONumber: awardedPONumber ?? undefined,
      notes:
        [rfq.notes, extras.cancelReason ? `Cancellation reason: ${extras.cancelReason}` : '']
          .filter(Boolean)
          .join('\n') || undefined,
      terms: rfq.termsAndConditions ?? undefined,
      validityDays: extras.validityDays,
      commercialTerms: {
        paymentTerms: rfq.paymentTerms || undefined,
        deliveryTerms: rfq.deliveryTerms || undefined,
        incoterms: extras.incoterms,
        inspectionRequirements: rfq.qualityRequirements || undefined,
      },
      evaluationCriteria: this.evaluationWeights(rfq),
      createdAt: iso(rfq.createdAt) ?? '',
      updatedAt: iso(rfq.updatedAt) ?? '',
    };
  }

  private async generateRFQNumber(): Promise<string> {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return nextDocumentNumber(this.rfqRepository, 'rfqNumber', {
      format: (next) => `RFQ-${year}${month}-${String(next).padStart(5, '0')}`,
    });
  }

  private async generateQuotationNumber(): Promise<string> {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return nextDocumentNumber(this.quotationRepository, 'quotationNumber', {
      format: (next) => `QUOT-${year}${month}-${String(next).padStart(5, '0')}`,
    });
  }
}
