/**
 * Payment Service
 * Handles payment management and allocation
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Type Definitions
// ============================================================================

export enum PaymentType {
  RECEIVED = 'RECEIVED',
  MADE = 'MADE',
  REFUND = 'REFUND',
  TRANSFER = 'TRANSFER',
}

export enum PaymentMethod {
  BANK_TRANSFER = 'BANK_TRANSFER',
  CHECK = 'CHECK',
  CREDIT_CARD = 'CREDIT_CARD',
  CASH = 'CASH',
  WIRE_TRANSFER = 'WIRE_TRANSFER',
  ACH = 'ACH',
  PAYPAL = 'PAYPAL',
  OTHER = 'OTHER',
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
  REFUNDED = 'REFUNDED',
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
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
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
    if (filters?.type) queryParams.set('type', filters.type);
    if (filters?.status) queryParams.set('status', filters.status);
    if (filters?.method) queryParams.set('method', filters.method);
    if (filters?.customerId) queryParams.set('customerId', filters.customerId);
    if (filters?.vendorId) queryParams.set('vendorId', filters.vendorId);
    if (filters?.fromDate) queryParams.set('fromDate', filters.fromDate.toISOString());
    if (filters?.toDate) queryParams.set('toDate', filters.toDate.toISOString());
    if (filters?.search) queryParams.set('search', filters.search);
    if (filters?.page) queryParams.set('page', filters.page.toString());
    if (filters?.limit) queryParams.set('limit', filters.limit.toString());

    return this.request(`/finance/payments?${queryParams.toString()}`);
  }

  // Get Payment by ID
  static async getPaymentById(id: string): Promise<Payment> {
    return this.request<Payment>(`/finance/payments/${id}`);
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
  static async allocatePayment(id: string, data: AllocatePaymentDto): Promise<Payment> {

    return this.request<Payment>(`/finance/payments/${id}/allocate`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Remove Payment Allocation
  static async removeAllocation(paymentId: string, allocationId: string): Promise<Payment> {

    return this.request<Payment>(`/finance/payments/${paymentId}/allocations/${allocationId}`, {
      method: 'DELETE',
    });
  }

  // Complete Payment (mark as completed)
  static async completePayment(id: string): Promise<Payment> {

    return this.request<Payment>(`/finance/payments/${id}/complete`, {
      method: 'POST',
    });
  }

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
