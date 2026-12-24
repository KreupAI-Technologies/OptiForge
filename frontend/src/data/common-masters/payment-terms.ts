export interface PaymentTerm {
  id: string;
  termCode: string;
  termName: string;
  description: string;

  // Payment Schedule
  daysAfterInvoice: number;
  daysAfterDelivery: number;
  creditPeriod: number; // in days
  paymentMethod: 'immediate' | 'advance' | 'partial' | 'on_delivery' | 'credit';

  // Advance & Partial Payment
  advancePercentage?: number;
  partialPayments?: {
    sequence: number;
    percentage: number;
    daysAfter: number;
    milestone?: string;
  }[];

  // Discounts
  earlyPaymentDiscount?: number;
  earlyPaymentDays?: number;
  cashDiscountPercentage?: number;

  // Penalties
  lateFeePercentage?: number;
  lateFeeStartsAfter?: number; // days
  interestRate?: number; // per annum

  // Applicability
  applicableFor: 'customers' | 'vendors' | 'both';
  isDefault: boolean;
  priority: number;

  // Usage
  customersUsing: number;
  vendorsUsing: number;
  transactionsCount: number;
  totalAmount: number;

  isActive: boolean;
  createdBy: string;
  createdDate: string;
  modifiedBy: string;
  modifiedDate: string; currency?: string;
}
