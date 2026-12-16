import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager } from 'typeorm';
import { nextSequentialNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { TransactionType } from '../entities/general-ledger.entity';
import { Invoice, InvoiceLine, InvoiceStatus, InvoiceType } from '../entities/invoice.entity';
import { JournalEntry } from '../entities/journal-entry.entity';
import { LedgerPostingService, PostingLine } from '../posting/ledger-posting.service';
import { PostingKey } from '../posting/posting-keys';
import { CreateInvoiceDto, UpdateInvoiceDto, InvoiceResponseDto } from '../dto';

@Injectable()
export class InvoiceService {
  constructor(
    @InjectRepository(Invoice)
    private readonly invoiceRepository: Repository<Invoice>,
    @InjectRepository(InvoiceLine)
    private readonly invoiceLineRepository: Repository<InvoiceLine>,
    private readonly dataSource: DataSource,
    private readonly ledger: LedgerPostingService,
  ) {}

  async create(createDto: CreateInvoiceDto): Promise<InvoiceResponseDto> {
    const id = await this.dataSource.transaction(async (manager) => {
      // Calculate totals
      const subtotal = createDto.lines.reduce(
        (sum, line) => sum + line.quantity * line.unitPrice - (line.discountAmount || 0),
        0,
      );
      const taxAmount = createDto.lines.reduce((sum, line) => sum + (line.taxAmount || 0), 0);
      const totalAmount =
        subtotal +
        taxAmount +
        (createDto.shippingCharges || 0) +
        (createDto.otherCharges || 0) -
        (createDto.discountAmount || 0);

      const invoiceNumber = await this.generateInvoiceNumber(manager, createDto.invoiceType);

      // Lines are saved below with their computed amounts; cascading the raw
      // DTO lines from here inserted them without one.
      const { lines: _lines, ...header } = createDto;
      const invoice = manager.create(Invoice, {
        ...header,
        invoiceNumber,
        subtotal,
        taxAmount,
        totalAmount,
        balanceAmount: totalAmount,
        paidAmount: 0,
        status: InvoiceStatus.DRAFT,
      });

      const savedInvoice = await manager.save(Invoice, invoice);

      // Create invoice lines
      const lines = createDto.lines.map((lineDto) => {
        const amount = lineDto.quantity * lineDto.unitPrice;
        const totalAmount = amount - (lineDto.discountAmount || 0) + (lineDto.taxAmount || 0);

        return manager.create(InvoiceLine, {
          ...lineDto,
          invoiceId: savedInvoice.id,
          amount,
          totalAmount,
        });
      });

      await manager.save(InvoiceLine, lines);
      return savedInvoice.id;
    });
    // Read after commit: the repository's own connection can't see the
    // transaction's rows before then.
    return this.findOne(id);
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

    query.orderBy('invoice.invoiceDate', 'DESC');
    const invoices = await query.getMany();
    return Promise.all(invoices.map((i) => this.findOne(i.id)));
  }

  async getOverdue(): Promise<InvoiceResponseDto[]> {
    const today = new Date();
    const invoices = await this.invoiceRepository
      .createQueryBuilder('invoice')
      .where('invoice.dueDate < :today', { today })
      .andWhere('invoice.balanceAmount > 0')
      .andWhere('invoice.status IN (:...statuses)', {
        statuses: [InvoiceStatus.SENT, InvoiceStatus.PARTIALLY_PAID],
      })
      .getMany();

    return Promise.all(invoices.map((i) => this.findOne(i.id)));
  }

  async getAgingReport(invoiceType?: string): Promise<any> {
    // Placeholder for aging report logic
    return {
      reportDate: new Date(),
      invoiceType,
      ageingBuckets: [
        { range: '0-30 days', count: 0, amount: 0 },
        { range: '31-60 days', count: 0, amount: 0 },
        { range: '61-90 days', count: 0, amount: 0 },
        { range: '90+ days', count: 0, amount: 0 },
      ],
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

  async update(id: string, updateDto: UpdateInvoiceDto): Promise<InvoiceResponseDto> {
    const invoice = await this.invoiceRepository.findOne({ where: { id } });
    if (!invoice) {
      throw new NotFoundException(`Invoice with ID ${id} not found`);
    }

    if (invoice.isPosted) {
      throw new BadRequestException('Cannot update posted invoice');
    }

    // Implementation similar to create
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

  async approve(id: string): Promise<InvoiceResponseDto> {
    await this.transition(id, [InvoiceStatus.SUBMITTED], InvoiceStatus.APPROVED, 'approve');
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
        const received = await this.receivedValue(manager, invoice);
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
