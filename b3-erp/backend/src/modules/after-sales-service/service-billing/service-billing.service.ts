import { Injectable } from '@nestjs/common';
import { DocumentCollection, DocumentStore } from '../../../common/persistence/document-store';
import { CreateServiceInvoiceDto } from '../dto/create-service-invoice.dto';
import { UpdateServiceInvoiceDto } from '../dto/update-service-invoice.dto';
import {
  ServiceInvoice,
  InvoiceStatus,
  PaymentCollection,
} from '../entities/service-billing.entity';

@Injectable()
export class ServiceBillingService {
  // Stored in app_documents (were process-memory arrays, lost on restart).
  private readonly invoices: DocumentCollection<ServiceInvoice>;
  private readonly payments: DocumentCollection<PaymentCollection>;

  constructor(private readonly store: DocumentStore) {
    this.invoices = store.collection<ServiceInvoice>('after-sales.service-invoices');
    this.payments = store.collection<PaymentCollection>('after-sales.service-payments');
  }

  async createInvoice(createServiceInvoiceDto: CreateServiceInvoiceDto): Promise<ServiceInvoice> {
    const seq = await this.invoices.nextNumber();
    const invoice: ServiceInvoice = {
      id: `INV-${String(seq).padStart(6, '0')}`,
      invoiceNumber: `SI-${new Date().getFullYear()}-${String(seq).padStart(5, '0')}`,
      status: InvoiceStatus.DRAFT,
      ...createServiceInvoiceDto,
      lineItems: createServiceInvoiceDto.lineItems.map((item) => ({
        ...item,
        itemType: item.itemType as any,
        amount: item.quantity * item.unitPrice,
        taxable: true,
      })),
      invoiceDate: new Date(),
      paidAmount: 0,
      balanceAmount: createServiceInvoiceDto.totalAmount,
      paymentStatus: 'unpaid',
      isOverdue: false,
      billingAddress: 'Unknown', // Should come from customer or DTO
      serviceDate: new Date(),
      serviceDescription: 'Service Invoice',
      laborCharges: 0,
      partsCharges: 0,
      travelCharges: 0,
      emergencyCharges: 0,
      otherCharges: 0,
      subtotal: createServiceInvoiceDto.totalAmount, // Assuming totalAmount is subtotal for now, or calculate
      taxableAmount: createServiceInvoiceDto.totalAmount,
      totalTaxAmount: 0,
      grandTotal: createServiceInvoiceDto.totalAmount,
      underContract: false,
      underWarranty: false,
      warrantyCovered: 0,
      customerPayable: createServiceInvoiceDto.totalAmount,
      amountPaid: 0,
      amountDue: createServiceInvoiceDto.totalAmount,
      approvalRequired: false,
      sentToCustomer: false,
      serviceReportAttached: false,
      createdBy: 'system',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    return this.invoices.insert(invoice);
  }

  async findAllInvoices(filters?: {
    status?: string;
    customerId?: string;
    invoiceType?: string;
  }): Promise<ServiceInvoice[]> {
    const allInvoices = await this.invoices.all();
    let filtered = allInvoices;

    if (filters?.status) {
      filtered = filtered.filter((i) => i.status === filters.status);
    }
    if (filters?.customerId) {
      filtered = filtered.filter((i) => i.customerId === filters.customerId);
    }
    if (filters?.invoiceType) {
      filtered = filtered.filter((i) => i.invoiceType === filters.invoiceType);
    }

    // Update overdue status
    filtered.forEach((invoice) => this.checkAndUpdateOverdue(invoice));

    return filtered;
  }

  async findOneInvoice(id: string): Promise<ServiceInvoice | null> {
    const invoice = await this.invoices.get(id);
    if (invoice) {
      this.checkAndUpdateOverdue(invoice);
    }
    return invoice;
  }

  async updateInvoice(
    id: string,
    updateServiceInvoiceDto: UpdateServiceInvoiceDto,
  ): Promise<ServiceInvoice | null> {
    const existing = await this.invoices.get(id);
    if (!existing) {
      return null;
    }

    Object.assign(existing, updateServiceInvoiceDto, { id: existing.id, updatedAt: new Date() });
    return this.invoices.save(existing);
  }

  async sendInvoice(id: string, sentBy: string): Promise<ServiceInvoice | null> {
    const invoice = await this.findOneInvoice(id);
    if (!invoice) {
      return null;
    }

    invoice.status = InvoiceStatus.SENT;
    invoice.sentDate = new Date();
    invoice.sentBy = sentBy;
    invoice.updatedAt = new Date();

    return this.invoices.save(invoice);
  }

  async recordPayment(
    id: string,
    paymentData: {
      amount: number;
      paymentMethod: string;
      paymentReference?: string;
      paymentDate: Date;
      notes?: string;
      recordedBy: string;
    },
  ): Promise<PaymentCollection> {
    const invoice = await this.findOneInvoice(id);
    if (!invoice) {
      throw new Error('Invoice not found');
    }

    const seq = await this.payments.nextNumber();
    const payment: PaymentCollection = {
      id: `PAY-${String(seq).padStart(6, '0')}`,
      paymentNumber: `PMT-${new Date().getFullYear()}-${String(seq).padStart(6, '0')}`,
      invoiceId: id,
      invoiceNumber: invoice.invoiceNumber,
      customerId: invoice.customerId,
      customerName: invoice.customerName,
      ...paymentData,
      invoiceType: invoice.invoiceType,
      paymentMode: paymentData.paymentMethod,
      allocatedToInvoice: paymentData.amount,
      reconciled: false,
      receiptGenerated: false,
      receiptSent: false,
      collectedBy: paymentData.recordedBy,
      enteredBy: paymentData.recordedBy,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Update invoice payment status
    invoice.paidAmount = (invoice.paidAmount ?? 0) + paymentData.amount;
    invoice.balanceAmount = invoice.totalAmount - (invoice.paidAmount ?? 0);

    if ((invoice.balanceAmount ?? 0) <= 0) {
      invoice.status = InvoiceStatus.PAID;
      invoice.paymentStatus = 'paid';
      invoice.paidDate = paymentData.paymentDate;
    } else if ((invoice.paidAmount ?? 0) > 0) {
      invoice.status = InvoiceStatus.PARTIALLY_PAID;
      invoice.paymentStatus = 'partial';
    }

    invoice.updatedAt = new Date();

    // One transaction: the invoice's version check refuses the write if another
    // payment changed it meanwhile, and the balance never moves without its
    // payment record (or the other way round).
    return this.store.transaction(async (tx) => {
      await tx.collection<ServiceInvoice>(this.invoices.name).save(invoice);
      return tx.collection<PaymentCollection>(this.payments.name).insert(payment);
    });
  }

  async voidInvoice(id: string, reason: string, voidedBy: string): Promise<ServiceInvoice | null> {
    const invoice = await this.findOneInvoice(id);
    if (!invoice) {
      return null;
    }

    invoice.status = InvoiceStatus.VOID;
    invoice.voidDate = new Date();
    invoice.voidReason = reason;
    invoice.updatedBy = voidedBy;
    invoice.updatedAt = new Date();

    return this.invoices.save(invoice);
  }

  async writeOffInvoice(
    id: string,
    reason: string,
    approvedBy: string,
  ): Promise<ServiceInvoice | null> {
    const invoice = await this.findOneInvoice(id);
    if (!invoice) {
      return null;
    }

    invoice.status = InvoiceStatus.WRITTEN_OFF;
    invoice.writeOffDate = new Date();
    invoice.writeOffReason = reason;
    invoice.writeOffApprovedBy = approvedBy;
    invoice.updatedAt = new Date();

    return this.invoices.save(invoice);
  }

  async getOverdueInvoices(): Promise<ServiceInvoice[]> {
    const allInvoices = await this.invoices.all();
    const now = new Date();
    return allInvoices.filter((invoice) => {
      return (
        [InvoiceStatus.SENT, InvoiceStatus.PARTIALLY_PAID].includes(invoice.status) &&
        new Date(invoice.dueDate) < now &&
        (invoice.balanceAmount ?? 0) > 0
      );
    });
  }

  private checkAndUpdateOverdue(invoice: ServiceInvoice): void {
    const now = new Date();
    if (
      [InvoiceStatus.SENT, InvoiceStatus.PARTIALLY_PAID].includes(invoice.status) &&
      new Date(invoice.dueDate) < now &&
      (invoice.balanceAmount ?? 0) > 0
    ) {
      invoice.isOverdue = true;

      // Calculate overdue days
      const daysDiff = Math.floor(
        (now.getTime() - new Date(invoice.dueDate).getTime()) / (1000 * 60 * 60 * 24),
      );
      invoice.overdueDays = daysDiff;
    }
  }

  async generateAMCInvoices(
    month: number,
    year: number,
    generatedBy: string,
  ): Promise<ServiceInvoice[]> {
    // This would typically fetch active AMC contracts and generate invoices
    // For now, returning empty array as this requires integration with ServiceContractsService
    // In a real implementation, this would:
    // 1. Fetch all active AMC contracts with billing frequency matching the month
    // 2. Generate invoices for each contract
    // 3. Return the generated invoices

    const generatedInvoices: ServiceInvoice[] = [];

    // TODO: Integrate with ServiceContractsService to fetch active contracts
    // and generate invoices based on billing frequency

    return generatedInvoices;
  }

  async getRevenueSummary(startDate?: Date, endDate?: Date) {
    const allInvoices = await this.invoices.all();
    let filtered = allInvoices;

    if (startDate) {
      filtered = filtered.filter((i) => new Date(i.invoiceDate) >= startDate);
    }
    if (endDate) {
      filtered = filtered.filter((i) => new Date(i.invoiceDate) <= endDate);
    }

    const totalInvoiced = filtered.reduce((sum, i) => sum + i.totalAmount, 0);
    const totalCollected = filtered.reduce((sum, i) => sum + (i.paidAmount ?? 0), 0);
    const totalOutstanding = filtered.reduce((sum, i) => sum + (i.balanceAmount ?? 0), 0);

    const paidInvoices = filtered.filter((i) => i.status === InvoiceStatus.PAID).length;
    const overdueInvoices = filtered.filter((i) => i.isOverdue).length;

    return {
      totalInvoices: filtered.length,
      totalInvoiced,
      totalCollected,
      totalOutstanding,
      paidInvoices,
      overdueInvoices,
      collectionRate: totalInvoiced > 0 ? (totalCollected / totalInvoiced) * 100 : 0,
    };
  }

  async getRevenueByType(startDate?: Date, endDate?: Date) {
    const allInvoices = await this.invoices.all();
    let filtered = allInvoices;

    if (startDate) {
      filtered = filtered.filter((i) => new Date(i.invoiceDate) >= startDate);
    }
    if (endDate) {
      filtered = filtered.filter((i) => new Date(i.invoiceDate) <= endDate);
    }

    const revenueByType: Record<string, { count: number; amount: number }> = {};

    filtered.forEach((invoice) => {
      if (!revenueByType[invoice.invoiceType]) {
        revenueByType[invoice.invoiceType] = { count: 0, amount: 0 };
      }
      revenueByType[invoice.invoiceType].count += 1;
      revenueByType[invoice.invoiceType].amount += invoice.totalAmount;
    });

    return revenueByType;
  }

  async getPaymentHistory(
    customerId?: string,
    startDate?: Date,
    endDate?: Date,
  ): Promise<PaymentCollection[]> {
    const allPayments = await this.payments.all();
    let filtered = allPayments;

    if (customerId) {
      filtered = filtered.filter((p) => p.customerId === customerId);
    }
    if (startDate) {
      filtered = filtered.filter((p) => new Date(p.paymentDate) >= startDate);
    }
    if (endDate) {
      filtered = filtered.filter((p) => new Date(p.paymentDate) <= endDate);
    }

    return filtered.sort(
      (a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime(),
    );
  }

  async getStatistics() {
    const allPayments = await this.payments.all();
    const allInvoices = await this.invoices.all();
    const total = allInvoices.length;
    const draft = allInvoices.filter((i) => i.status === InvoiceStatus.DRAFT).length;
    const sent = allInvoices.filter((i) => i.status === InvoiceStatus.SENT).length;
    const paid = allInvoices.filter((i) => i.status === InvoiceStatus.PAID).length;
    const overdue = (await this.getOverdueInvoices()).length;

    const totalInvoiced = allInvoices.reduce((sum, i) => sum + i.totalAmount, 0);
    const totalCollected = allInvoices.reduce((sum, i) => sum + (i.paidAmount ?? 0), 0);
    const totalOutstanding = allInvoices.reduce((sum, i) => sum + (i.balanceAmount ?? 0), 0);

    return {
      totalInvoices: total,
      draftInvoices: draft,
      sentInvoices: sent,
      paidInvoices: paid,
      overdueInvoices: overdue,
      totalInvoiced,
      totalCollected,
      totalOutstanding,
      collectionRate: totalInvoiced > 0 ? (totalCollected / totalInvoiced) * 100 : 0,
      totalPayments: allPayments.length,
    };
  }

  async removeInvoice(id: string): Promise<{ message: string }> {
    if (!(await this.invoices.remove(id))) {
      return { message: 'Invoice not found' };
    }
    return { message: 'Invoice deleted successfully' };
  }
}
