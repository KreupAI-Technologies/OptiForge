/**
 * CPQ quotes over /cpq/quotes. Lifecycle (enforced by the backend):
 * Draft -> Pending Approval -> Approved | Rejected; Draft (when no approval
 * is needed) or Approved -> Sent to Customer -> Accepted | Declined;
 * Accepted -> Converted to Order (a draft sales order). Draft, pending,
 * approved and rejected quotes can be cancelled.
 */
import { apiClient, call } from './http';

/** Approval-matrix sign-offs for a quote (GET /cpq/quotes/:id/approval-status). */
export interface QuoteApprovalStatus {
  rules: { id: string; name: string; priority: string }[];
  required: { role: string; count: number; rules: string[] }[];
  signoffs: { role: string; by: string; at: string; notes?: string }[];
  outstanding: { role: string; count: number; rules: string[] }[];
}

export type QuoteStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Sent to Customer'
  | 'Accepted'
  | 'Declined'
  | 'Expired'
  | 'Converted to Order'
  | 'Cancelled';

export const QUOTE_STATUSES: QuoteStatus[] = [
  'Draft',
  'Pending Approval',
  'Approved',
  'Rejected',
  'Sent to Customer',
  'Accepted',
  'Declined',
  'Expired',
  'Converted to Order',
  'Cancelled',
];

export const QUOTE_STATUS_STYLE: Record<string, string> = {
  Draft: 'bg-gray-100 text-gray-700 border-gray-200',
  'Pending Approval': 'bg-yellow-100 text-yellow-800 border-yellow-200',
  Approved: 'bg-teal-100 text-teal-700 border-teal-200',
  Rejected: 'bg-red-100 text-red-700 border-red-200',
  'Sent to Customer': 'bg-blue-100 text-blue-700 border-blue-200',
  Accepted: 'bg-green-100 text-green-700 border-green-200',
  Declined: 'bg-red-100 text-red-700 border-red-200',
  Expired: 'bg-orange-100 text-orange-700 border-orange-200',
  'Converted to Order': 'bg-purple-100 text-purple-700 border-purple-200',
  Cancelled: 'bg-gray-100 text-gray-500 border-gray-200',
};

