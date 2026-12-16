import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager } from 'typeorm';
import { nextSequentialNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { BankAccount } from '../entities/bank-account.entity';
import { TransactionType } from '../entities/general-ledger.entity';
import { Payment, PaymentStatus, PaymentType } from '../entities/payment.entity';
import { LedgerPostingService, PostingLine } from '../posting/ledger-posting.service';
import { PostingKey } from '../posting/posting-keys';
import { CreatePaymentDto, UpdatePaymentDto, PaymentResponseDto } from '../dto';

@Injectable()
export class PaymentService {
  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepository: Repository<Payment>,
    private readonly dataSource: DataSource,
    private readonly ledger: LedgerPostingService,
  ) {}

  async create(createDto: CreatePaymentDto): Promise<PaymentResponseDto> {
    const savedPayment = await this.dataSource.transaction(async (manager) => {
      const paymentNumber = await this.generatePaymentNumber(manager, createDto.paymentType);

      const payment = manager.create(Payment, {
        ...createDto,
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

  private formatAmount(amount: number, currency = 'INR'): string {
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
        lines: await this.postingLines(manager, payment),
        postedBy: actor,
      });
      await manager.update(
        Payment,
        { id },
        {
          isPosted: true,
          journalEntryId: journal.id,
          postedAt: new Date(),
          postedBy: actor,
          status: PaymentStatus.PROCESSED,
        },
      );
    });
    return this.findOne(id);
  }

  /** Bank against receivables (receipt) or payables (payment), with TDS on its own account. */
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
    const bankAccount = payment.bankAccountId
      ? await manager.findOne(BankAccount, { where: { id: payment.bankAccountId } })
      : null;
    const bank: PostingLine = bankAccount?.glAccountId
      ? { accountId: bankAccount.glAccountId }
      : { key: PostingKey.BANK };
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
    const payment = await this.paymentRepository.findOne({ where: { id } });
    if (!payment) {
      throw new NotFoundException(`Payment with ID ${id} not found`);
    }

    payment.isBounced = true;
    payment.bouncedDate = new Date();
    payment.bounceReason = reason;
    payment.status = PaymentStatus.BOUNCED;
    await this.paymentRepository.save(payment);

    return this.mapToResponseDto(payment);
  }

  async cancel(id: string): Promise<PaymentResponseDto> {
    const payment = await this.paymentRepository.findOne({ where: { id } });
    if (!payment) {
      throw new NotFoundException(`Payment with ID ${id} not found`);
    }

    payment.status = PaymentStatus.CANCELLED;
    await this.paymentRepository.save(payment);
    return this.mapToResponseDto(payment);
  }

  async refund(
    id: string,
    body?: { amount?: number; reason?: string },
  ): Promise<PaymentResponseDto> {
    const payment = await this.paymentRepository.findOne({ where: { id } });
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

    const amount = body?.amount != null ? Number(body.amount) : Number(payment.amount);
    if (isNaN(amount) || amount <= 0) {
      throw new BadRequestException('Refund amount must be a positive number');
    }
    if (amount > Number(payment.amount)) {
      throw new BadRequestException('Refund amount cannot exceed the original payment amount');
    }

    payment.refundAmount = amount;
    payment.refundDate = new Date();
    if (body?.reason) {
      payment.refundReason = body.reason;
    }
    payment.status = PaymentStatus.REFUNDED;
    await this.paymentRepository.save(payment);
    return this.mapToResponseDto(payment);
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
