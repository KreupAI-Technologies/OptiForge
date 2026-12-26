import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { announceEvent } from '../../../common/events/announce';
import { WorkflowEventType } from '../../workflow/events/event-types';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager } from 'typeorm';
import { nextSequentialNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { TransactionType } from '../entities/general-ledger.entity';
import { Invoice, InvoiceLine, InvoiceStatus, InvoiceType } from '../entities/invoice.entity';
import {
  PurchaseInvoice,
  PurchaseInvoiceStatus,
} from '../../procurement/entities/purchase-invoice.entity';
import { JournalEntry } from '../entities/journal-entry.entity';
import { Payment } from '../entities/payment.entity';
import { LedgerPostingService, PostingLine } from '../posting/ledger-posting.service';
import { inCompanyCurrency } from '../posting/company-currency-lines';
import { PostingKey } from '../posting/posting-keys';
import { INVOICE_VOUCHER } from '../books/voucher-types';
import { CreateInvoiceDto, UpdateInvoiceDto, InvoiceResponseDto } from '../dto';
import { PaymentReminderService } from './payment-reminder.service';
import { CreditControlService } from './credit-control.service';

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Statuses of a final invoice that is still owed. */
const OPEN = [
  InvoiceStatus.APPROVED,
  InvoiceStatus.SENT,
  InvoiceStatus.PARTIALLY_PAID,
  InvoiceStatus.OVERDUE,
];

/**
 * A line's tax: the amount the caller sent, else its rate applied to the line
 * net of discount. A line sent with only a taxRate used to go out untaxed.
 */
export function lineTax(line: {
  quantity: number;
  unitPrice: number;
  discountAmount?: number | null;
  taxRate?: number | null;
  taxAmount?: number | null;
}): number {
  if (line.taxAmount !== undefined && line.taxAmount !== null)
    return round2(Number(line.taxAmount));
  const rate = Number(line.taxRate || 0);
  if (!rate) return 0;
  const net = Number(line.quantity) * Number(line.unitPrice) - Number(line.discountAmount || 0);
  return round2((net * rate) / 100);
}

@Injectable()
export class InvoiceService {
  constructor(
    @InjectRepository(Invoice)
    private readonly invoiceRepository: Repository<Invoice>,
    @InjectRepository(InvoiceLine)
    private readonly invoiceLineRepository: Repository<InvoiceLine>,
    private readonly dataSource: DataSource,
    private readonly ledger: LedgerPostingService,
    @Optional() private readonly reminders?: PaymentReminderService,
    @Optional() private readonly credit?: CreditControlService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  /** invoice.created / invoice.sent for order tracking and notification rules. */
  private announceInvoice(type: WorkflowEventType, inv: InvoiceResponseDto | Invoice): void {
    const sales = String(inv.invoiceType ?? '')
      .toLowerCase()
      .includes('sales');
    announceEvent(
      this.events,
      type,
      {
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        invoiceType: inv.invoiceType,
        partyName: (inv as Invoice).partyName,
        ...(sales
          ? { customerId: (inv as Invoice).partyId }
          : { vendorId: (inv as Invoice).partyId }),
        orderId: sales ? ((inv as Invoice).referenceId ?? undefined) : undefined,
        totalAmount: Number(inv.totalAmount) || 0,
        taxAmount: Number(inv.taxAmount) || 0,
        dueDate: inv.dueDate,
        status: inv.status,
        type: sales ? 'sales' : 'purchase',
      },
      (inv as Invoice).companyId,
    );
  }

  /** A supplier bill is booked once: same vendor + same bill number on a live invoice is refused. */
  private async assertBillNotBooked(
    manager: EntityManager,
    partyId: string | undefined,
    partyInvoiceNumber: string | null | undefined,
    exceptId?: string,
  ): Promise<void> {
    const billNo = partyInvoiceNumber?.trim();
    if (!billNo || !partyId) return;
    const clash = await manager
      .createQueryBuilder(Invoice, 'i')
      .where('i.partyId = :partyId', { partyId })
      .andWhere('UPPER(i.partyInvoiceNumber) = UPPER(:billNo)', { billNo })
      .andWhere('i.status NOT IN (:...dead)', {
        dead: [InvoiceStatus.CANCELLED, InvoiceStatus.VOID],
      })
      .andWhere(exceptId ? 'i.id <> :exceptId' : '1=1', { exceptId })
      .getOne();
    if (clash) {
      throw new ConflictException(
        `Bill ${billNo} of this vendor is already booked as ${clash.invoiceNumber}`,
      );
    }
  }

  async create(createDto: CreateInvoiceDto): Promise<InvoiceResponseDto> {
    const id = await this.dataSource.transaction(async (manager) => {
      await this.assertBillNotBooked(manager, createDto.partyId, createDto.partyInvoiceNumber);
      const invoiceNumber = await this.generateInvoiceNumber(manager, createDto.invoiceType);

      // Lines are saved below with their computed amounts; cascading the raw
      // DTO lines from here inserted them without one.
      const { lines, ...header } = createDto;
      const invoice = manager.create(Invoice, {
        ...header,
        ...this.totals(createDto, lines),
        invoiceNumber,
        paidAmount: 0,
        status: InvoiceStatus.DRAFT,
      });

      const savedInvoice = await manager.save(Invoice, invoice);
      await this.saveLines(manager, savedInvoice.id, lines);
      return savedInvoice.id;
    });
    // Read after commit: the repository's own connection can't see the
    // transaction's rows before then.
    const created = await this.findOne(id);
    this.announceInvoice(WorkflowEventType.INVOICE_CREATED, created);
    return created;
  }

  /** Header totals from the lines; tax is what each line carries. */
  private totals(
    header: Partial<CreateInvoiceDto>,
    lines: CreateInvoiceDto['lines'],
  ): Pick<Invoice, 'subtotal' | 'taxAmount' | 'totalAmount' | 'balanceAmount'> {
    const subtotal = round2(
      lines.reduce(
        (sum, l) => sum + Number(l.quantity) * Number(l.unitPrice) - Number(l.discountAmount || 0),
        0,
      ),
    );
    const taxAmount = round2(lines.reduce((sum, l) => sum + lineTax(l), 0));
    const totalAmount = round2(
      subtotal +
        taxAmount +
        Number(header.shippingCharges || 0) +
        Number(header.otherCharges || 0) -
        Number(header.discountAmount || 0),
    );
    return { subtotal, taxAmount, totalAmount, balanceAmount: totalAmount };
  }

  private async saveLines(
    manager: EntityManager,
    invoiceId: string,
    lines: CreateInvoiceDto['lines'],
  ): Promise<void> {
    await manager.save(
      InvoiceLine,
      lines.map((lineDto, i) => {
        const amount = round2(lineDto.quantity * lineDto.unitPrice);
        const taxAmount = lineTax(lineDto);
        return manager.create(InvoiceLine, {
          ...lineDto,
          lineNumber: lineDto.lineNumber ?? i + 1,
          invoiceId,
          amount,
          taxAmount,
          totalAmount: round2(amount - (lineDto.discountAmount || 0) + taxAmount),
        });
      }),
    );
  }

  async findAll(filters?: any): Promise<InvoiceResponseDto[]> {
    const query = this.invoiceRepository.createQueryBuilder('invoice');

    if (filters?.status) {
      query.andWhere('invoice.status = :status', { status: filters.status });
    }

    if (filters?.invoiceType) {
      query.andWhere('invoice.invoiceType = :invoiceType', {
        invoiceType: filters.invoiceType,
      });
    }

    if (filters?.partyId) {
      query.andWhere('invoice.partyId = :partyId', {
        partyId: filters.partyId,
      });
    }

    if (filters?.startDate) {
      query.andWhere('invoice.invoiceDate >= :startDate', { startDate: filters.startDate });
    }

    if (filters?.endDate) {
      query.andWhere('invoice.invoiceDate <= :endDate', { endDate: filters.endDate });
    }

    query.orderBy('invoice.invoiceDate', 'DESC');
    const invoices = await query.getMany();
    return Promise.all(invoices.map((i) => this.findOne(i.id)));
  }

  /** Posted invoices still owed after their due date. */
  async getOverdue(invoiceType?: string): Promise<InvoiceResponseDto[]> {
    const today = new Date().toISOString().slice(0, 10);
    const query = this.invoiceRepository
      .createQueryBuilder('invoice')
      .where('invoice.dueDate < :today', { today })
      .andWhere('invoice.isPosted = true')
      .andWhere('invoice.balanceAmount > 0')
      .andWhere('invoice.status IN (:...statuses)', { statuses: OPEN })
      .orderBy('invoice.dueDate', 'ASC');
    if (invoiceType) {
      query.andWhere('invoice.invoiceType = :invoiceType', { invoiceType });
    }
    const invoices = await query.getMany();
    return Promise.all(invoices.map((i) => this.findOne(i.id)));
  }

  /**
   * Amounts still owed on posted invoices, by days past due (not yet due,
   * 1-30, 31-60, 61-90, over 90), in total and per party.
   */
  /**
   * Posted invoices of a type with something still owed. Supplier bills booked
   * through procurement (3-way matched) count as purchase invoices too.
   */
  async openItems(invoiceType: InvoiceType): Promise<
    Array<{
      documentNumber: string;
      partyId: string;
      partyName: string;
      dueDate: unknown;
      invoiceDate: unknown;
      balanceAmount: unknown;
    }>
  > {
    const rows = await this.invoiceRepository
      .createQueryBuilder('invoice')
      .where('invoice.invoiceType = :invoiceType', { invoiceType })
      .andWhere('invoice.isPosted = true')
      .andWhere('invoice.balanceAmount > 0')
      .andWhere('invoice.status IN (:...statuses)', { statuses: OPEN })
      .getMany();
    const open = rows.map((r) => ({
      documentNumber: r.invoiceNumber,
      partyId: r.partyId,
      partyName: r.partyName,
      dueDate: r.dueDate,
      invoiceDate: r.invoiceDate,
      balanceAmount: r.balanceAmount,
    }));
    if (invoiceType === InvoiceType.PURCHASE_INVOICE) {
      const bills = await this.dataSource
        .getRepository(PurchaseInvoice)
        .createQueryBuilder('b')
        .where('b.isPostedToAccounting = true')
        .andWhere('b.balanceAmount > 0')
        .andWhere('b.status IN (:...statuses)', {
          statuses: [
            PurchaseInvoiceStatus.POSTED,
            PurchaseInvoiceStatus.PARTIALLY_PAID,
            PurchaseInvoiceStatus.OVERDUE,
          ],
        })
        .getMany();
      for (const b of bills) {
        open.push({
          documentNumber: b.vendorInvoiceNumber || b.internalInvoiceNumber,
          partyId: b.vendorId,
          partyName: b.vendorName,
          dueDate: b.dueDate,
          invoiceDate: b.invoiceDate,
          balanceAmount: b.balanceAmount,
        });
      }
    }
    return open;
  }

  async getAgingReport(
    invoiceType = InvoiceType.SALES_INVOICE,
    asOf?: string,
  ): Promise<{
    asOfDate: string;
    invoiceType: string;
    totalOutstanding: number;
    totalOverdue: number;
    buckets: Array<{ key: string; label: string; count: number; amount: number }>;
    byParty: Array<{
      partyId: string;
      partyName: string;
      current: number;
      days1to30: number;
      days31to60: number;
      days61to90: number;
      over90: number;
      total: number;
      invoices: number;
    }>;
  }> {
    const asOfDate = (asOf || new Date().toISOString()).slice(0, 10);
    const open = await this.openItems(invoiceType);
    const keys = ['current', 'days1to30', 'days31to60', 'days61to90', 'over90'] as const;
    const labels = ['Not yet due', '1-30 days', '31-60 days', '61-90 days', 'Over 90 days'];
    const bucketOf = (due: string) => {
      const days = Math.floor((Date.parse(asOfDate) - Date.parse(due)) / 86_400_000);
      return days <= 0 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : days <= 90 ? 3 : 4;
    };
    const buckets = keys.map((key, i) => ({ key, label: labels[i], count: 0, amount: 0 }));
    const parties = new Map<string, any>();
    for (const inv of open) {
      const owed = round2(Number(inv.balanceAmount));
      const b = bucketOf(String(inv.dueDate ?? inv.invoiceDate).slice(0, 10));
      buckets[b].count++;
      buckets[b].amount = round2(buckets[b].amount + owed);
      const p = parties.get(inv.partyId) ?? {
        partyId: inv.partyId,
        partyName: inv.partyName,
        invoices: 0,
        total: 0,
        ...Object.fromEntries(keys.map((k) => [k, 0])),
      };
      p[keys[b]] = round2(p[keys[b]] + owed);
      p.total = round2(p.total + owed);
      p.invoices++;
      parties.set(inv.partyId, p);
    }
    const totalOutstanding = round2(buckets.reduce((s, b) => s + b.amount, 0));
    return {
      asOfDate,
      invoiceType,
      totalOutstanding,
      totalOverdue: round2(totalOutstanding - buckets[0].amount),
      buckets,
      byParty: [...parties.values()].sort((a, b) => b.total - a.total),
    };
  }

  async findOne(id: string): Promise<InvoiceResponseDto> {
    const invoice = await this.invoiceRepository.findOne({
      where: { id },
      relations: ['lines'],
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice with ID ${id} not found`);
    }

    return this.mapToResponseDto(invoice);
  }

  /** Edits a draft: header fields, and the lines (replaced) with totals recomputed. */
  async update(id: string, updateDto: UpdateInvoiceDto): Promise<InvoiceResponseDto> {
    await this.dataSource.transaction(async (manager) => {
      const invoice = await this.lock(manager, id);
      if (invoice.isPosted) {
        throw new BadRequestException('Cannot update posted invoice');
      }
      if (invoice.status !== InvoiceStatus.DRAFT) {
        throw new BadRequestException(
          `Only a draft invoice can be edited (this one is ${invoice.status})`,
        );
      }
      const {
        lines,
        invoiceType: _type,
        ...header
      } = updateDto as UpdateInvoiceDto & Record<string, unknown>;
      // Never from the body: numbers, money already received, workflow state.
      for (const k of [
        'id',
        'invoiceNumber',
        'companyId',
        'paidAmount',
        'balanceAmount',
        'subtotal',
        'taxAmount',
        'totalAmount',
        'status',
        'isPosted',
        'journalEntryId',
        'postedAt',
        'postedBy',
      ]) {
        delete (header as Record<string, unknown>)[k];
      }
      if (header.partyInvoiceNumber !== undefined || header.partyId !== undefined) {
        await this.assertBillNotBooked(
          manager,
          (header.partyId as string | undefined) ?? invoice.partyId,
          (header.partyInvoiceNumber as string | null | undefined) ?? invoice.partyInvoiceNumber,
          invoice.id,
        );
      }
      const merged = { ...invoice, ...header } as Invoice;
      let currentLines = lines;
      if (lines) {
        if (!lines.length) {
          throw new BadRequestException('An invoice needs at least one line');
        }
        await manager.delete(InvoiceLine, { invoiceId: id });
        await this.saveLines(manager, id, lines);
      } else {
        currentLines = (await manager.find(InvoiceLine, { where: { invoiceId: id } })) as any;
      }
      await manager.update(Invoice, { id }, {
        ...header,
        ...this.totals(merged as any, currentLines!),
      } as any);
    });
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    const invoice = await this.invoiceRepository.findOne({ where: { id } });
    if (!invoice) {
      throw new NotFoundException(`Invoice with ID ${id} not found`);
    }

    if (invoice.isPosted) {
      throw new BadRequestException('Cannot delete posted invoice');
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(InvoiceLine, { invoiceId: id });
      await manager.delete(Invoice, { id });
    });
  }

  async submit(id: string): Promise<InvoiceResponseDto> {
    await this.transition(id, [InvoiceStatus.DRAFT], InvoiceStatus.SUBMITTED, 'submit');
    return this.findOne(id);
  }

  /** Approving a sales invoice checks the customer's credit limit against open receivables. */
  async approve(id: string): Promise<InvoiceResponseDto> {
    await this.dataSource.transaction(async (manager) => {
      const invoice = await this.lock(manager, id);
      if (invoice.status !== InvoiceStatus.SUBMITTED) {
        throw new BadRequestException(`Cannot approve an invoice in status ${invoice.status}`);
      }
      await this.credit?.assertInvoiceWithinLimit(manager, invoice);
      await manager.update(Invoice, { id }, { status: InvoiceStatus.APPROVED });
    });
    return this.findOne(id);
  }

  /**
   * Posts an approved invoice to the ledger (GAP-14), in the same transaction
   * that marks it posted, so it posts exactly once. See posting-keys.ts for
   * the rules.
   */
  async postToGL(id: string, postedBy?: string): Promise<InvoiceResponseDto> {
    const actor = postedBy ?? TenantContext.current()?.username ?? 'system';
    await this.dataSource.transaction(async (manager) => {
      const invoice = await this.lock(manager, id);
      if (invoice.isPosted) {
        throw new BadRequestException('Invoice already posted');
      }
      if (invoice.status !== InvoiceStatus.APPROVED && invoice.status !== InvoiceStatus.SENT) {
        throw new BadRequestException(
          `Only an approved invoice can be posted (this one is ${invoice.status})`,
        );
      }
      invoice.lines = await manager.find(InvoiceLine, {
        where: { invoiceId: id },
        order: { lineNumber: 'ASC' },
      });
      const journal = await this.ledger.post(manager, {
        sourceType: 'Invoice',
        sourceId: invoice.id,
        reference: invoice.invoiceNumber,
        date: new Date(invoice.invoiceDate),
        description: `${invoice.invoiceType} ${invoice.invoiceNumber} - ${invoice.partyName}`,
        transactionType: TransactionType.INVOICE,
        voucherType: INVOICE_VOUCHER[invoice.invoiceType],
        lines: await this.postingLines(manager, invoice),
        postedBy: actor,
      });
      await manager.update(
        Invoice,
        { id },
        {
          isPosted: true,
          journalEntryId: journal.id,
          postedAt: new Date(),
          postedBy: actor,
        },
      );
    });
    return this.findOne(id);
  }

  /** Cancels an unposted, unpaid invoice. A posted one is corrected with a credit or debit note. */
  async cancel(id: string): Promise<InvoiceResponseDto> {
    await this.dataSource.transaction(async (manager) => {
      const invoice = await this.lock(manager, id);
      if (invoice.isPosted) {
        throw new BadRequestException(
          'A posted invoice cannot be cancelled; issue a credit note (sales) or debit note (purchase)',
        );
      }
      if (Number(invoice.paidAmount) > 0) {
        throw new BadRequestException('An invoice with payments cannot be cancelled');
      }
      if ([InvoiceStatus.CANCELLED, InvoiceStatus.VOID].includes(invoice.status)) {
        throw new BadRequestException(`Invoice is already ${invoice.status}`);
      }
      await manager.update(Invoice, { id }, { status: InvoiceStatus.CANCELLED });
    });
    return this.findOne(id);
  }

  /** Ledger lines for an invoice; amounts reconcile to its stored totals. */
  async postingLines(manager: EntityManager, invoice: Invoice): Promise<PostingLine[]> {
    const rate = Number(invoice.exchangeRate) || 1;
    return inCompanyCurrency(await this.documentLines(manager, invoice, rate), rate);
  }

  /** The same lines in the invoice's own currency. */
  private async documentLines(
    manager: EntityManager,
    invoice: Invoice,
    rate: number,
  ): Promise<PostingLine[]> {
    const party = {
      partyId: invoice.partyId,
      partyName: invoice.partyName,
      partyType: invoice.partyType,
    };
    const total = Number(invoice.totalAmount);
    const tax = Number(invoice.taxAmount || 0);
    const charges = Number(invoice.shippingCharges || 0) + Number(invoice.otherCharges || 0);
    const headerDiscount = Number(invoice.discountAmount || 0);
    const lineNet = (l: InvoiceLine) =>
      Number(l.quantity) * Number(l.unitPrice) - Number(l.discountAmount || 0);
    const lines = invoice.lines ?? [];
    const goods = lines.reduce((sum, l) => sum + lineNet(l), 0);
    if (Math.abs(goods + tax + charges - headerDiscount - total) > 0.05) {
      throw new BadRequestException(
        `Invoice ${invoice.invoiceNumber} lines do not add up to its total ${total}`,
      );
    }
    const project = invoice.projectId ?? undefined;

    switch (invoice.invoiceType) {
      case InvoiceType.SALES_INVOICE:
        return [
          { key: PostingKey.ACCOUNTS_RECEIVABLE, debit: total, ...party, project },
          ...lines.map((l) => ({
            ...(l.glAccountId ? { accountId: l.glAccountId } : { key: PostingKey.SALES_REVENUE }),
            credit: lineNet(l),
            description: l.description || l.productName,
            project,
          })),
          {
            key: PostingKey.SALES_REVENUE,
            credit: charges,
            description: 'Freight and other charges',
          },
          {
            key: PostingKey.SALES_DISCOUNT,
            debit: headerDiscount,
            description: 'Invoice discount',
          },
          ...this.outputTax(invoice).map((t) => ({ ...t, credit: t.amount })),
        ];
      case InvoiceType.CREDIT_NOTE:
        return [
          { key: PostingKey.ACCOUNTS_RECEIVABLE, credit: total, ...party, project },
          { key: PostingKey.SALES_RETURNS, debit: goods + charges - headerDiscount, project },
          ...this.outputTax(invoice).map((t) => ({ ...t, debit: t.amount })),
        ];
      case InvoiceType.PURCHASE_INVOICE: {
        // Receipts are valued in the company's currency.
        const value = await this.receivedValue(manager, invoice);
        const received = value === null ? null : value / rate;
        const out: PostingLine[] = [
          { key: PostingKey.ACCOUNTS_PAYABLE, credit: total, ...party, project },
          { key: PostingKey.GST_INPUT, debit: tax, description: 'GST input credit' },
          {
            key: PostingKey.PURCHASE_EXPENSE,
            debit: charges - headerDiscount,
            description: 'Freight, charges and discount',
          },
        ];
        if (received !== null) {
          // Clears what the goods receipt put into GRNI; any price difference is a variance.
          out.push(
            {
              key: PostingKey.GRNI,
              debit: received,
              description: 'Clear goods received not invoiced',
            },
            {
              key: PostingKey.PURCHASE_PRICE_VARIANCE,
              debit: goods - received,
              description: 'Purchase price variance',
            },
          );
        } else {
          out.push(
            ...lines.map((l) => ({
              ...(l.glAccountId
                ? { accountId: l.glAccountId }
                : { key: PostingKey.PURCHASE_EXPENSE }),
              debit: lineNet(l),
              description: l.description || l.productName,
              project,
            })),
          );
        }
        return out;
      }
      case InvoiceType.DEBIT_NOTE:
        return [
          { key: PostingKey.ACCOUNTS_PAYABLE, debit: total, ...party, project },
          { key: PostingKey.PURCHASE_RETURNS, credit: goods + charges - headerDiscount, project },
          { key: PostingKey.GST_INPUT, credit: tax, description: 'Reverse GST input credit' },
        ];
      default:
        throw new BadRequestException(`${invoice.invoiceType} does not post to the ledger`);
    }
  }

  /**
   * Output GST by component. A breakup naming CGST/SGST/IGST is used as is (it
   * must add up to the invoice tax); a single unsplit amount is IGST.
   */
  private outputTax(
    invoice: Invoice,
  ): Array<{ key: PostingKey; amount: number; description: string }> {
    const tax = Number(invoice.taxAmount || 0);
    const breakup = (invoice.taxBreakup ?? []).filter((t) => Number(t.taxAmount) !== 0);
    if (!breakup.length) {
      return [{ key: PostingKey.GST_OUTPUT_IGST, amount: tax, description: 'IGST output' }];
    }
    const sum = breakup.reduce((s, t) => s + Number(t.taxAmount), 0);
    if (Math.abs(sum - tax) > 0.05) {
      throw new BadRequestException(`Tax breakup (${sum}) does not match invoice tax (${tax})`);
    }
    return breakup.map((t) => {
      const name = String(t.taxName ?? '').toUpperCase();
      const key = name.includes('CGST')
        ? PostingKey.GST_OUTPUT_CGST
        : name.includes('SGST') || name.includes('UTGST')
          ? PostingKey.GST_OUTPUT_SGST
          : PostingKey.GST_OUTPUT_IGST;
      return { key, amount: Number(t.taxAmount), description: `${t.taxName} output` };
    });
  }

  /**
   * Value the goods receipt behind a purchase invoice put into GRNI, or null
   * when the invoice is not for received stock (services, expenses).
   */
  private async receivedValue(manager: EntityManager, invoice: Invoice): Promise<number | null> {
    if (!invoice.referenceId) {
      return null;
    }
    const receipt = await manager.findOne(JournalEntry, {
      where: { sourceType: 'Goods Receipt', sourceId: invoice.referenceId },
    });
    return receipt ? Number(receipt.totalDebit) : null;
  }

  private async lock(manager: EntityManager, id: string): Promise<Invoice> {
    const invoice = await manager.findOne(Invoice, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!invoice) {
      throw new NotFoundException(`Invoice with ID ${id} not found`);
    }
    return invoice;
  }

  private async transition(
    id: string,
    from: InvoiceStatus[],
    to: InvoiceStatus,
    action: string,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const invoice = await this.lock(manager, id);
      if (!from.includes(invoice.status)) {
        throw new BadRequestException(`Cannot ${action} an invoice in status ${invoice.status}`);
      }
      await manager.update(Invoice, { id }, { status: to });
    });
  }

  /**
   * Emails a final invoice to the customer: one queued message per recipient
   * (delivered by the reminders job), and an approved invoice becomes Sent.
   */
  async send(
    id: string,
    body: { to?: string[] | string; subject?: string; message?: string },
  ): Promise<InvoiceResponseDto & { queued: number }> {
    if (!this.reminders) {
      throw new BadRequestException('Email delivery is not configured');
    }
    const to = (Array.isArray(body?.to) ? body.to : String(body?.to ?? '').split(/[,;\s]+/))
      .map((e) => String(e).trim())
      .filter(Boolean);
    if (!to.length) {
      throw new BadRequestException('Give at least one recipient email');
    }
    const bad = to.filter((e) => !EMAIL.test(e));
    if (bad.length) {
      throw new BadRequestException(`Not an email address: ${bad.join(', ')}`);
    }
    const invoice = await this.invoiceRepository.findOne({ where: { id } });
    if (!invoice) {
      throw new NotFoundException(`Invoice with ID ${id} not found`);
    }
    if (!invoice.isPosted || ![...OPEN, InvoiceStatus.PAID].includes(invoice.status)) {
      throw new BadRequestException(
        `Only a posted invoice can be sent (this one is ${invoice.isPosted ? invoice.status : 'not posted'})`,
      );
    }
    const subject = body?.subject?.trim() || `Invoice ${invoice.invoiceNumber}`;
    const message =
      body?.message?.trim() ||
      `Please find invoice ${invoice.invoiceNumber} dated ${String(invoice.invoiceDate).slice(0, 10)} for ${invoice.currency || ''} ${round2(Number(invoice.totalAmount))}, due ${String(invoice.dueDate).slice(0, 10)}.`;
    for (const recipientEmail of to) {
      await this.reminders.create({
        targetType: 'invoice',
        targetId: invoice.id,
        channel: 'email',
        recipientEmail,
        subject,
        message,
      });
    }
    if (invoice.status === InvoiceStatus.APPROVED) {
      await this.invoiceRepository.update({ id }, { status: InvoiceStatus.SENT });
    }
    const sent = await this.findOne(id);
    this.announceInvoice(WorkflowEventType.INVOICE_SENT, sent);
    return { ...sent, queued: to.length };
  }

  /**
   * Voids an invoice. Unposted: cancelled. Posted and unpaid: a credit note
   * (debit note for a purchase invoice) for the full amount is posted against
   * it and the invoice is marked Void with nothing owed, in one transaction.
   */
  async void(id: string, reason: string): Promise<InvoiceResponseDto> {
    if (!reason?.trim()) {
      throw new BadRequestException('Give a reason for voiding the invoice');
    }
    const current = await this.invoiceRepository.findOne({ where: { id } });
    if (!current) {
      throw new NotFoundException(`Invoice with ID ${id} not found`);
    }
    if (!current.isPosted) {
      await this.cancel(id);
      await this.invoiceRepository.update(
        { id },
        { notes: [current.notes, `Cancelled: ${reason.trim()}`].filter(Boolean).join('\n') },
      );
      return this.findOne(id);
    }
    const actor = TenantContext.current()?.username ?? 'system';
    await this.dataSource.transaction(async (manager) => {
      const invoice = await this.lock(manager, id);
      if (Number(invoice.paidAmount) > 0) {
        throw new BadRequestException(
          'An invoice with payments cannot be voided; reverse the payments first, or issue a credit note for part of it',
        );
      }
      if (![...OPEN].includes(invoice.status)) {
        throw new BadRequestException(`Cannot void an invoice in status ${invoice.status}`);
      }
      const noteType =
        invoice.invoiceType === InvoiceType.PURCHASE_INVOICE
          ? InvoiceType.DEBIT_NOTE
          : InvoiceType.CREDIT_NOTE;
      if (
        ![InvoiceType.SALES_INVOICE, InvoiceType.PURCHASE_INVOICE].includes(invoice.invoiceType)
      ) {
        throw new BadRequestException(
          `A ${invoice.invoiceType} cannot be voided; issue the opposite note`,
        );
      }
      const lines = await manager.find(InvoiceLine, {
        where: { invoiceId: id },
        order: { lineNumber: 'ASC' },
      });
      const {
        id: _id,
        invoiceNumber: _n,
        lines: _l,
        createdAt: _c,
        updatedAt: _u,
        journalEntryId: _j,
        ...header
      } = invoice as Invoice & Record<string, unknown>;
      const note = await manager.save(
        Invoice,
        manager.create(Invoice, {
          ...header,
          invoiceType: noteType,
          invoiceNumber: await this.generateInvoiceNumber(manager, noteType),
          invoiceDate: new Date(),
          referenceId: invoice.id,
          referenceNumber: invoice.invoiceNumber,
          notes: `Voids ${invoice.invoiceNumber}: ${reason.trim()}`,
          status: InvoiceStatus.APPROVED,
          isPosted: false,
          paidAmount: 0,
          balanceAmount: 0,
          postedAt: null,
          postedBy: null,
        } as any),
      );
      await manager.save(
        InvoiceLine,
        lines.map(({ id: _lid, invoiceId: _iid, createdAt: _lc, updatedAt: _lu, ...l }) =>
          manager.create(InvoiceLine, { ...l, invoiceId: note.id }),
        ),
      );
      note.lines = await manager.find(InvoiceLine, { where: { invoiceId: note.id } });
      const journal = await this.ledger.post(manager, {
        sourceType: 'Invoice',
        sourceId: note.id,
        reference: note.invoiceNumber,
        date: new Date(),
        description: `${noteType} ${note.invoiceNumber} voiding ${invoice.invoiceNumber} - ${invoice.partyName}`,
        transactionType: TransactionType.INVOICE,
        voucherType: INVOICE_VOUCHER[note.invoiceType],
        lines: await this.postingLines(manager, note),
        postedBy: actor,
      });
      await manager.update(
        Invoice,
        { id: note.id },
        { isPosted: true, journalEntryId: journal.id, postedAt: new Date(), postedBy: actor },
      );
      await manager.update(
        Invoice,
        { id },
        {
          status: InvoiceStatus.VOID,
          balanceAmount: 0,
          notes: [invoice.notes, `Voided by ${note.invoiceNumber}: ${reason.trim()}`]
            .filter(Boolean)
            .join('\n'),
        },
      );
    });
    return this.findOne(id);
  }

  /** Receipts or payments allocated to an invoice, with the amount each settles. */
  async payments(id: string): Promise<
    Array<{
      id: string;
      paymentNumber: string;
      paymentDate: string;
      paymentMethod: string;
      reference: string | null;
      allocatedAmount: number;
      status: string;
      isPosted: boolean;
      notes: string | null;
      createdBy: string | null;
    }>
  > {
    const rows = await this.dataSource
      .getRepository(Payment)
      .createQueryBuilder('p')
      .where(`p."invoiceAllocations"::jsonb @> :alloc::jsonb`, {
        alloc: JSON.stringify([{ invoiceId: id }]),
      })
      .orderBy('p.paymentDate', 'ASC')
      .getMany();
    return rows.map((p) => ({
      id: p.id,
      paymentNumber: p.paymentNumber,
      paymentDate: String(p.paymentDate).slice(0, 10),
      paymentMethod: p.paymentMethod,
      reference: p.transactionReference || p.chequeNumber || p.referenceNumber || null,
      allocatedAmount: round2(
        (p.invoiceAllocations ?? [])
          .filter((a) => a.invoiceId === id)
          .reduce((s, a) => s + Number(a.allocatedAmount || 0), 0),
      ),
      status: p.status,
      isPosted: p.isPosted,
      notes: p.notes ?? null,
      createdBy: p.createdBy ?? null,
    }));
  }

  async getOutstandingBalance(partyId: string): Promise<any> {
    const result = await this.invoiceRepository
      .createQueryBuilder('invoice')
      .select('SUM(invoice.balanceAmount)', 'outstanding')
      .where('invoice.partyId = :partyId', { partyId })
      .andWhere('invoice.balanceAmount > 0')
      .getRawOne();

    return {
      partyId,
      outstandingBalance: result?.outstanding || 0,
    };
  }

  /** Consecutive per company and type, as GST requires; inside the creating transaction. */
  private generateInvoiceNumber(manager: EntityManager, invoiceType: string): Promise<string> {
    const prefix =
      { 'Sales Invoice': 'INV', 'Credit Note': 'CN', 'Debit Note': 'DN', 'Proforma Invoice': 'PI' }[
        invoiceType
      ] ?? 'BILL';
    const year = new Date().getFullYear();
    return nextSequentialNumber(manager, Invoice, 'invoiceNumber', {
      prefix: `${prefix}-${year}-`,
      width: 6,
    });
  }

  private mapToResponseDto(invoice: Invoice): InvoiceResponseDto {
    return {
      ...invoice,
      lines: invoice.lines?.map((line) => ({ ...line })) || [],
    } as any;
  }
}
