/**
 * Payment Service
 * Handles payment management and allocation
 */

import { sessionFetch } from '@/lib/session';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Type Definitions
// ============================================================================

/** Values stored by the backend (finance payments). */
export enum PaymentType {
  RECEIVED = 'Receipt',
  MADE = 'Payment',
}

export enum PaymentMethod {
  CASH = 'Cash',
  CHEQUE = 'Cheque',
  BANK_TRANSFER = 'Bank Transfer',
  UPI = 'UPI',
  CREDIT_CARD = 'Credit Card',
  DEBIT_CARD = 'Debit Card',
  NEFT = 'NEFT',
  RTGS = 'RTGS',
  IMPS = 'IMPS',
  DD = 'Demand Draft',
  OTHER = 'Other',
}

export enum PaymentStatus {
  DRAFT = 'Draft',
  SUBMITTED = 'Submitted',
  APPROVED = 'Approved',
  PROCESSED = 'Processed',
  RECONCILED = 'Reconciled',
  BOUNCED = 'Bounced',
  CANCELLED = 'Cancelled',
  REFUNDED = 'Refunded',
  FAILED = 'Failed',
}

/**
 * Adds the typed Payment fields to an API row (paymentType -> type,
 * partyId/partyName -> customer or vendor, invoiceAllocations -> allocations).
 * The raw fields stay.
 */
export function toPayment(raw: any): Payment & Record<string, any> {
  const made = raw?.paymentType === PaymentType.MADE;
  const allocations: PaymentAllocation[] = (Array.isArray(raw?.invoiceAllocations) ? raw.invoiceAllocations : []).map(
    (a: any, i: number) => ({
      id: String(a?.id ?? i),
      paymentId: raw?.id,
      invoiceId: a?.invoiceId ?? '',
      invoiceNumber: a?.invoiceNumber ?? '',
      allocatedAmount: Number(a?.allocatedAmount ?? 0),
      allocatedAt: raw?.paymentDate,
    }),
  );
  const amount = Number(raw?.amount ?? 0);
  const allocated = allocations.reduce((s, a) => s + a.allocatedAmount, 0);
  return {
    ...raw,
    type: raw?.paymentType,
    method: raw?.paymentMethod,
    customerId: made ? undefined : raw?.partyId,
    customerName: made ? undefined : raw?.partyName,
    vendorId: made ? raw?.partyId : undefined,
    vendorName: made ? raw?.partyName : undefined,
    amount,
    allocatedAmount: allocated,
    unallocatedAmount: Math.max(0, amount - allocated),
    reference: raw?.referenceNumber ?? raw?.transactionReference,
    checkNumber: raw?.chequeNumber,
    transactionId: raw?.transactionReference,
    bankAccountName: raw?.bankName,
    allocations,
  };
}

export interface PaymentAllocation {
  id: string;
  paymentId: string;
  invoiceId: string;
  invoiceNumber: string;
  allocatedAmount: number;
  allocatedAt: Date;
}

export interface Payment {
  id: string;
  paymentNumber: string;
  type: PaymentType;
  method: PaymentMethod;
  status: PaymentStatus;
  customerId?: string;
  customerName?: string;
  vendorId?: string;
  vendorName?: string;
  amount: number;
  allocatedAmount: number;
  unallocatedAmount: number;
  currency: string;
  paymentDate: Date;
  reference?: string;
  bankAccountId?: string;
  bankAccountName?: string;
  checkNumber?: string;
  transactionId?: string;
  notes?: string;
  allocations: PaymentAllocation[];
  createdAt: Date;
  updatedAt: Date;
}

export interface PaymentFilters {
  type?: PaymentType;
  status?: PaymentStatus;
  method?: PaymentMethod;
  customerId?: string;
  vendorId?: string;
  fromDate?: Date;
  toDate?: Date;
  search?: string;
  page?: number;
  limit?: number;
}

export interface CreatePaymentDto {
  type: PaymentType;
  method: PaymentMethod;
  customerId?: string;
  customerName?: string;
  vendorId?: string;
  vendorName?: string;
  amount: number;
  currency?: string;
  paymentDate: Date;
  reference?: string;
  bankAccountId?: string;
  checkNumber?: string;
  transactionId?: string;
  notes?: string;
}

