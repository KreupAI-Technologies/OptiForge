import { Injectable, NotFoundException, BadRequestException, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { announceEvent } from '../../../common/events/announce';
import { WorkflowEventType } from '../../workflow/events/event-types';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager, In } from 'typeorm';
import { foldExtraFields } from '../../../common/validation/extra-fields';
import { nextSequentialNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { BankAccount } from '../entities/bank-account.entity';
import { TransactionType } from '../entities/general-ledger.entity';
import { Invoice, InvoiceStatus, InvoiceType } from '../entities/invoice.entity';
import {
  PurchaseInvoice,
  PurchaseInvoiceStatus,
} from '../../procurement/entities/purchase-invoice.entity';
import { Payment, PaymentMethod, PaymentStatus, PaymentType } from '../entities/payment.entity';
import { LedgerPostingService, PostingLine } from '../posting/ledger-posting.service';
import { PostingAccountsService } from '../posting/posting-accounts.service';
import { PostingKey } from '../posting/posting-keys';
import { CreatePaymentDto, UpdatePaymentDto, PaymentResponseDto } from '../dto';
import { companyCurrency } from '../../../common/tenancy';

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

/** Invoice types a receipt (customer) or payment (supplier) may settle. */
const SETTLES: Record<PaymentType, InvoiceType[]> = {
  [PaymentType.RECEIPT]: [InvoiceType.SALES_INVOICE, InvoiceType.DEBIT_NOTE],
  [PaymentType.PAYMENT]: [InvoiceType.PURCHASE_INVOICE],
};

/**
 * A bill's paid amount once an allocation is added (sign 1) or taken back (-1).
 * Allocations are in the payment's currency and bills keep their own: a payment
 * in another currency is worth its base amount at the bill's rate. A conversion
 * that lands within a cent of nothing or all of it means nothing or all of it.
 */
export function paidAfter(
  payment: Pick<Payment, 'currency' | 'exchangeRate'>,
  bill: { currency?: string; exchangeRate?: number; paidAmount?: number },
  allocated: number,
  sign: 1 | -1,
  total: number,
): number {
  const before = Number(bill.paidAmount || 0);
  if (!payment.currency || !bill.currency || payment.currency === bill.currency) {
    return round2(before + sign * allocated);
  }
  const billRate = Number(bill.exchangeRate) || 1;
  const paid = round2(before + (sign * allocated * (Number(payment.exchangeRate) || 1)) / billRate);
  const near = (end: number) => Math.abs(paid - end) * billRate <= 0.01;
  if (near(total)) return total;
  return near(0) ? 0 : paid;
}

@Injectable()
export class PaymentService {
  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepository: Repository<Payment>,
    private readonly dataSource: DataSource,
    private readonly ledger: LedgerPostingService,
    private readonly accounts: PostingAccountsService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  async create(createDto: CreatePaymentDto): Promise<PaymentResponseDto> {
    const savedPayment = await this.dataSource.transaction(async (manager) => {
      const paymentNumber = await this.generatePaymentNumber(manager, createDto.paymentType);

      const payment = manager.create(Payment, {
        ...foldExtraFields(Payment, createDto),
        paymentNumber,
        baseCurrencyAmount: createDto.amount * (createDto.exchangeRate || 1),
        status: PaymentStatus.DRAFT,
        isPosted: false,
        isReconciled: false,
        isBounced: false,
      });

      return manager.save(Payment, payment);
    });
    return this.mapToResponseDto(savedPayment);
  }

  async findAll(filters?: any): Promise<PaymentResponseDto[]> {
    const query = this.paymentRepository.createQueryBuilder('payment');

    if (filters?.status) {
      query.andWhere('payment.status = :status', { status: filters.status });
    }

    if (filters?.paymentType) {
      query.andWhere('payment.paymentType = :paymentType', {
        paymentType: filters.paymentType,
      });
    }

    if (filters?.partyId) {
      query.andWhere('payment.partyId = :partyId', {
        partyId: filters.partyId,
      });
    }

    query.orderBy('payment.paymentDate', 'DESC');
    const payments = await query.getMany();
    return payments.map((p) => this.mapToResponseDto(p));
  }

  async getUnreconciled(bankAccountId?: string): Promise<PaymentResponseDto[]> {
    const query = this.paymentRepository
      .createQueryBuilder('payment')
      .where('payment.isReconciled = false')
      .andWhere('payment.isPosted = true');

    if (bankAccountId) {
      query.andWhere('payment.bankAccountId = :bankAccountId', {
        bankAccountId,
      });
    }

    const payments = await query.getMany();
    return payments.map((p) => this.mapToResponseDto(p));
  }

  // Verification queue for the payment-verification page. Aggregates payments
  // into WO/customer-oriented verification records with derived status.
  async getVerificationQueue(): Promise<
    Array<{
      id: string;
      woNumber: string;
      customerName: string;
      totalAmount: number;
      paidAmount: number;
      paymentStatus: string;
      paymentMethod?: string;
      receiptNumber?: string;
      status: string;
      verifiedBy?: string;
      verificationDate?: string;
      notes?: string;
    }>
  > {
    const payments = await this.paymentRepository
      .createQueryBuilder('payment')
      .orderBy('payment.paymentDate', 'DESC')
      .take(100)
      .getMany();

    return payments.map((p) => {
      const alloc = Array.isArray(p.invoiceAllocations) ? p.invoiceAllocations : [];
      const totalAmount =
        alloc.reduce((s, a) => s + Number(a.invoiceAmount || 0), 0) || Number(p.amount) || 0;
      const paidAmount = Number(p.amount) || 0;
      const isFull = paidAmount >= totalAmount && totalAmount > 0;
      const paymentStatus =
        totalAmount === 0 ? 'Pending' : isFull ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Pending';
      const st = p.status;
      const verifStatus =
        st === PaymentStatus.RECONCILED || st === PaymentStatus.PROCESSED
          ? 'Verified'
          : st === PaymentStatus.APPROVED
            ? 'Verified'
            : st === PaymentStatus.CANCELLED || st === PaymentStatus.BOUNCED
              ? 'Rejected'
              : 'Pending Verification';
      const ref = alloc[0]?.invoiceNumber || p.transactionReference || '';
      return {
        id: p.id,
        woNumber: p.paymentNumber || '',
        customerName: p.partyName || '',
        totalAmount,
        paidAmount,
        paymentStatus,
        paymentMethod: p.paymentMethod ? String(p.paymentMethod) : undefined,
        receiptNumber: ref || undefined,
        status: verifStatus,
        verifiedBy: p.approvedBy || undefined,
        verificationDate: p.approvedAt
          ? new Date(p.approvedAt).toISOString().slice(0, 10)
          : undefined,
        notes: undefined,
      };
    });
  }

  async findOne(id: string): Promise<PaymentResponseDto> {
    const payment = await this.paymentRepository.findOne({ where: { id } });

    if (!payment) {
      throw new NotFoundException(`Payment with ID ${id} not found`);
    }

    return this.mapToResponseDto(payment);
  }

  /**
   * Build a chronological activity timeline for a payment, derived from the
   * payment's own audit columns (creation, approval, posting, reconciliation,
   * bounce, cancellation, last update). No separate audit table is required —
   * every event is reconstructed from persisted state.
   */
  async getActivity(id: string): Promise<
    Array<{
      type: string;
      title: string;
      description: string;
      user: string | null;
      timestamp: Date | null;
    }>
  > {
    const payment = await this.paymentRepository.findOne({ where: { id } });
    if (!payment) {
      throw new NotFoundException(`Payment with ID ${id} not found`);
    }

    const events: Array<{
      type: string;
      title: string;
      description: string;
      user: string | null;
      timestamp: Date | null;
    }> = [];

    if (payment.createdAt) {
      events.push({
        type: 'created',
        title: 'Payment created',
        description: `Payment ${payment.paymentNumber} recorded for ${payment.partyName} (${this.formatAmount(payment.amount, payment.currency)}).`,
        user: payment.createdBy ?? null,
        timestamp: payment.createdAt,
      });
    }

    if (payment.approvedAt) {
      events.push({
        type: 'approved',
        title: 'Payment approved',
        description: `Approved for processing.`,
        user: payment.approvedBy ?? null,
        timestamp: payment.approvedAt,
      });
    }

    if (payment.isPosted && payment.postedAt) {
      events.push({
        type: 'posted',
        title: 'Posted to general ledger',
        description: payment.journalEntryId
          ? `Journal entry ${payment.journalEntryId} created.`
          : 'Posted to the general ledger.',
        user: payment.postedBy ?? null,
        timestamp: payment.postedAt,
      });
    }

    if (payment.isReconciled && payment.reconciledDate) {
      events.push({
        type: 'reconciled',
        title: 'Reconciled with bank statement',
        description: 'Matched against a bank statement transaction.',
        user: payment.reconciledBy ?? null,
        timestamp: payment.reconciledDate as unknown as Date,
      });
    }

    if (payment.isBounced && payment.bouncedDate) {
      events.push({
        type: 'bounced',
        title: 'Payment bounced',
        description: payment.bounceReason
          ? `Reason: ${payment.bounceReason}`
          : 'Payment was marked as bounced.',
        user: null,
        timestamp: payment.bouncedDate as unknown as Date,
      });
    }

    if (payment.status === PaymentStatus.CANCELLED) {
      events.push({
        type: 'cancelled',
        title: 'Payment cancelled',
        description: 'Payment was cancelled.',
        user: payment.updatedBy ?? null,
        timestamp: payment.updatedAt,
      });
    }

    // Sort ascending by timestamp; events without a timestamp sink to the end.
    return events.sort((a, b) => {
      const ta = a.timestamp ? new Date(a.timestamp).getTime() : Number.MAX_SAFE_INTEGER;
      const tb = b.timestamp ? new Date(b.timestamp).getTime() : Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });
  }

  private formatAmount(amount: number, currency = companyCurrency()): string {
    const value = Number(amount ?? 0);
    return `${currency} ${value.toLocaleString('en-IN')}`;
  }

  async update(id: string, updateDto: UpdatePaymentDto): Promise<PaymentResponseDto> {
    const payment = await this.paymentRepository.findOne({ where: { id } });
    if (!payment) {
      throw new NotFoundException(`Payment with ID ${id} not found`);
    }

    if (payment.isPosted) {
      throw new BadRequestException('Cannot update posted payment');
    }

    Object.assign(payment, updateDto);
    const updatedPayment = await this.paymentRepository.save(payment);
    return this.mapToResponseDto(updatedPayment);
  }

  async remove(id: string): Promise<void> {
    const payment = await this.paymentRepository.findOne({ where: { id } });
    if (!payment) {
      throw new NotFoundException(`Payment with ID ${id} not found`);
    }

    if (payment.isPosted) {
      throw new BadRequestException('Cannot delete posted payment');
    }

    await this.paymentRepository.remove(payment);
  }

  async approve(id: string): Promise<PaymentResponseDto> {
    const payment = await this.paymentRepository.findOne({ where: { id } });
    if (!payment) {
      throw new NotFoundException(`Payment with ID ${id} not found`);
    }

    if (![PaymentStatus.DRAFT, PaymentStatus.SUBMITTED].includes(payment.status)) {
      throw new BadRequestException(`Cannot approve a payment in status ${payment.status}`);
    }
    payment.status = PaymentStatus.APPROVED;
    payment.approvedAt = new Date();
    await this.paymentRepository.save(payment);
    return this.mapToResponseDto(payment);
  }

  /** Posts an approved payment or receipt to the ledger (GAP-14), exactly once. */
  async postToGL(id: string, postedBy?: string): Promise<PaymentResponseDto> {
    const actor = postedBy ?? TenantContext.current()?.username ?? 'system';
    await this.dataSource.transaction(async (manager) => {
      const payment = await manager.findOne(Payment, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!payment) {
        throw new NotFoundException(`Payment with ID ${id} not found`);
      }
      if (payment.isPosted) {
        throw new BadRequestException('Payment already posted');
      }
      if (payment.status !== PaymentStatus.APPROVED) {
        throw new BadRequestException(
          `Only an approved payment can be posted (this one is ${payment.status})`,
        );
      }
      const due = new Date(payment.paymentDate).toISOString().slice(0, 10);
      if (payment.isPostDated && due > new Date().toISOString().slice(0, 10)) {
        throw new BadRequestException(`This payment is post-dated; it enters the books on ${due}`);
      }
      await this.fixLedgerAccount(manager, payment);
      const journal = await this.ledger.post(manager, {
        sourceType: 'Payment',
        sourceId: payment.id,
        reference: payment.paymentNumber,
        date: new Date(payment.paymentDate),
        description: `${payment.paymentType} ${payment.paymentNumber} - ${payment.partyName}`,
        transactionType:
          payment.paymentType === PaymentType.RECEIPT
            ? TransactionType.RECEIPT
            : TransactionType.PAYMENT,
        voucherType: payment.paymentType === PaymentType.RECEIPT ? 'Receipt' : 'Payment',
        lines: await this.postingLines(manager, payment),
        postedBy: actor,
      });
      await this.applyAllocations(manager, payment, 1);
      await manager.update(
        Payment,
        { id },
        {
          isPosted: true,
          journalEntryId: journal.id,
          ledgerAccountId: payment.ledgerAccountId,
          postedAt: new Date(),
          postedBy: actor,
          status: PaymentStatus.PROCESSED,
        },
      );
    });
    const posted = await this.findOne(id);
    if (posted.paymentType === PaymentType.RECEIPT) this.announceReceipt(posted);
    return posted;
  }

  /** payment.received, once per invoice the receipt settles (once with no invoice when unallocated). */
  private announceReceipt(p: PaymentResponseDto): void {
    const allocations = Array.isArray((p as any).invoiceAllocations)
      ? (p as any).invoiceAllocations
      : [];
    const targets: Array<{ invoiceId?: string; amount: number }> = allocations.length
      ? allocations.map((a: any) => ({
          invoiceId: a.invoiceId,
          amount: Number(a.allocatedAmount ?? a.amount) || 0,
        }))
      : [{ invoiceId: undefined, amount: Number(p.amount) || 0 }];
    for (const t of targets) {
      announceEvent(
        this.events,
        WorkflowEventType.PAYMENT_RECEIVED,
        {
          paymentId: p.id,
          paymentNumber: p.paymentNumber,
          invoiceId: t.invoiceId,
          amount: t.amount,
          paymentMethod: p.paymentMethod,
          paymentDate: p.paymentDate,
          partyName: (p as any).partyName,
        },
        (p as any).companyId,
      );
    }
  }

  /**
   * Settles (sign 1) or re-opens (sign -1) the invoices a payment is allocated
   * to: paid amount, balance and status move with the posted payment, in its
   * transaction. Allocations must belong to the same party, be the right kind
   * of invoice, be posted, and never take an invoice above its total or below 0.
   */
  async applyAllocations(manager: EntityManager, payment: Payment, sign: 1 | -1): Promise<void> {
    const allocations = (
      Array.isArray(payment.invoiceAllocations) ? payment.invoiceAllocations : []
    )
      .map((a) => ({ ...a, allocatedAmount: round2(Number(a.allocatedAmount)) }))
      .sort((a, b) => String(a.invoiceId).localeCompare(String(b.invoiceId)));
    if (!allocations.length) return;
    const settled = round2(
      Number(payment.amount) + (payment.hasTDS ? Number(payment.tdsAmount || 0) : 0),
    );
    const allocated = round2(allocations.reduce((s, a) => s + a.allocatedAmount, 0));
    if (allocated > settled) {
      throw new BadRequestException(
        `Allocations (${allocated}) exceed the amount settled by ${payment.paymentNumber} (${settled})`,
      );
    }
    const today = new Date().toISOString().slice(0, 10);
    for (const a of allocations) {
      if (!(a.allocatedAmount > 0)) {
        throw new BadRequestException(
          `Allocation to ${a.invoiceNumber || a.invoiceId} must be positive`,
        );
      }
      const invoice = await manager.findOne(Invoice, {
        where: { id: a.invoiceId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!invoice && payment.paymentType === PaymentType.PAYMENT) {
        // A supplier invoice booked through procurement (3-way matched).
        await this.applyToSupplierInvoice(manager, payment, a, sign, today);
        continue;
      }
      if (!invoice) {
        throw new NotFoundException(`Invoice ${a.invoiceNumber || a.invoiceId} not found`);
      }
      if (invoice.partyId !== payment.partyId) {
        throw new BadRequestException(`Invoice ${invoice.invoiceNumber} belongs to another party`);
      }
      if (!SETTLES[payment.paymentType].includes(invoice.invoiceType)) {
        throw new BadRequestException(
          `A ${payment.paymentType.toLowerCase()} cannot settle ${invoice.invoiceType} ${invoice.invoiceNumber}`,
        );
      }
      if (sign === 1 && !invoice.isPosted) {
        throw new BadRequestException(
          `Invoice ${invoice.invoiceNumber} must be posted before it is settled`,
        );
      }
      if ([InvoiceStatus.CANCELLED, InvoiceStatus.VOID].includes(invoice.status)) {
        throw new BadRequestException(`Invoice ${invoice.invoiceNumber} is ${invoice.status}`);
      }
      const total = round2(Number(invoice.totalAmount));
      const paid = paidAfter(payment, invoice, a.allocatedAmount, sign, total);
      if (paid > total) {
        throw new BadRequestException(
          `Allocation of ${a.allocatedAmount} exceeds the balance of ${invoice.invoiceNumber} (${round2(total - Number(invoice.paidAmount || 0))})`,
        );
      }
      if (paid < 0) {
        throw new BadRequestException(
          `Invoice ${invoice.invoiceNumber} has less paid than this allocation`,
        );
      }
      const balance = round2(total - paid);
      const due = invoice.dueDate ? String(invoice.dueDate).slice(0, 10) : today;
      const status =
        balance === 0
          ? InvoiceStatus.PAID
          : paid > 0
            ? InvoiceStatus.PARTIALLY_PAID
            : due < today
              ? InvoiceStatus.OVERDUE
              : InvoiceStatus.SENT;
      await manager.update(
        Invoice,
        { id: invoice.id },
        { paidAmount: paid, balanceAmount: balance, status },
      );
    }
  }

  /**
   * What can be settled for a party: posted finance invoices with a balance
   * (sales invoices and debit notes for a customer, purchase invoices for a
   * vendor) and, for a vendor, posted procurement supplier invoices.
   */
  async openItems(partyId: string, side: 'Customer' | 'Vendor') {
    if (!partyId) {
      throw new BadRequestException('Choose the party');
    }
    const types = SETTLES[side === 'Vendor' ? PaymentType.PAYMENT : PaymentType.RECEIPT];
    const invoices = await this.dataSource.getRepository(Invoice).find({
      where: { partyId, isPosted: true, invoiceType: In(types) },
      order: { dueDate: 'ASC' },
    });
    const items = invoices
      .filter(
        (i) =>
          Number(i.balanceAmount) > 0 &&
          ![InvoiceStatus.CANCELLED, InvoiceStatus.VOID].includes(i.status),
      )
      .map((i) => ({
        id: i.id,
        number: i.invoiceNumber,
        source: i.invoiceType as string,
        invoiceDate: i.invoiceDate,
        dueDate: i.dueDate,
        totalAmount: round2(Number(i.totalAmount)),
        paidAmount: round2(Number(i.paidAmount || 0)),
        balanceAmount: round2(Number(i.balanceAmount)),
        currency: i.currency,
      }));
    if (side === 'Vendor') {
      const bills = await this.dataSource.getRepository(PurchaseInvoice).find({
        where: {
          vendorId: partyId,
          isPostedToAccounting: true,
          status: In([
            PurchaseInvoiceStatus.POSTED,
            PurchaseInvoiceStatus.PARTIALLY_PAID,
            PurchaseInvoiceStatus.OVERDUE,
          ]),
        },
        order: { dueDate: 'ASC' },
      });
      for (const b of bills) {
        if (!(Number(b.balanceAmount) > 0)) continue;
        items.push({
          id: b.id,
          number: b.vendorInvoiceNumber
            ? `${b.internalInvoiceNumber} (${b.vendorInvoiceNumber})`
            : b.internalInvoiceNumber,
          source: 'Supplier Invoice',
          invoiceDate: b.invoiceDate,
          dueDate: b.dueDate,
          totalAmount: round2(Number(b.totalAmount) - Number(b.tdsAmount || 0)),
          paidAmount: round2(Number(b.paidAmount || 0)),
          balanceAmount: round2(Number(b.balanceAmount)),
          currency: b.currency,
        });
      }
    }
    return items;
  }

  /** What each party still owes (customers) or is still owed (vendors), for the party picker. */
  async openTotals(side: 'Customer' | 'Vendor'): Promise<{ partyId: string; balance: number }[]> {
    const types = SETTLES[side === 'Vendor' ? PaymentType.PAYMENT : PaymentType.RECEIPT];
    const invoices = await this.dataSource.getRepository(Invoice).find({
      where: { isPosted: true, invoiceType: In(types) },
    });
    const totals = new Map<string, number>();
    const add = (partyId: string | null, balance: unknown) => {
      if (partyId && Number(balance) > 0)
        totals.set(partyId, (totals.get(partyId) ?? 0) + Number(balance));
    };
    for (const i of invoices) {
      if (![InvoiceStatus.CANCELLED, InvoiceStatus.VOID].includes(i.status))
        add(i.partyId, i.balanceAmount);
    }
    if (side === 'Vendor') {
      const bills = await this.dataSource.getRepository(PurchaseInvoice).find({
        where: {
          isPostedToAccounting: true,
          status: In([
            PurchaseInvoiceStatus.POSTED,
            PurchaseInvoiceStatus.PARTIALLY_PAID,
            PurchaseInvoiceStatus.OVERDUE,
          ]),
        },
      });
      for (const b of bills) add(b.vendorId, b.balanceAmount);
    }
    return [...totals].map(([partyId, balance]) => ({ partyId, balance: round2(balance) }));
  }

  async bankAccounts() {
    const rows = await this.dataSource
      .getRepository(BankAccount)
      .find({ order: { accountName: 'ASC' } });
    return rows
      .filter((b) => String(b.status ?? 'Active').toLowerCase() === 'active')
      .map((b) => ({
        id: b.id,
        accountName: b.accountName,
        bankName: b.bankName,
        accountNumber: b.accountNumber ? `••••${String(b.accountNumber).slice(-4)}` : '',
        currency: b.currency,
        branchName: b.branchName,
        ifscCode: b.ifscCode,
        balance: round2(Number(b.currentBalance ?? 0)),
        hasLedgerAccount: !!b.glAccountId,
      }));
  }

  /** Settles or re-opens a procurement supplier invoice; what is owed is the total less TDS withheld. */
  private async applyToSupplierInvoice(
    manager: EntityManager,
    payment: Payment,
    a: { invoiceId: string; invoiceNumber?: string; allocatedAmount: number },
    sign: 1 | -1,
    today: string,
  ): Promise<void> {
    const bill = await manager.findOne(PurchaseInvoice, {
      where: { id: a.invoiceId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!bill) {
      throw new NotFoundException(`Invoice ${a.invoiceNumber || a.invoiceId} not found`);
    }
    const label = bill.internalInvoiceNumber;
    if (bill.vendorId !== payment.partyId) {
      throw new BadRequestException(`Invoice ${label} belongs to another party`);
    }
    if (sign === 1 && !bill.isPostedToAccounting) {
      throw new BadRequestException(`Invoice ${label} must be posted before it is settled`);
    }
    if ([PurchaseInvoiceStatus.CANCELLED, PurchaseInvoiceStatus.REJECTED].includes(bill.status)) {
      throw new BadRequestException(`Invoice ${label} is ${bill.status}`);
    }
    // Debit notes applied against the bill (returns) reduce what is owed on it.
    const owed = round2(
      Number(bill.totalAmount) - Number(bill.tdsAmount || 0) - Number(bill.debitNoteAmount || 0),
    );
    const paid = paidAfter(payment, bill, a.allocatedAmount, sign, owed);
    if (paid > owed) {
      throw new BadRequestException(
        `Allocation of ${a.allocatedAmount} exceeds the balance of ${label} (${round2(owed - Number(bill.paidAmount || 0))})`,
      );
    }
    if (paid < 0) {
      throw new BadRequestException(`Invoice ${label} has less paid than this allocation`);
    }
    const balance = round2(owed - paid);
    const due = bill.dueDate ? String(bill.dueDate).slice(0, 10) : today;
    const status =
      balance === 0
        ? PurchaseInvoiceStatus.PAID
        : paid > 0
          ? PurchaseInvoiceStatus.PARTIALLY_PAID
          : due < today
            ? PurchaseInvoiceStatus.OVERDUE
            : PurchaseInvoiceStatus.POSTED;
    await manager.update(
      PurchaseInvoice,
      { id: bill.id },
      { paidAmount: paid, balanceAmount: balance, status },
    );
  }

  /**
   * Undoes a posted payment: a reversing journal (same lines, sides swapped)
   * and the invoices it settled re-opened, in one transaction.
   */
  private async reversePosted(
    manager: EntityManager,
    payment: Payment,
    why: string,
  ): Promise<void> {
    const lines = await this.postingLines(manager, payment);
    await this.ledger.post(manager, {
      sourceType: 'Payment Reversal',
      sourceId: payment.id,
      reference: payment.paymentNumber,
      date: new Date(),
      description: `${why}: ${payment.paymentType} ${payment.paymentNumber} - ${payment.partyName}`,
      transactionType:
        payment.paymentType === PaymentType.RECEIPT
          ? TransactionType.RECEIPT
          : TransactionType.PAYMENT,
      lines: lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit })),
      postedBy: TenantContext.current()?.username ?? 'system',
    });
    await this.applyAllocations(manager, payment, -1);
  }

  /** Bank against receivables (receipt) or payables (payment), with TDS on its own account. */
  /**
   * Settles which cash or bank ledger a payment without a bank account goes
   * through. Kept on the payment, so undoing it later uses the same one.
   */
  async fixLedgerAccount(manager: EntityManager, payment: Payment): Promise<void> {
    if (payment.bankAccountId || payment.ledgerAccountId) return;
    payment.ledgerAccountId = await this.accounts.resolve(
      manager,
      payment.paymentMethod === PaymentMethod.CASH ? PostingKey.CASH : PostingKey.BANK,
    );
  }

  /** The payment's bank side: its bank account's ledger account, else the default bank. */
  private async bankLine(manager: EntityManager, payment: Payment): Promise<PostingLine> {
    if (payment.ledgerAccountId) return { accountId: payment.ledgerAccountId };
    const bankAccount = payment.bankAccountId
      ? await manager.findOne(BankAccount, { where: { id: payment.bankAccountId } })
      : null;
    return bankAccount?.glAccountId
      ? { accountId: bankAccount.glAccountId }
      : { key: PostingKey.BANK };
  }

  async postingLines(manager: EntityManager, payment: Payment): Promise<PostingLine[]> {
    // Base-currency amounts: the ledger is kept in the company's currency.
    const rate = Number(payment.exchangeRate || 1);
    const cash = Number(payment.amount) * rate;
    const tds = payment.hasTDS ? Number(payment.tdsAmount || 0) * rate : 0;
    const party = {
      partyId: payment.partyId,
      partyName: payment.partyName,
      partyType: payment.partyType,
    };
    const bank = await this.bankLine(manager, payment);
    if (payment.paymentType === PaymentType.RECEIPT) {
      return [
        { ...bank, debit: cash, description: `Received from ${payment.partyName}` },
        { key: PostingKey.TDS_RECEIVABLE, debit: tds, description: 'TDS deducted by customer' },
        { key: PostingKey.ACCOUNTS_RECEIVABLE, credit: cash + tds, ...party },
      ];
    }
    return [
      { key: PostingKey.ACCOUNTS_PAYABLE, debit: cash + tds, ...party },
      { ...bank, credit: cash, description: `Paid to ${payment.partyName}` },
      { key: PostingKey.TDS_PAYABLE, credit: tds, description: 'TDS deducted' },
    ];
  }

  async reconcile(id: string): Promise<PaymentResponseDto> {
    const payment = await this.paymentRepository.findOne({ where: { id } });
    if (!payment) {
      throw new NotFoundException(`Payment with ID ${id} not found`);
    }

    payment.isReconciled = true;
    payment.reconciledDate = new Date();
    payment.status = PaymentStatus.RECONCILED;
    await this.paymentRepository.save(payment);

    return this.mapToResponseDto(payment);
  }

  async markBounced(id: string, reason: string): Promise<PaymentResponseDto> {
    await this.dataSource.transaction(async (manager) => {
      const payment = await manager.findOne(Payment, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!payment) {
        throw new NotFoundException(`Payment with ID ${id} not found`);
      }
      if (payment.isBounced) {
        throw new BadRequestException('Payment already marked bounced');
      }
      if (payment.isPosted) {
        await this.reversePosted(manager, payment, 'Bounced');
      }
      await manager.update(
        Payment,
        { id },
        {
          isBounced: true,
          bouncedDate: new Date(),
          bounceReason: reason,
          status: PaymentStatus.BOUNCED,
        },
      );
    });
    return this.findOne(id);
  }

  async cancel(id: string): Promise<PaymentResponseDto> {
    const payment = await this.paymentRepository.findOne({ where: { id } });
    if (!payment) {
      throw new NotFoundException(`Payment with ID ${id} not found`);
    }
    if (payment.isPosted) {
      throw new BadRequestException(
        'A posted payment cannot be cancelled; mark it bounced or refund it, which reverses the ledger',
      );
    }

    payment.status = PaymentStatus.CANCELLED;
    await this.paymentRepository.save(payment);
    return this.mapToResponseDto(payment);
  }

  async refund(
    id: string,
    body?: { amount?: number; reason?: string },
  ): Promise<PaymentResponseDto> {
    await this.dataSource.transaction(async (manager) => {
      const payment = await manager.findOne(Payment, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!payment) {
        throw new NotFoundException(`Payment with ID ${id} not found`);
      }

      // Only allow refunds on completed/posted payments.
      const refundable = [PaymentStatus.PROCESSED, PaymentStatus.RECONCILED];
      if (!refundable.includes(payment.status)) {
        throw new BadRequestException(
          `Cannot refund a payment in status "${payment.status}". Payment must be processed or reconciled.`,
        );
      }

      const amount =
        body?.amount != null ? round2(Number(body.amount)) : round2(Number(payment.amount));
      if (isNaN(amount) || amount <= 0) {
        throw new BadRequestException('Refund amount must be a positive number');
      }
      if (amount > round2(Number(payment.amount))) {
        throw new BadRequestException('Refund amount cannot exceed the original payment amount');
      }

      if (payment.isPosted) {
        if (amount === round2(Number(payment.amount))) {
          await this.reversePosted(manager, payment, 'Refunded');
        } else {
          if (Array.isArray(payment.invoiceAllocations) && payment.invoiceAllocations.length) {
            throw new BadRequestException(
              'A payment settling invoices can only be refunded in full; refund it and record the correct amount',
            );
          }
          // On-account money handed back: party balance and bank move by the refund.
          const rate = Number(payment.exchangeRate || 1);
          const value = round2(amount * rate);
          const party = {
            partyId: payment.partyId,
            partyName: payment.partyName,
            partyType: payment.partyType,
          };
          const bankSide = await this.bankLine(manager, payment);
          await this.ledger.post(manager, {
            sourceType: 'Payment Refund',
            sourceId: payment.id,
            reference: payment.paymentNumber,
            date: new Date(),
            description: `Refund of ${payment.paymentNumber} - ${payment.partyName}`,
            transactionType:
              payment.paymentType === PaymentType.RECEIPT
                ? TransactionType.PAYMENT
                : TransactionType.RECEIPT,
            lines:
              payment.paymentType === PaymentType.RECEIPT
                ? [
                    { key: PostingKey.ACCOUNTS_RECEIVABLE, debit: value, ...party },
                    { ...bankSide, credit: value, description: `Refund to ${payment.partyName}` },
                  ]
                : [
                    { ...bankSide, debit: value, description: `Refund from ${payment.partyName}` },
                    { key: PostingKey.ACCOUNTS_PAYABLE, credit: value, ...party },
                  ],
            postedBy: TenantContext.current()?.username ?? 'system',
          });
        }
      }

      await manager.update(
        Payment,
        { id },
        {
          refundAmount: amount,
          refundDate: new Date(),
          ...(body?.reason ? { refundReason: body.reason } : {}),
          status: PaymentStatus.REFUNDED,
        },
      );
    });
    return this.findOne(id);
  }

  async markFailed(id: string, reason?: string): Promise<PaymentResponseDto> {
    const payment = await this.paymentRepository.findOne({ where: { id } });
    if (!payment) {
      throw new NotFoundException(`Payment with ID ${id} not found`);
    }

    // Only allow marking as failed from pending/processing states.
    const failable = [PaymentStatus.DRAFT, PaymentStatus.SUBMITTED, PaymentStatus.APPROVED];
    if (!failable.includes(payment.status)) {
      throw new BadRequestException(
        `Cannot mark a payment in status "${payment.status}" as failed. Payment must be pending or processing.`,
      );
    }

    if (reason) {
      payment.failureReason = reason;
    }
    payment.status = PaymentStatus.FAILED;
    await this.paymentRepository.save(payment);
    return this.mapToResponseDto(payment);
  }

  async getReceipt(id: string): Promise<Record<string, any>> {
    const payment = await this.paymentRepository.findOne({ where: { id } });
    if (!payment) {
      throw new NotFoundException(`Payment with ID ${id} not found`);
    }

    return {
      receiptNumber: `RCP-${payment.paymentNumber}`,
      issuedAt: new Date().toISOString(),
      paymentId: payment.id,
      paymentNumber: payment.paymentNumber,
      paymentType: payment.paymentType,
      paymentDate: payment.paymentDate,
      partyId: payment.partyId,
      partyName: payment.partyName,
      partyType: payment.partyType,
      paymentMethod: payment.paymentMethod,
      amount: Number(payment.amount),
      currency: payment.currency,
      status: payment.status,
      transactionReference: payment.transactionReference ?? null,
      referenceNumber: payment.referenceNumber ?? null,
      bankName: payment.bankName ?? null,
      chequeNumber: payment.chequeNumber ?? null,
      description: payment.description ?? null,
      refundAmount: payment.refundAmount != null ? Number(payment.refundAmount) : null,
      refundDate: payment.refundDate ?? null,
    };
  }

  private generatePaymentNumber(manager: EntityManager, paymentType: string): Promise<string> {
    const prefix = paymentType === 'Receipt' ? 'RCT' : 'PAY';
    const year = new Date().getFullYear();
    return nextSequentialNumber(manager, Payment, 'paymentNumber', {
      prefix: `${prefix}-${year}-`,
      width: 6,
    });
  }

  private mapToResponseDto(payment: Payment): PaymentResponseDto {
    return { ...payment } as any;
  }
}
