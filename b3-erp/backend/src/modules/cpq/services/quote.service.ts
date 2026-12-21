import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  Quote,
  QuoteItem,
  QuoteStatus,
  QuoteTemplate,
  QuoteVersion,
} from '../entities/quote.entity';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { OrderService } from '../../sales/services/order.service';
import { CPQApprovalMatrixRule } from '../entities/cpq-advanced.entity';
import { signedInUserHoldsRole } from '../../hr/expenses/role-check';
import {
  QuoteFigures,
  RequiredSignoff,
  Signoff,
  describeSignoffs,
  matchingRules,
  matrixPriority,
  outstandingSignoffs,
  requiredSignoffs,
} from './approval-matrix';
import { CPQSettings } from '../entities/cpq-settings.entity';
import { CPQApprovalItem } from '../entities/cpq-approval-item.entity';
import { closeApprovalItems, openApprovalItem } from './approval-inbox';
import { discountProblem, quoteDefaults } from './quote-defaults';
import { QuoteVersionRow, versionRows } from './quote-version-rows';
import { numberFormat } from './cpq-numbering';

@Injectable()
export class QuoteService {
  constructor(
    @InjectRepository(Quote)
    private quoteRepository: Repository<Quote>,
    @InjectRepository(QuoteItem)
    private quoteItemRepository: Repository<QuoteItem>,
    @InjectRepository(QuoteTemplate)
    private templateRepository: Repository<QuoteTemplate>,
    @InjectRepository(QuoteVersion)
    private versionRepository: Repository<QuoteVersion>,
    @Optional()
    @InjectRepository(CPQSettings)
    private settingsRepository?: Repository<CPQSettings>,
    @Optional() private readonly orders?: OrderService,
    @Optional()
    @InjectRepository(CPQApprovalItem)
    private approvalItems?: Repository<CPQApprovalItem>,
    @Optional()
    @InjectRepository(CPQApprovalMatrixRule)
    private matrixRepository?: Repository<CPQApprovalMatrixRule>,
    @Optional() private readonly dataSource?: DataSource,
  ) {}

  // Quotes
  async create(
    companyId: string,
    data: Partial<Quote>,
    items?: Partial<QuoteItem>[],
  ): Promise<Quote> {
    const rules = await this.rules(companyId);
    const problem = discountProblem(rules, data.discountPercentage, items ?? []);
    if (problem) throw new BadRequestException(problem);
    const quoteNumber = await this.generateQuoteNumber(companyId);

    const quote = this.quoteRepository.create({
      ...data,
      ...quoteDefaults(data, rules),
      companyId,
      quoteNumber,
      status: QuoteStatus.DRAFT,
      createdBy: TenantContext.current()?.username ?? data.createdBy,
      quoteDate: data.quoteDate || new Date(),
    });

    const savedQuote = await this.quoteRepository.save(quote);

    if (items && items.length > 0) {
      const quoteItems = items.map((item, index) =>
        this.quoteItemRepository.create({
          ...item,
          companyId,
          quoteId: savedQuote.id,
          lineNumber: index + 1,
        }),
      );
      await this.quoteItemRepository.save(quoteItems);
      await this.recalculateTotals(savedQuote.id);
    }

    return this.findOne(companyId, savedQuote.id);
  }

  async findAll(
    companyId: string,
    filters?: {
      status?: QuoteStatus;
      customerId?: string;
      fromDate?: string;
      toDate?: string;
      assignedTo?: string;
    },
  ): Promise<Quote[]> {
    const query = this.quoteRepository
      .createQueryBuilder('quote')
      .where('quote.companyId = :companyId', { companyId })
      .orderBy('quote.createdAt', 'DESC');

    if (filters?.status) {
      query.andWhere('quote.status = :status', { status: filters.status });
    }
    if (filters?.customerId) {
      query.andWhere('quote.customerId = :customerId', {
        customerId: filters.customerId,
      });
    }
    if (filters?.fromDate) {
      query.andWhere('quote.quoteDate >= :fromDate', { fromDate: filters.fromDate });
    }
    if (filters?.toDate) {
      query.andWhere('quote.quoteDate <= :toDate', { toDate: filters.toDate });
    }
    if (filters?.assignedTo) {
      query.andWhere('quote.assignedTo = :assignedTo', {
        assignedTo: filters.assignedTo,
      });
    }

    return query.getMany();
  }