export interface AllocatePaymentDto {
  allocations: {
    invoiceId: string;
    amount: number;
  }[];
}

// ============================================================================
// Payment Service
// ============================================================================

export class PaymentService {
  private static async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const response = await sessionFetch(`${API_BASE_URL}${endpoint}`, {
      credentials: 'include',
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.statusText}`);
    }

    return response.json();
  }

  // Get All Payments with Filters
  static async getAllPayments(filters?: PaymentFilters): Promise<{
    data: Payment[];
    total: number;
    page: number;
    limit: number;
  }> {

    const queryParams = new URLSearchParams();
    if (filters?.type) queryParams.set('paymentType', filters.type);
    if (filters?.status) queryParams.set('status', filters.status);
    if (filters?.method) queryParams.set('method', filters.method);
    if (filters?.customerId) queryParams.set('customerId', filters.customerId);
    if (filters?.vendorId) queryParams.set('vendorId', filters.vendorId);
    if (filters?.fromDate) queryParams.set('startDate', filters.fromDate.toISOString().slice(0, 10));
    if (filters?.toDate) queryParams.set('endDate', filters.toDate.toISOString().slice(0, 10));
    if (filters?.search) queryParams.set('search', filters.search);
    if (filters?.page) queryParams.set('page', filters.page.toString());
    if (filters?.limit) queryParams.set('limit', filters.limit.toString());

    const rows = await this.request<any>(`/finance/payments?${queryParams.toString()}`);
    const list: any[] = Array.isArray(rows) ? rows : Array.isArray(rows?.data) ? rows.data : [];
    const data = list.map(toPayment);
    return { data, total: data.length, page: 1, limit: data.length };
  }

  // Get Payment by ID
  static async getPaymentById(id: string): Promise<Payment> {
    return toPayment(await this.request<any>(`/finance/payments/${id}`));
  }

  // Get payment verification queue (aggregated verification records)
  static async getVerificationQueue(): Promise<Array<{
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
  }>> {
    return this.request(`/finance/payments/verification-queue`);
  }

  // Create Payment
  static async createPayment(data: CreatePaymentDto): Promise<Payment> {

    return this.request<Payment>('/finance/payments', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Allocate Payment to Invoices
  // Remove Payment Allocation
  // Complete Payment (mark as completed)
  // Approve / verify a payment (verification-queue gate)
  static async approvePayment(id: string, notes?: string): Promise<Payment> {
    return this.request<Payment>(`/finance/payments/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    });
  }

  // Mark a payment as bounced / rejected
  static async markBounced(id: string, reason?: string): Promise<Payment> {
    return this.request<Payment>(`/finance/payments/${id}/mark-bounced`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  // Cancel Payment
  static async cancelPayment(id: string, reason?: string): Promise<Payment> {

    return this.request<Payment>(`/finance/payments/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  // Refund Payment
  static async refundPayment(id: string, amount?: number, reason?: string): Promise<Payment> {

    return this.request<Payment>(`/finance/payments/${id}/refund`, {
      method: 'POST',
      body: JSON.stringify({ amount, reason }),
    });
  }

  // Get Payment Statistics
  static async getPaymentStatistics(): Promise<{
    totalReceived: number;
    totalPaid: number;
    pendingReceipts: number;
    pendingPayments: number;
    unallocatedAmount: number;
    byMethod: Record<string, number>;
    byStatus: Record<string, number>;
  }> {

    return this.request('/finance/payments/statistics');
  }

  // Get Unallocated Payments
  static async getUnallocatedPayments(): Promise<Payment[]> {
    return this.request<Payment[]>('/finance/payments/unallocated');
  }

  // Get Payments for Customer
  static async getCustomerPayments(customerId: string): Promise<Payment[]> {
    return this.request<Payment[]>(`/finance/payments/customer/${customerId}`);
  }

  // Get Payments for Vendor
  static async getVendorPayments(vendorId: string): Promise<Payment[]> {
    return this.request<Payment[]>(`/finance/payments/vendor/${vendorId}`);
  }
}

// Export singleton instance
export const paymentService = PaymentService;