export interface Address {
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface Quote {
  id: string;
  companyId: string;
  quoteNumber: string;
  version: number;
  parentQuoteId?: string;
  name?: string;
  customerId: string;
  customerName?: string;
  contactId?: string;
  contactName?: string;
  opportunityId?: string;
  status: QuoteStatus;
  quoteDate: string;
  expirationDate?: string;
  validityDays: number;
  currency: string;
  subtotal: number;
  totalDiscount: number;
  discountPercentage: number;
  taxAmount: number;
  taxPercentage: number;
  shippingAmount: number;
  totalAmount: number;
  marginAmount?: number;
  marginPercentage?: number;
  billingAddress?: Address;
  shippingAddress?: Address;
  paymentTerms?: string;
  deliveryTerms?: string;
  termsAndConditions?: string;
  notes?: string;
  internalNotes?: string;
  promoCode?: string;
  assignedTo?: string;
  createdBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  approvalNotes?: string;
  sentAt?: string;
  sentBy?: string;
  customerResponseAt?: string;
  customerFeedback?: string;
  convertedOrderId?: string;
  convertedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuoteItem {
  id: string;
  quoteId: string;
  lineNumber: number;
  productId?: string;
  sku: string;
  name: string;
  description?: string;
  quantity: number;
  unit?: string;
  listPrice: number;
  unitPrice: number;
  costPrice: number;
  discountPercentage: number;
  discountAmount: number;
  extendedPrice: number;
  marginAmount?: number;
  marginPercentage?: number;
  notes?: string;
}

export type QuoteLineInput = Pick<QuoteItem, 'sku' | 'name' | 'quantity'> &
  Partial<Pick<QuoteItem, 'productId' | 'description' | 'unit' | 'listPrice' | 'costPrice' | 'discountPercentage' | 'notes'>> & {
    /** The product configuration this line was priced from. */
    configurationId?: string;
    selectedOptions?: { optionId: string; optionName: string; value: unknown; priceAdjustment: number }[];
  };

export interface QuoteTemplate {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  category?: string;
  defaultValidityDays: number;
  defaultPaymentTerms?: string;
  defaultDeliveryTerms?: string;
  defaultTermsAndConditions?: string;
  headerContent?: string;
  footerContent?: string;
  termsAndConditions?: string;
  defaultItems?: { productId: string; sku: string; name: string; quantity: number; discountPercentage?: number }[];
  isActive: boolean;
  isDefault?: boolean;
  isFavorite?: boolean;
  usageCount?: number;
  updatedAt?: string;
  createdAt: string;
}

export interface QuoteVersion {
  id: string;
  companyId: string;
  quoteId: string;
  versionNumber: number;
  changeDescription?: string;
  snapshot: Record<string, unknown>;
  itemsSnapshot: Record<string, unknown>[];
  previousTotal: number;
  newTotal?: number;
  changePercentage?: number;
  createdBy: string;
  createdAt: string;
}

export interface QuoteComparison {
  quotes: Quote[];
  comparison: {
    field: string;
    values: { quoteId: string; value: unknown }[];
  }[];
}

export interface QuoteFilters {
  status?: QuoteStatus;
  customerId?: string;
  fromDate?: string;
  toDate?: string;
  assignedTo?: string;
}

const BASE = '/cpq/quotes';

export const cpqQuoteService = {
  create(data: { quote: Partial<Quote>; items?: QuoteLineInput[] }): Promise<Quote> {
    return call(() => apiClient.post(BASE, data), 'Could not create the quote');
  },
  findAll(filters?: QuoteFilters): Promise<Quote[]> {
    return call(() => apiClient.get(BASE, { params: filters }), 'Could not load quotes');
  },
  findOne(id: string): Promise<Quote> {
    return call(() => apiClient.get(`${BASE}/${id}`), 'Could not load the quote');
  },
  findItems(quoteId: string): Promise<QuoteItem[]> {
    return call(() => apiClient.get(`${BASE}/${quoteId}/items`), 'Could not load the quote lines');
  },
  update(id: string, data: Partial<Quote>): Promise<Quote> {
    return call(() => apiClient.patch(`${BASE}/${id}`, data), 'Could not save the quote');
  },
  replaceItems(id: string, items: QuoteLineInput[]): Promise<QuoteItem[]> {
    return call(() => apiClient.patch(`${BASE}/${id}/items`, items), 'Could not save the quote lines');
  },
  delete(id: string): Promise<void> {
    return call(() => apiClient.delete(`${BASE}/${id}`), 'Could not delete the quote');
  },

  // Lifecycle: the backend records who acted from the session.
  submitForApproval(id: string): Promise<Quote> {
    return call(() => apiClient.post(`${BASE}/${id}/submit`, {}), 'Could not submit for approval');
  },
  approvalStatus(id: string): Promise<QuoteApprovalStatus> {
    return call(() => apiClient.get(`${BASE}/${id}/approval-status`), 'Could not load the approval status');
  },
  approve(id: string, notes?: string): Promise<Quote> {
    return call(() => apiClient.post(`${BASE}/${id}/approve`, { notes }), 'Could not approve the quote');
  },
  reject(id: string, notes: string): Promise<Quote> {
    return call(() => apiClient.post(`${BASE}/${id}/reject`, { notes }), 'Could not reject the quote');
  },
  sendToCustomer(id: string): Promise<Quote> {
    return call(() => apiClient.post(`${BASE}/${id}/send`, {}), 'Could not send the quote');
  },
  recordCustomerResponse(id: string, accepted: boolean, feedback?: string): Promise<Quote> {
    return call(
      () => apiClient.post(`${BASE}/${id}/customer-response`, { accepted, feedback }),
      'Could not record the customer response',
    );
  },
  cancel(id: string, notes: string): Promise<Quote> {
    return call(() => apiClient.post(`${BASE}/${id}/cancel`, { notes }), 'Could not cancel the quote');
  },
  convertToOrder(id: string): Promise<{ quote: Quote; orderId: string; orderNumber: string }> {
    return call(() => apiClient.post(`${BASE}/${id}/convert`, {}), 'Could not convert to a sales order');
  },
  duplicate(id: string): Promise<Quote> {
    return call(() => apiClient.post(`${BASE}/${id}/duplicate`, {}), 'Could not copy the quote');
  },

  // Versions
  createVersion(id: string, changeDescription?: string): Promise<Quote> {
    return call(() => apiClient.post(`${BASE}/${id}/version`, { changeDescription }), 'Could not create a new version');
  },
  findVersions(quoteId: string): Promise<QuoteVersion[]> {
    return call(() => apiClient.get(`${BASE}/${quoteId}/versions`), 'Could not load versions');
  },
  compareQuotes(quoteIds: string[]): Promise<QuoteComparison> {
    return call(() => apiClient.post(`${BASE}/compare`, { quoteIds }), 'Could not compare quotes');
  },

  // Templates
  findAllTemplates(filters?: { category?: string; isActive?: boolean }): Promise<QuoteTemplate[]> {
    return call(() => apiClient.get(`${BASE}/templates`, { params: filters }), 'Could not load templates');
  },
  createTemplate(data: Partial<QuoteTemplate>): Promise<QuoteTemplate> {
    return call(() => apiClient.post(`${BASE}/templates`, data), 'Could not create the template');
  },
  updateTemplate(id: string, data: Partial<QuoteTemplate>): Promise<QuoteTemplate> {
    return call(() => apiClient.patch(`${BASE}/templates/${id}`, data), 'Could not save the template');
  },
  deleteTemplate(id: string): Promise<void> {
    return call(() => apiClient.delete(`${BASE}/templates/${id}`), 'Could not delete the template');
  },
  toggleTemplateFavorite(id: string): Promise<QuoteTemplate> {
    return call(() => apiClient.patch(`${BASE}/templates/${id}/toggle-favorite`, {}), 'Could not update the template');
  },
  createFromTemplate(templateId: string, data: Partial<Quote>): Promise<Quote> {
    return call(() => apiClient.post(`${BASE}/templates/${templateId}/create-quote`, data), 'Could not create the quote');
  },
};

/** What the user can do next with a quote in this status. */
export function quoteActions(status: QuoteStatus) {
  return {
    edit: status === 'Draft',
    submit: status === 'Draft',
    approve: status === 'Pending Approval',
    send: status === 'Draft' || status === 'Approved',
    respond: status === 'Sent to Customer',
    convert: status === 'Accepted',
    cancel: ['Draft', 'Pending Approval', 'Approved', 'Rejected'].includes(status),
    remove: status === 'Draft',
  };
}