  async findOne(companyId: string, id: string): Promise<Quote> {
    const quote = await this.quoteRepository.findOne({
      where: { id, companyId },
    });
    if (!quote) {
      throw new NotFoundException(`Quote with ID ${id} not found`);
    }
    return quote;
  }

  async findItems(quoteId: string): Promise<QuoteItem[]> {
    return this.quoteItemRepository.find({
      where: { quoteId },
      order: { lineNumber: 'ASC' },
    });
  }

  async update(companyId: string, id: string, data: Partial<Quote>): Promise<Quote> {
    const quote = await this.findOne(companyId, id);
    if (quote.status !== QuoteStatus.DRAFT) {
      throw new BadRequestException(
        `Quote ${quote.quoteNumber} is ${quote.status}; only drafts can be edited (create a new version instead)`,
      );
    }
    const {
      status: _s,
      quoteNumber: _n,
      companyId: _c,
      approvedBy: _a,
      approvedAt: _at,
      sentAt: _sa,
      sentBy: _sb,
      convertedOrderId: _co,
      convertedAt: _ca,
      createdBy: _cb,
      approvalSignoffs: _so,
      ...editable
    } = data;
    if ('discountPercentage' in editable) {
      const problem = discountProblem(await this.rules(companyId), editable.discountPercentage);
      if (problem) throw new BadRequestException(problem);
    }
    Object.assign(quote, editable);
    await this.quoteRepository.save(quote);
    if ('discountPercentage' in editable) {
      // The quote's discount is derived from its lines on every recalculation,
      // so a quote-level discount is applied to every line; otherwise it would
      // be silently overwritten below.
      await this.quoteItemRepository.update(
        { quoteId: id },
        { discountPercentage: Number(editable.discountPercentage) || 0 },
      );
    }
    await this.recalculateTotals(id);
    return this.findOne(companyId, id);
  }

  async updateItems(
    companyId: string,
    quoteId: string,
    items: Partial<QuoteItem>[],
  ): Promise<QuoteItem[]> {
    const quote = await this.findOne(companyId, quoteId);
    if (quote.status !== QuoteStatus.DRAFT) {
      throw new BadRequestException(
        `Quote ${quote.quoteNumber} is ${quote.status}; only draft lines can change`,
      );
    }
    const problem = discountProblem(await this.rules(companyId), quote.discountPercentage, items);
    if (problem) throw new BadRequestException(problem);
    await this.quoteItemRepository.delete({ quoteId });

    const newItems = items.map((item, index) =>
      this.quoteItemRepository.create({
        ...item,
        companyId,
        quoteId,
        lineNumber: index + 1,
      }),
    );

    const savedItems = await this.quoteItemRepository.save(newItems);
    await this.recalculateTotals(quoteId);
    return savedItems;
  }

  async delete(companyId: string, id: string): Promise<void> {
    const quote = await this.findOne(companyId, id);
    if (quote.status !== QuoteStatus.DRAFT) {
      throw new BadRequestException('Only draft quotes can be deleted; cancel it instead');
    }
    await this.quoteItemRepository.delete({ quoteId: id });
    await this.quoteRepository.remove(quote);
  }

  // ------------------------------------------------------------------------
  // Lifecycle: draft -> pending approval -> approved | rejected; draft (when
  // no approval is needed) or approved -> sent -> accepted | declined;
  // accepted -> converted into a sales order (through the Sales order
  // service). Drafts, pending and rejected quotes can be cancelled. Each step
  // checks the expected status in the same UPDATE so two clicks can't both win.
  // ------------------------------------------------------------------------

  /** The company's CPQ settings (null when it has saved none or no repository is wired). */
  private async rules(companyId: string): Promise<CPQSettings | null> {
    return this.settingsRepository
      ? this.settingsRepository.findOne({ where: { companyId } })
      : null;
  }

