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
import {
  CreatePurchaseInvoiceDto,
  UpdatePurchaseInvoiceDto,
  PurchaseInvoiceResponseDto,
} from '../dto';
import { nextDocumentNumber } from '../../../common/numbering';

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

    const subtotal = createDto.items.reduce((sum, item) => sum + item.lineTotal, 0);
    const totalTaxAmount = createDto.items.reduce((sum, item) => sum + item.taxAmount, 0);
    const totalAmount = subtotal + totalTaxAmount;

    const invoice = this.invoiceRepository.create({
      ...createDto,
      internalInvoiceNumber,
      subtotal,
      totalTaxAmount,
      totalAmount,
      balanceAmount: totalAmount,
      status: PurchaseInvoiceStatus.DRAFT,
      matchingStatus: MatchingStatus.NOT_MATCHED,
    });

    const saved = await this.invoiceRepository.save(invoice);
    return this.mapToResponse(saved);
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

    Object.assign(invoice, updateDto);
    const updated = await this.invoiceRepository.save(invoice);
    return this.mapToResponse(updated);
  }

  async remove(id: string): Promise<void> {
    await this.invoiceRepository.delete(id);
  }

  async performThreeWayMatching(id: string): Promise<any> {
    const invoice = await this.invoiceRepository.findOne({ where: { id } });
    if (!invoice) {
      throw new NotFoundException(`Purchase Invoice with ID ${id} not found`);
    }

    // Placeholder for 3-way matching logic
    // In production, this would compare PO, GRN, and Invoice
    const matchingResult = {
      isMatched: true,
      matchingStatus: MatchingStatus.THREE_WAY_MATCHED,
      variances: [],
      exceptions: [],
    };

    invoice.isMatched = matchingResult.isMatched;
    invoice.matchingStatus = matchingResult.matchingStatus;
    invoice.matchedAt = new Date();
    invoice.status = PurchaseInvoiceStatus.MATCHED;

    const updated = await this.invoiceRepository.save(invoice);
    return {
      invoice: this.mapToResponse(updated),
      matchingDetails: matchingResult,
    };
  }

  async approve(id: string, approverData: any): Promise<PurchaseInvoiceResponseDto> {
    const invoice = await this.invoiceRepository.findOne({ where: { id } });
    if (!invoice) {
      throw new NotFoundException(`Purchase Invoice with ID ${id} not found`);
    }

    invoice.status = PurchaseInvoiceStatus.APPROVED;
    invoice.isApproved = true;
    invoice.approvedBy = approverData.approvedBy;
    invoice.approverName = approverData.approverName;
    invoice.approvedAt = new Date();
    invoice.approvalNotes = approverData.notes;

    const updated = await this.invoiceRepository.save(invoice);
    return this.mapToResponse(updated);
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
        },
      );
    });
    return this.findOne(id);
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

    const goods: PostingLine[] = receipts.length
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

  async getPendingInvoices(): Promise<any[]> {
    const invoices = await this.invoiceRepository.find({
      where: [
        { status: PurchaseInvoiceStatus.SUBMITTED },
        { status: PurchaseInvoiceStatus.UNDER_VERIFICATION },
        { status: PurchaseInvoiceStatus.MATCHED },
      ],
    });

    return invoices.map((inv) => ({
      id: inv.id,
      internalInvoiceNumber: inv.internalInvoiceNumber,
      vendorInvoiceNumber: inv.vendorInvoiceNumber,
      invoiceDate: inv.invoiceDate,
      dueDate: inv.dueDate,
      vendorName: inv.vendorName,
      totalAmount: inv.totalAmount,
      balanceAmount: inv.balanceAmount,
      status: inv.status,
      matchingStatus: inv.matchingStatus,
    }));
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
    };
  }
}
