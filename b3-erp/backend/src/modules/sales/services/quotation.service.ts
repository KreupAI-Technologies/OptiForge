import { Injectable, NotFoundException, BadRequestException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThan, Repository } from 'typeorm';
import { Quotation, QuotationItem, QuotationStatus, MarginStatus } from '../entities/quotation.entity';
import { CreateQuotationDto, UpdateQuotationDto } from '../dto/quotation.dto';
import { PricingService } from './pricing.service';
import { Item } from '../../core/entities/item.entity';
import { TaxMaster } from '../../finance/entities/tax.entity';
import { nextDocumentNumber } from '../../../common/numbering';
import { OrderService } from './order.service';
import { OrderStatus } from '../entities/order.entity';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class QuotationService {
    private readonly MARGIN_WARNING_THRESHOLD = 0.25; // 25% for Warning
    private readonly MARGIN_CRITICAL_THRESHOLD = 0.15; // 15% for Critical (per TODO)

    constructor(
        @InjectRepository(Quotation)
        private readonly quotationRepository: Repository<Quotation>,
        @InjectRepository(QuotationItem)
        private readonly itemRepository: Repository<QuotationItem>,
        @InjectRepository(Item)
        private readonly coreItemRepository: Repository<Item>,
        @InjectRepository(TaxMaster)
        private readonly taxRepository: Repository<TaxMaster>,
        private readonly pricingService: PricingService,
        @Optional() private readonly orders?: OrderService,
    ) { }

    async findAll(filters: { status?: string; customerId?: string; search?: string } = {}): Promise<Quotation[]> {
        await this.expireOverdue();
        const where: any = {};
        if (filters.status) {
            where.status = In(String(filters.status).toLowerCase().replace(/ /g, '_').split(','));
        }
        if (filters.customerId) where.customerId = filters.customerId;
        let rows = await this.quotationRepository.find({
            where,
            relations: ['items'],
            order: { createdAt: 'DESC' },
        });
        const q = filters.search?.trim().toLowerCase();
        if (q) {
            rows = rows.filter((r) =>
                [r.quotationNumber, r.customerName, r.contactPerson].some((v) => v?.toLowerCase().includes(q)),
            );
        }
        return rows;
    }

    async findOne(id: string): Promise<Quotation> {
        await this.expireOverdue(id);
        const quotation = await this.quotationRepository.findOne({
            where: { id },
            relations: ['items'],
        });
        if (!quotation) {
            throw new NotFoundException(`Quotation with ID ${id} not found`);
        }
        return quotation;
    }

    async create(dto: CreateQuotationDto): Promise<Quotation> {
        const quotationNo = await this.generateQuotationNumber();
        const quotation = this.quotationRepository.create({
            ...dto,
            quotationNumber: quotationNo,
            quotationDate: new Date(dto.quotationDate),
            validUntil: new Date(dto.validUntil),
        });

        await this.calculateTotals(quotation);
        return await this.quotationRepository.save(quotation);
    }

    async update(id: string, dto: UpdateQuotationDto): Promise<Quotation> {
        const quotation = await this.findOne(id);
        if (quotation.status !== QuotationStatus.DRAFT) {
            throw new BadRequestException(
                `Quotation ${quotation.quotationNumber} is ${quotation.status.replace(/_/g, ' ')}; only drafts can be edited (revise it instead)`,
            );
        }
        // Status moves only through the lifecycle actions below.
        delete (dto as any).status;

        // Update basic fields
        Object.assign(quotation, {
            ...dto,
            quotationDate: new Date(dto.quotationDate),
            validUntil: new Date(dto.validUntil),
        });

        // Handle items update (simplified: replace all)
        if (dto.items) {
            await this.itemRepository.delete({ quotationId: id });
            quotation.items = dto.items.map(itemDto => this.itemRepository.create(itemDto));
        }

        await this.calculateTotals(quotation);
        return await this.quotationRepository.save(quotation);
    }

    async delete(id: string): Promise<void> {
        const quotation = await this.findOne(id);
        if (quotation.status !== QuotationStatus.DRAFT) {
            throw new BadRequestException('Only draft quotations can be deleted');
        }
        await this.quotationRepository.remove(quotation);
    }

    // ------------------------------------------------------------------------
    // Lifecycle: draft -> sent (or under_review first when the margin is
    // critical) -> accepted | rejected | expired; accepted -> converted to a
    // sales order. Expired and rejected quotations are revised into a new
    // draft. Each step checks the status in the same UPDATE.
    // ------------------------------------------------------------------------

    /** Sends to the customer; a critical-margin quotation needs approval first. */
    async send(id: string): Promise<Quotation> {
        const q = await this.findOne(id);
        if (!q.items?.length) throw new BadRequestException('Add at least one line before sending');
        if (this.day(q.validUntil) < this.today()) {
            throw new BadRequestException('The validity date has passed; change it before sending');
        }
        const next = q.marginStatus === MarginStatus.CRITICAL ? QuotationStatus.UNDER_REVIEW : QuotationStatus.SENT;
        return this.move(q, [QuotationStatus.DRAFT], next, 'send');
    }

    /** Clears a critical-margin quotation for sending. */
    async approve(id: string): Promise<Quotation> {
        const q = await this.findOne(id);
        return this.move(q, [QuotationStatus.UNDER_REVIEW], QuotationStatus.SENT, 'approve', {
            notes: this.note(q, 'Margin approved'),
        });
    }

    /** The customer accepted. */
    async accept(id: string, input: { customerReference?: string } = {}): Promise<Quotation> {
        const q = await this.findOne(id);
        return this.move(q, [QuotationStatus.SENT], QuotationStatus.ACCEPTED, 'accept', {
            notes: input.customerReference?.trim()
                ? this.note(q, `Accepted, customer reference ${input.customerReference.trim()}`)
                : this.note(q, 'Accepted by the customer'),
        });
    }

    /** The customer declined, or the margin review turned it down. */
    async reject(id: string, reason: string): Promise<Quotation> {
        if (!reason?.trim()) throw new BadRequestException('Give the reason');
        const q = await this.findOne(id);
        return this.move(q, [QuotationStatus.SENT, QuotationStatus.UNDER_REVIEW], QuotationStatus.REJECTED, 'reject', {
            notes: this.note(q, `Rejected: ${reason.trim()}`),
        });
    }

    /** Accepted quotation -> draft sales order with the same lines and prices. */
    async convert(id: string): Promise<{ quotation: Quotation; orderId: string; orderNumber: string }> {
        if (!this.orders) throw new BadRequestException('Sales orders are not available');
        const q = await this.findOne(id);
        if (q.status !== QuotationStatus.ACCEPTED) {
            throw new BadRequestException(
                `Quotation ${q.quotationNumber} is ${q.status.replace(/_/g, ' ')}; only accepted quotations become orders`,
            );
        }
        // Claim the conversion first so two clicks can't raise two orders.
        const claimed = await this.quotationRepository.update(
            { id, status: QuotationStatus.ACCEPTED },
            { status: QuotationStatus.CONVERTED },
        );
        if (!claimed.affected) throw new BadRequestException(`Quotation ${q.quotationNumber} changed meanwhile; reload`);
        try {
            const order = await this.orders.create({
                quotationId: q.id,
                quotationNumber: q.quotationNumber,
                customerId: q.customerId ?? '',
                customerName: q.customerName,
                contactPerson: q.contactPerson ?? '',
                currency: q.currency,
                paymentTerms: q.paymentTerms || 'Net 30',
                deliveryTerms: q.deliveryTerms || 'DAP',
                status: OrderStatus.DRAFT,
                items: q.items.map((it, i) => ({
                    id: '', // new line: the order assigns its own id
                    itemId: it.productId ?? '',
                    itemCode: it.productCode ?? '',
                    itemName: it.productName,
                    description: it.description,
                    quantity: Number(it.quantity),
                    unit: 'Nos',
                    unitPrice: Number(it.unitPrice),
                    discount: Number(it.discountPercentage) || 0,
                    discountType: 'percentage' as const,
                    taxRate: Number(it.taxRate) || 0,
                    taxAmount: 0,
                    lineTotal: 0,
                })),
            } as any);
            await this.quotationRepository.update({ id }, { convertedToOrderId: order.id });
            return { quotation: await this.findOne(id), orderId: order.id, orderNumber: order.orderNumber };
        } catch (err) {
            await this.quotationRepository.update({ id }, { status: QuotationStatus.ACCEPTED });
            throw err;
        }
    }

    /** A new draft revision of an expired or rejected quotation. */
    async revise(id: string): Promise<Quotation> {
        const q = await this.findOne(id);
        if (![QuotationStatus.EXPIRED, QuotationStatus.REJECTED].includes(q.status)) {
            throw new BadRequestException('Only expired or rejected quotations are revised; edit drafts directly');
        }
        const base = q.quotationNumber.replace(/-R\d+$/, '');
        const revision = (Number(q.revision) || 1) + 1;
        return this.copy(q, { quotationNumber: `${base}-R${revision}`, revision, notes: `Revision of ${q.quotationNumber}` });
    }

    /** A new draft with the same customer and lines. */
    async duplicate(id: string): Promise<Quotation> {
        const q = await this.findOne(id);
        return this.copy(q, { quotationNumber: await this.generateQuotationNumber(), revision: 1, notes: `Copied from ${q.quotationNumber}` });
    }

    private async copy(q: Quotation, patch: Pick<Quotation, 'quotationNumber' | 'revision' | 'notes'>): Promise<Quotation> {
        const span = Math.max(1, Math.round((this.day(q.validUntil).getTime() - this.day(q.quotationDate).getTime()) / 86_400_000));
        const today = this.today();
        const copy = this.quotationRepository.create({
            customerId: q.customerId,
            customerName: q.customerName,
            contactPerson: q.contactPerson,
            currency: q.currency,
            exchangeRate: q.exchangeRate,
            paymentTerms: q.paymentTerms,
            deliveryTerms: q.deliveryTerms,
            assignedUserId: q.assignedUserId,
            ...patch,
            quotationDate: today,
            validUntil: new Date(today.getTime() + span * 86_400_000),
            status: QuotationStatus.DRAFT,
            items: q.items.map((it) =>
                this.itemRepository.create({
                    productId: it.productId,
                    productCode: it.productCode,
                    productName: it.productName,
                    description: it.description,
                    quantity: it.quantity,
                    unitPrice: it.unitPrice,
                    discountPercentage: it.discountPercentage,
                    taxRate: it.taxRate,
                }),
            ),
        });
        await this.calculateTotals(copy);
        return this.quotationRepository.save(copy);
    }

    private async move(
        q: Quotation,
        from: QuotationStatus[],
        to: QuotationStatus,
        action: string,
        patch: Partial<Quotation> = {},
    ): Promise<Quotation> {
        if (!from.includes(q.status)) {
            throw new BadRequestException(
                `Quotation ${q.quotationNumber} is ${q.status.replace(/_/g, ' ')}; you cannot ${action} it now`,
            );
        }
        const moved = await this.quotationRepository.update({ id: q.id, status: In(from) }, { ...patch, status: to } as any);
        if (!moved.affected) throw new BadRequestException(`Quotation ${q.quotationNumber} changed meanwhile; reload`);
        return this.findOne(q.id);
    }

    /** Quotations still open past their validity date lapse. */
    private async expireOverdue(id?: string): Promise<void> {
        await this.quotationRepository.update(
            {
                ...(id ? { id } : {}),
                status: In([QuotationStatus.SENT, QuotationStatus.UNDER_REVIEW]),
                validUntil: LessThan(this.today()),
            },
            { status: QuotationStatus.EXPIRED },
        );
    }

    private note(q: Quotation, line: string): string {
        return [q.notes, `${this.today().toISOString().slice(0, 10)}: ${line}`].filter(Boolean).join('\n');
    }

    private today(): Date {
        return this.day(new Date());
    }

    private day(d: Date | string): Date {
        const x = new Date(d);
        return new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()));
    }

    private async calculateTotals(quotation: Quotation): Promise<void> {
        let subtotal = 0;
        let totalTax = 0;
        let totalDiscount = 0;
        let totalCost = 0;

        for (const item of quotation.items) {
            // Get core item for cost data
            // The line names its item by id, or (typed or priced lines) by code.
            const coreItem = UUID.test(String(item.productId ?? ''))
                ? await this.coreItemRepository.findOne({ where: { id: item.productId } })
                : item.productCode
                  ? await this.coreItemRepository.findOne({ where: { itemCode: item.productCode } })
                  : null;
            const unitCost = coreItem ? Number(coreItem.averageCost || coreItem.standardCost || 0) : 0;
            item.unitCost = unitCost;

            const lineSubtotal = Number(item.quantity) * Number(item.unitPrice);
            const lineDiscount = lineSubtotal * (Number(item.discountPercentage || 0) / 100);
            const lineTaxable = lineSubtotal - lineDiscount;
            const lineTax = lineTaxable * (Number(item.taxRate || 0) / 100);
            const lineTotal = lineTaxable + lineTax;

            const lineCost = Number(item.quantity) * unitCost;
            const lineMargin = lineTaxable - lineCost;
            item.marginPercentage = lineTaxable > 0 ? (lineMargin / lineTaxable) * 100 : 0;
            item.totalAmount = lineTotal;

            subtotal += lineSubtotal;
            totalTax += lineTax;
            totalDiscount += lineDiscount;
            totalCost += lineCost;
        }

        quotation.subtotal = subtotal;
        quotation.taxAmount = totalTax;
        quotation.discountAmount = totalDiscount;
        quotation.totalAmount = subtotal - totalDiscount + totalTax;

        const totalTaxable = subtotal - totalDiscount;
        const overallMargin = totalTaxable > 0 ? (totalTaxable - totalCost) / totalTaxable : 0;
        quotation.overallMarginPercentage = overallMargin * 100;

        if (overallMargin < this.MARGIN_CRITICAL_THRESHOLD) {
            quotation.marginStatus = MarginStatus.CRITICAL;
        } else if (overallMargin < this.MARGIN_WARNING_THRESHOLD) {
            quotation.marginStatus = MarginStatus.WARNING;
        } else {
            quotation.marginStatus = MarginStatus.HEALTHY;
        }
    }

    private async generateQuotationNumber(): Promise<string> {
        const date = new Date();
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        return nextDocumentNumber(this.quotationRepository, 'quotationNumber', {
          format: (next) => {
            return `QTN-${year}${month}-${String(next).padStart(4, '0')}`;
          },
        });
    }
}