  /** Whether the company's CPQ settings ask for approval before sending. */
  async needsApproval(companyId: string, quote: Quote): Promise<boolean> {
    if ((await this.matrixFor(companyId, quote)).required.length) return true;
    const settings = this.settingsRepository
      ? await this.settingsRepository.findOne({ where: { companyId } })
      : null;
    if (!settings) return false;
    const discount = Number(quote.discountPercentage) || 0;
    const total = Number(quote.totalAmount) || 0;
    if (
      settings.requireDiscountApproval &&
      discount > Number(settings.discountApprovalThreshold || 0)
    ) {
      return true;
    }
    if (settings.requireQuoteApproval) {
      const auto = Number(settings.autoApprovalThreshold) || 0;
      return !(auto > 0 && total <= auto);
    }
    return false;
  }

  async submitForApproval(companyId: string, id: string): Promise<Quote> {
    const quote = await this.findOne(companyId, id);
    await this.requireLines(quote);
    const moved = await this.move(
      companyId,
      quote,
      [QuoteStatus.DRAFT],
      QuoteStatus.PENDING_APPROVAL,
      'submit',
      {
        approvalSignoffs: [],
      },
    );
    const discount = Number(moved.discountPercentage) || 0;
    const matrix = await this.matrixFor(companyId, moved);
    const reasons = [
      discount > 0 ? `Discount ${discount.toFixed(2)}%` : null,
      matrix.required.length
        ? `Approval matrix (${matrix.rules.map((r) => r.name).join(', ')}): needs ${describeSignoffs(matrix.required)}`
        : null,
    ].filter(Boolean);
    await openApprovalItem(this.approvalItems, companyId, {
      category: discount > 0 ? 'discount' : 'quote',
      reference: moved.quoteNumber,
      recordId: moved.id,
      title: moved.name || `Quote ${moved.quoteNumber}`,
      customerName: moved.customerName,
      value: Number(moved.totalAmount) || 0,
      reason: reasons.length ? reasons.join('; ') : null,
      priority:
        ((p) => (p === 'critical' ? 'urgent' : p))(matrixPriority(matrix.rules)) ??
        (discount >= 20 ? 'high' : 'medium'),
    });
    return moved;
  }

  async approve(companyId: string, id: string, notes?: string): Promise<Quote> {
    const quote = await this.findOne(companyId, id);
    assertNotOwnRecord(quote as unknown as Record<string, unknown>);
    const matrix = await this.matrixFor(companyId, quote);
    if (matrix.required.length) return this.signOff(companyId, quote, matrix.required, notes);
    const moved = await this.move(
      companyId,
      quote,
      [QuoteStatus.PENDING_APPROVAL],
      QuoteStatus.APPROVED,
      'approve',
      {
        approvedBy: this.actor(),
        approvedAt: new Date(),
        ...(notes?.trim() ? { approvalNotes: notes.trim() } : {}),
      },
    );
    await closeApprovalItems(
      this.approvalItems,
      companyId,
      ['quote', 'discount'],
      quote.quoteNumber,
      'approved',
    );
    return moved;
  }

  async reject(companyId: string, id: string, notes: string): Promise<Quote> {
    if (!notes?.trim()) throw new BadRequestException('Give the reason for rejecting');
    const quote = await this.findOne(companyId, id);
    assertNotOwnRecord(quote as unknown as Record<string, unknown>);
    const matrix = await this.matrixFor(companyId, quote);
    if (matrix.required.length && !(await this.heldRole(matrix.required))) {
      throw new ForbiddenException(
        `Only an approver this quote needs can reject it: ${describeSignoffs(matrix.required)}`,
      );
    }
    const moved = await this.move(
      companyId,
      quote,
      [QuoteStatus.PENDING_APPROVAL],
      QuoteStatus.REJECTED,
      'reject',
      {
        approvalNotes: notes.trim(),
      },
    );
    await closeApprovalItems(
      this.approvalItems,
      companyId,
      ['quote', 'discount'],
      quote.quoteNumber,
      'rejected',
    );
    return moved;
  }

  async sendToCustomer(companyId: string, id: string): Promise<Quote> {
    const quote = await this.findOne(companyId, id);
    await this.requireLines(quote);
    const from =
      quote.status === QuoteStatus.DRAFT && (await this.needsApproval(companyId, quote))
        ? []
        : [QuoteStatus.DRAFT, QuoteStatus.APPROVED];
    if (!from.length) {
      throw new BadRequestException(
        `Quote ${quote.quoteNumber} needs approval before it is sent; submit it for approval`,
      );
    }
    const sentAt = new Date();
    const validity = Number(quote.validityDays) || 30;
    return this.move(companyId, quote, from, QuoteStatus.SENT, 'send', {
      sentAt,
      sentBy: this.actor(),
      expirationDate: quote.expirationDate ?? new Date(sentAt.getTime() + validity * 86_400_000),
    });
  }

  async recordCustomerResponse(
    companyId: string,
    id: string,
    accepted: boolean,
    feedback?: string,
  ): Promise<Quote> {
    const quote = await this.findOne(companyId, id);
    if (!accepted && !feedback?.trim()) {
      throw new BadRequestException('Record why the customer declined');
    }
    return this.move(
      companyId,
      quote,
      [QuoteStatus.SENT],
      accepted ? QuoteStatus.ACCEPTED : QuoteStatus.DECLINED,
      accepted ? 'accept' : 'decline',
      {
        customerResponseAt: new Date(),
        ...(feedback?.trim() ? { customerFeedback: feedback.trim() } : {}),
      },
    );
  }

  async cancel(companyId: string, id: string, reason: string): Promise<Quote> {
    if (!reason?.trim()) throw new BadRequestException('Give the reason for cancelling');
    const quote = await this.findOne(companyId, id);
    return this.move(
      companyId,
      quote,
      [QuoteStatus.DRAFT, QuoteStatus.PENDING_APPROVAL, QuoteStatus.APPROVED, QuoteStatus.REJECTED],
      QuoteStatus.CANCELLED,
      'cancel',
      {
        internalNotes: [quote.internalNotes, `Cancelled: ${reason.trim()}`]
          .filter(Boolean)
          .join('\n'),
      },
    );
  }

  /** Accepted quote -> draft sales order with the same lines and prices. */
  async convertToOrder(
    companyId: string,
    id: string,
  ): Promise<{ quote: Quote; orderId: string; orderNumber: string }> {
    if (!this.orders) throw new BadRequestException('Sales orders are not available');
    const quote = await this.findOne(companyId, id);
    if (quote.status !== QuoteStatus.ACCEPTED) {
      throw new BadRequestException(
        `Quote ${quote.quoteNumber} is ${quote.status}; only accepted quotes become orders`,
      );
    }
    const items = await this.findItems(id);
    // Claim the conversion first so two clicks can't raise two orders.
    const claimed = await this.quoteRepository.update(
      { id, companyId, status: QuoteStatus.ACCEPTED },
      { status: QuoteStatus.CONVERTED, convertedAt: new Date() },
    );
    if (!claimed.affected) {
      throw new ConflictException(`Quote ${quote.quoteNumber} changed meanwhile; reload`);
    }
    try {
      const order = await this.orders.create({
        customerId: quote.customerId,
        customerName: quote.customerName ?? '',
        contactPerson: quote.contactName ?? '',
        currency: quote.currency,
        paymentTerms: quote.paymentTerms || 'Net 30',
        deliveryTerms: quote.deliveryTerms || 'DAP',
        notes: `From CPQ quote ${quote.quoteNumber}`,
        items: items.map((it) => ({
          id: '',
          itemId: it.productId ?? '',
          itemCode: it.sku,
          itemName: it.name,
          description: it.description,
          quantity: Number(it.quantity),
          unit: it.unit || 'Nos',
          unitPrice: Number(it.unitPrice) || Number(it.listPrice),
          discount: Number(it.discountPercentage) || 0,
          discountType: 'percentage' as const,
          taxRate: Number(quote.taxPercentage) || 0,
          taxAmount: 0,
          lineTotal: 0,
        })),
      } as never);
      await this.quoteRepository.update({ id, companyId }, { convertedOrderId: order.id });
      return {
        quote: await this.findOne(companyId, id),
        orderId: order.id,
        orderNumber: order.orderNumber,
      };
    } catch (err) {
      await this.quoteRepository.update(
        { id, companyId },
        { status: QuoteStatus.ACCEPTED, convertedAt: null as unknown as Date },
      );
      throw err;
    }
  }

  /** A new draft quote with the same customer, terms and lines. */
  async duplicate(companyId: string, id: string): Promise<Quote> {
    const q = await this.findOne(companyId, id);
    const items = await this.findItems(id);
    return this.create(
      companyId,
      {
        name: q.name,
        customerId: q.customerId,
        customerName: q.customerName,
        contactId: q.contactId,
        contactName: q.contactName,
        opportunityId: q.opportunityId,
        currency: q.currency,
        validityDays: q.validityDays,
        taxPercentage: q.taxPercentage,
        shippingAmount: q.shippingAmount,
        billingAddress: q.billingAddress,
        shippingAddress: q.shippingAddress,
        paymentTerms: q.paymentTerms,
        deliveryTerms: q.deliveryTerms,
        termsAndConditions: q.termsAndConditions,
        notes: q.notes,
        internalNotes: `Copied from ${q.quoteNumber}`,
        assignedTo: q.assignedTo,
      },
      items.map((it) => this.copyLine(it)),
    );
  }

  private copyLine(it: QuoteItem): Partial<QuoteItem> {
    const { id: _id, quoteId: _q, quote: _quote, createdAt: _c, updatedAt: _u, ...rest } = it;
    return rest;
  }

  private async requireLines(quote: Quote): Promise<void> {
    const count = await this.quoteItemRepository.count({ where: { quoteId: quote.id } });
    if (!count)
      throw new BadRequestException(`Add at least one line to quote ${quote.quoteNumber}`);
  }

  /** Active approval-matrix rules that match this quote and the sign-offs they need. */
  async matrixFor(
    companyId: string,
    quote: Quote,
  ): Promise<{ rules: CPQApprovalMatrixRule[]; required: RequiredSignoff[] }> {
    if (!this.matrixRepository) return { rules: [], required: [] };
    const all = await this.matrixRepository.find({ where: { companyId, isActive: true } });
    const figures: QuoteFigures = {
      dealValue: Number(quote.totalAmount) || 0,
      discountPercent: Number(quote.discountPercentage) || 0,
      marginPercent: Number(quote.marginPercentage) || 0,
    };
    return { rules: matchingRules(all, figures), required: requiredSignoffs(all, figures) };
  }

  /** Sign-off status for the quote screen. */
  async approvalStatus(companyId: string, id: string) {
    const quote = await this.findOne(companyId, id);
    const matrix = await this.matrixFor(companyId, quote);
    const signoffs = quote.approvalSignoffs ?? [];
    return {
      rules: matrix.rules.map((r) => ({ id: r.id, name: r.name, priority: r.priority })),
      required: matrix.required,
      signoffs,
      outstanding: outstandingSignoffs(matrix.required, signoffs),
    };
  }

  private async heldRole(required: RequiredSignoff[]): Promise<string | null> {
    if (!this.dataSource) return null;
    for (const r of required) {
      if (await signedInUserHoldsRole(this.dataSource, r.role)) return r.role;
    }
    return null;
  }

  /**
   * Records the signed-in user's sign-off against the approval matrix; the
   * quote moves to Approved once every required role has its count of
   * different approvers. The row is locked so two sign-offs can't overwrite
   * each other.
   */
  private async signOff(
    companyId: string,
    quote: Quote,
    required: RequiredSignoff[],
    notes?: string,
  ): Promise<Quote> {
    const who = this.actor();
    const open = outstandingSignoffs(required, quote.approvalSignoffs ?? []);
    const role = await this.heldRole(open);
    if (!role) {
      throw new ForbiddenException(
        open.length
          ? `This quote still needs sign-off from ${describeSignoffs(open)}; you don't hold one of those roles`
          : `Quote ${quote.quoteNumber} has all its sign-offs`,
      );
    }
    let done = false;
    await this.quoteRepository.manager.transaction(async (m) => {
      const locked = await m.getRepository(Quote).findOne({
        where: { id: quote.id, companyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!locked || locked.status !== QuoteStatus.PENDING_APPROVAL) {
        throw new BadRequestException(`Quote ${quote.quoteNumber} is not waiting for approval`);
      }
      const signoffs: Signoff[] = locked.approvalSignoffs ?? [];
      if (signoffs.some((s) => s.by === who)) {
        throw new BadRequestException(
          'You have already signed off this quote; another approver is needed',
        );
      }
      const next: Signoff[] = [
        ...signoffs,
        {
          role,
          by: who,
          at: new Date().toISOString(),
          ...(notes?.trim() ? { notes: notes.trim() } : {}),
        },
      ];
      done = outstandingSignoffs(required, next).length === 0;
      await m.getRepository(Quote).update(
        { id: quote.id, companyId },
        done
          ? ({
              approvalSignoffs: next,
              status: QuoteStatus.APPROVED,
              approvedBy: who,
              approvedAt: new Date(),
              ...(notes?.trim() ? { approvalNotes: notes.trim() } : {}),
            } as never)
          : ({ approvalSignoffs: next } as never),
      );
    });
    if (done) {
      await closeApprovalItems(
        this.approvalItems,
        companyId,
        ['quote', 'discount'],
        quote.quoteNumber,
        'approved',
      );
    }
    return this.findOne(companyId, quote.id);
  }

  private async move(
    companyId: string,
    quote: Quote,
    from: QuoteStatus[],
    to: QuoteStatus,
    action: string,
    patch: Partial<Quote> = {},
  ): Promise<Quote> {
    if (!from.includes(quote.status)) {
      throw new BadRequestException(
        `Quote ${quote.quoteNumber} is ${quote.status}; you cannot ${action} it now`,
      );
    }
    const moved = await this.quoteRepository.update({ id: quote.id, companyId, status: In(from) }, {
      ...patch,
      status: to,
    } as never);
    if (!moved.affected) {
      throw new ConflictException(`Quote ${quote.quoteNumber} changed meanwhile; reload`);
    }
    return this.findOne(companyId, quote.id);
  }

  private actor(): string {
    return TenantContext.current()?.username ?? 'system';
  }

  // Versioning
  async createVersion(companyId: string, id: string, changeDescription?: string): Promise<Quote> {
    const createdBy = this.actor();
    const original = await this.findOne(companyId, id);
    const items = await this.findItems(id);

    // Save version snapshot
    const version = this.versionRepository.create({
      companyId,
      quoteId: id,
      versionNumber: original.version,
      changeDescription,
      snapshot: { ...original } as Record<string, unknown>,
      itemsSnapshot: items.map((item) => ({ ...item })) as Record<string, unknown>[],
      previousTotal: original.totalAmount,
      createdBy,
    });
    await this.versionRepository.save(version);

    // Create new version
    const {
      id: _,
      quoteNumber: _n,
      version: v,
      status: _s,
      approvedBy: _a,
      approvedAt: _aa,
      approvalNotes: _an,
      approvalSignoffs: _so,
      sentAt: _sa,
      sentBy: _sb,
      customerResponseAt: _cr,
      customerFeedback: _cf,
      convertedOrderId: _co,
      convertedAt: _ca,
      createdAt: _c,
      updatedAt: _u,
      expirationDate: _e,
      ...quoteData
    } = original;
    const newQuote = await this.create(
      companyId,
      {
        ...quoteData,
        version: v + 1,
        parentQuoteId: id,
        status: QuoteStatus.DRAFT,
        createdBy,
      },
      items.map((it) => this.copyLine(it)),
    );

    // Update version with new total
    version.newTotal = newQuote.totalAmount;
    version.changePercentage =
      Number(version.previousTotal) > 0
        ? ((Number(version.newTotal) - Number(version.previousTotal)) /
            Number(version.previousTotal)) *
          100
        : 0;
    await this.versionRepository.save(version);

    return newQuote;
  }

  /** Every quote that is part of a version chain, as rows for the versions screen. */
  async versionRows(
    companyId: string,
    filters: { quoteNumber?: string; status?: string } = {},
  ): Promise<QuoteVersionRow[]> {
    const quotes = await this.quoteRepository.find({
      where: { companyId },
      select: [
        'id',
        'quoteNumber',
        'version',
        'parentQuoteId',
        'customerName',
        'totalAmount',
        'status',
        'createdBy',
        'createdAt',
        'discountPercentage',
        'validityDays',
        'paymentTerms',
        'deliveryTerms',
      ],
    });
    const notes = await this.versionRepository.find({
      where: { companyId },
      select: ['quoteId', 'changeDescription'],
    });
    // Lines are matched through the company's quotes (older lines have no companyId).
    const counts = quotes.length
      ? await this.quoteItemRepository
          .createQueryBuilder('i')
          .select('i.quoteId', 'quoteId')
          .addSelect('COUNT(*)', 'n')
          .where('i.quoteId IN (:...ids)', { ids: quotes.map((q) => q.id) })
          .groupBy('i.quoteId')
          .getRawMany<{ quoteId: string; n: string }>()
      : [];
    const itemCounts = new Map(counts.map((c) => [c.quoteId, Number(c.n)]));
    return versionRows(quotes, notes, itemCounts).filter(
      (r) =>
        (!filters.quoteNumber ||
          r.quoteNumber === filters.quoteNumber ||
          r.versionQuoteNumber === filters.quoteNumber) &&
        (!filters.status || r.status === filters.status),
    );
  }

  async findVersions(companyId: string, quoteId: string): Promise<QuoteVersion[]> {
    return this.versionRepository.find({
      where: { companyId, quoteId },
      order: { versionNumber: 'DESC' },
    });
  }

  async compareVersions(
    companyId: string,
    versionId1: string,
    versionId2: string,
  ): Promise<{
    version1: QuoteVersion;
    version2: QuoteVersion;
    totalDifference: number;
    percentageChange: number;
    itemChanges: {
      type: 'added' | 'removed' | 'modified';
      item: unknown;
    }[];
  }> {
    const v1 = await this.versionRepository.findOne({
      where: { id: versionId1, companyId },
    });
    const v2 = await this.versionRepository.findOne({
      where: { id: versionId2, companyId },
    });

    if (!v1 || !v2) {
      throw new NotFoundException('Version not found');
    }

    const total1 = Number(v1.previousTotal) || 0;
    const total2 = Number(v2.newTotal) || 0;

    return {
      version1: v1,
      version2: v2,
      totalDifference: total2 - total1,
      percentageChange: total1 > 0 ? ((total2 - total1) / total1) * 100 : 0,
      itemChanges: [], // Simplified - would need more complex diff logic
    };
  }

  // Templates
  async createTemplate(companyId: string, data: Partial<QuoteTemplate>): Promise<QuoteTemplate> {
    if (data.isDefault) {
      await this.templateRepository.update({ companyId, isDefault: true }, { isDefault: false });
    }
    const template = this.templateRepository.create({
      ...data,
      companyId,
    });
    return this.templateRepository.save(template);
  }

  async findAllTemplates(
    companyId: string,
    filters?: { category?: string; isActive?: boolean },
  ): Promise<QuoteTemplate[]> {
    const query = this.templateRepository
      .createQueryBuilder('template')
      .where('template.companyId = :companyId', { companyId })
      .orderBy('template.isDefault', 'DESC')
      .addOrderBy('template.name', 'ASC');

    if (filters?.category) {
      query.andWhere('template.category = :category', { category: filters.category });
    }
    if (filters?.isActive !== undefined) {
      query.andWhere('template.isActive = :isActive', { isActive: filters.isActive });
    }

    return query.getMany();
  }

  async findTemplateById(companyId: string, id: string): Promise<QuoteTemplate> {
    const template = await this.templateRepository.findOne({
      where: { id, companyId },
    });
    if (!template) {
      throw new NotFoundException(`Template with ID ${id} not found`);
    }
    return template;
  }

  async createFromTemplate(
    companyId: string,
    templateId: string,
    data: Partial<Quote>,
  ): Promise<Quote> {
    const template = await this.findTemplateById(companyId, templateId);

    // Record template usage
    await this.templateRepository.update(
      { id: templateId },
      { usageCount: () => '"usageCount" + 1', lastUsedAt: new Date() },
    );

    return this.create(
      companyId,
      {
        ...data,
        paymentTerms: data.paymentTerms || template.defaultPaymentTerms,
        deliveryTerms: data.deliveryTerms || template.defaultDeliveryTerms,
        termsAndConditions: data.termsAndConditions || template.defaultTermsAndConditions,
        validityDays: data.validityDays || template.defaultValidityDays,
      },
      template.defaultItems?.map((item) => ({
        productId: item.productId,
        sku: item.sku,
        name: item.name,
        quantity: item.quantity,
        discountPercentage: item.discountPercentage || 0,
      })),
    );
  }

  async updateTemplate(
    companyId: string,
    id: string,
    data: Partial<QuoteTemplate>,
  ): Promise<QuoteTemplate> {
    if (data.isDefault) {
      await this.templateRepository.update({ companyId, isDefault: true }, { isDefault: false });
    }
    const template = await this.findTemplateById(companyId, id);
    Object.assign(template, data);
    return this.templateRepository.save(template);
  }

  async deleteTemplate(companyId: string, id: string): Promise<void> {
    const template = await this.findTemplateById(companyId, id);
    await this.templateRepository.remove(template);
  }

  async toggleTemplateFavorite(companyId: string, id: string): Promise<QuoteTemplate> {
    const template = await this.findTemplateById(companyId, id);
    template.isFavorite = !template.isFavorite;
    return this.templateRepository.save(template);
  }

  // Quote Comparison
  async compareQuotes(
    companyId: string,
    quoteIds: string[],
  ): Promise<{
    quotes: Quote[];
    comparison: {
      field: string;
      values: { quoteId: string; value: unknown }[];
    }[];
  }> {
    const quotes = await Promise.all(quoteIds.map((id) => this.findOne(companyId, id)));

    const comparisonFields = [
      'totalAmount',
      'discountPercentage',
      'marginPercentage',
      'validityDays',
    ];

    const comparison = comparisonFields.map((field) => ({
      field,
      values: quotes.map((q) => ({
        quoteId: q.id,
        value: (q as unknown as Record<string, unknown>)[field],
      })),
    }));

    return { quotes, comparison };
  }

  // Helpers
  private async recalculateTotals(quoteId: string): Promise<void> {
    const items = await this.quoteItemRepository.find({
      where: { quoteId },
    });

    let subtotal = 0;
    let totalDiscount = 0;
    let marginAmount = 0;

    for (const item of items) {
      const price = Number(item.listPrice) || Number(item.unitPrice) || 0;
      const itemSubtotal = price * Number(item.quantity);
      const itemDiscount = itemSubtotal * ((Number(item.discountPercentage) || 0) / 100);
      const extended = itemSubtotal - itemDiscount;
      const cost = (Number(item.costPrice) || 0) * Number(item.quantity);
      const margin = cost > 0 ? extended - cost : Number(item.marginAmount) || 0;
      subtotal += itemSubtotal;
      totalDiscount += itemDiscount;
      marginAmount += margin;
      await this.quoteItemRepository.update(item.id, {
        listPrice: price,
        unitPrice: price * (1 - (Number(item.discountPercentage) || 0) / 100),
        discountAmount: itemDiscount,
        extendedPrice: extended,
        marginAmount: margin,
        marginPercentage: extended > 0 ? (margin / extended) * 100 : 0,
      });
    }

    const quote = await this.quoteRepository.findOne({ where: { id: quoteId } });
    if (quote) {
      const subtotalAfterDiscount = subtotal - totalDiscount;
      const taxAmount = subtotalAfterDiscount * (Number(quote.taxPercentage) / 100);
      const totalAmount = subtotalAfterDiscount + taxAmount + Number(quote.shippingAmount || 0);

      await this.quoteRepository.update(quoteId, {
        subtotal,
        totalDiscount,
        taxAmount,
        totalAmount,
        marginAmount,
        marginPercentage: subtotal > 0 ? (marginAmount / subtotal) * 100 : 0,
        discountPercentage: subtotal > 0 ? (totalDiscount / subtotal) * 100 : 0,
      });
    }
  }

  private async generateQuoteNumber(companyId: string): Promise<string> {
    const settings = await this.settingsRepository?.findOne({ where: { companyId } });
    return nextDocumentNumber(this.quoteRepository, 'quoteNumber', {
      companyId,
      format: numberFormat(settings?.numberingSchemes, 'quote', settings?.quoteNumberPrefix),
    });
  }
}
