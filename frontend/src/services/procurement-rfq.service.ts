import apiClient from '@/lib/api-client';

/**
 * Procurement RFQ client (GAP-23). Endpoint source of truth:
 *   backend procurement/controllers/rfq.controller.ts           (/procurement/rfqs)
 *   backend procurement/controllers/rfq-bid.controller.ts       (/procurement/rfq/:id/bids)
 *   backend procurement/controllers/rfq-template.controller.ts  (/procurement/rfq/templates)
 */

/** Turn an axios failure into an Error carrying the backend's message. */
async function call<T>(request: Promise<{ data: T }>): Promise<T> {
  try {
    return (await request).data;
  } catch (err: unknown) {
    const e = err as { response?: { data?: { message?: string | string[] } }; message?: string };
    const msg = e.response?.data?.message;
    throw new Error(Array.isArray(msg) ? msg.join(', ') : msg || e.message || 'Request failed');
  }
}

export interface RFQBid {
  id: string;
  companyId: string;
  rfqId: string;
  supplierId?: string;
  supplierName: string;
  amount: number;
  status: 'submitted' | 'shortlisted' | 'rejected' | 'awarded';
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface RFQTemplate {
  id: string;
  companyId: string;
  name: string;
  category?: string;
  type: string;
  description?: string;
  content?: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
}

// ==================== TypeScript Interfaces ====================

export type RFQStatus = 'Draft' | 'Sent' | 'Responses Received' | 'Under Evaluation' | 'Awarded' | 'Cancelled' | 'Expired';
export type QuoteStatus = 'Pending' | 'Received' | 'Evaluated' | 'Selected' | 'Rejected';

export interface RFQItem {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  description?: string;
  quantity: number;
  unit: string;
  specifications?: string;
  targetPrice?: number;
  requiredDate: string;
}

export interface VendorQuoteItem {
  rfqItemId: string;
  itemCode: string;
  itemName: string;
  quotedQuantity: number;
  unit: string;
  unitPrice: number;
  totalPrice: number;
  leadTimeDays: number;
  remarks?: string;
}

export interface VendorQuote {
  id: string;
  rfqId: string;
  vendorId: string;
  vendorCode: string;
  vendorName: string;
  quoteNumber?: string;
  quoteDate?: string;
  validUntil?: string;
  status: QuoteStatus;
  currency: string;
  subtotal: number;
  discountPercentage: number;
  discountAmount: number;
  taxAmount: number;
  shippingCost: number;
  totalAmount: number;
  paymentTerms?: string;
  deliveryTerms?: string;
  warrantyTerms?: string;
  items: VendorQuoteItem[];
  attachments?: {
    id: string;
    fileName: string;
    fileUrl: string;
  }[];
  evaluationScore?: number;
  evaluationNotes?: string;
  receivedAt?: string;
  evaluatedAt?: string;
  evaluatedBy?: string;
}

export interface RFQCommercialTerms {
  paymentTerms?: string;
  deliveryTerms?: string;
  incoterms?: string;
  inspectionRequirements?: string;
}

export interface ProcurementRFQ {
  id: string;
  rfqNumber: string;
  title: string;
  description?: string;
  status: RFQStatus;
  prReference?: string;
  projectId?: string;
  projectName?: string;
  department: string;
  requestedBy: string;
  requestedByName: string;
  createdDate: string;
  responseDeadline: string;
  requiredDeliveryDate: string;
  currency: string;
  estimatedBudget?: number;
  items: RFQItem[];
  invitedVendors: {
    vendorId: string;
    vendorCode: string;
    vendorName: string;
    email: string;
    sentAt?: string;
    viewedAt?: string;
  }[];
  quotes: VendorQuote[];
  awardedVendorId?: string;
  awardedVendorName?: string;
  awardedQuoteId?: string;
  awardedAt?: string;
  awardedBy?: string;
  awardedByName?: string;
  convertedToPOId?: string;
  convertedToPONumber?: string;
  notes?: string;
  terms?: string;
  issueDate?: string;
  validityDays?: number;
  commercialTerms?: RFQCommercialTerms;
  evaluationCriteria?: { price?: number; quality?: number; deliveryTime?: number; paymentTerms?: number };
  attachments?: {
    id: string;
    fileName: string;
    fileType: string;
    fileUrl: string;
    uploadedAt: string;
  }[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateRFQDto {
  title: string;
  description?: string;
  prReference?: string;
  projectId?: string;
  department: string;
  responseDeadline: string;
  requiredDeliveryDate: string;
  currency: string;
  estimatedBudget?: number;
  notes?: string;
  terms?: string;
  issueDate?: string;
  validityDays?: number;
  commercialTerms?: RFQCommercialTerms;
  evaluationCriteria?: { price?: number; quality?: number; deliveryTime?: number; paymentTerms?: number };
  items: {
    itemId: string;
    itemCode?: string;
    itemName?: string;
    description?: string;
    unit?: string;
    quantity: number;
    specifications?: string;
    targetPrice?: number;
    requiredDate: string;
  }[];
  vendorIds: string[];
  /** Invited vendors with their names, when the screen has them. */
  vendors?: RFQVendorInput[];
}

export interface RFQVendorInput {
  vendorId: string;
  vendorCode?: string;
  vendorName?: string;
  email?: string;
}

export interface RecordQuoteDto {
  vendorId: string;
  quoteNumber?: string;
  validUntil?: string;
  items: { rfqItemId: string; unitPrice: number; quotedQuantity?: number; leadTimeDays?: number; remarks?: string }[];
  discountPercentage?: number;
  taxAmount?: number;
  shippingCost?: number;
  paymentTerms?: string;
  deliveryTerms?: string;
  warrantyTerms?: string;
  notes?: string;
}

export interface UpdateRFQDto extends Partial<CreateRFQDto> {
  status?: RFQStatus;
}

export interface QuoteComparisonResult {
  rfqId: string;
  rfqNumber: string;
  items: {
    itemId: string;
    itemCode: string;
    itemName: string;
    quantity: number;
    unit: string;
    vendorQuotes: {
      vendorId: string;
      vendorName: string;
      unitPrice: number;
      totalPrice: number;
      leadTimeDays: number;
      isLowest: boolean;
      isFastest: boolean;
    }[];
    lowestPrice: number;
    averagePrice: number;
    highestPrice: number;
  }[];
  vendorSummary: {
    vendorId: string;
    vendorName: string;
    totalAmount: number;
    averageLeadTime: number;
    discountPercentage: number;
    overallScore?: number;
    recommendation?: string;
  }[];
  recommendedVendorId?: string;
  recommendedVendorName?: string;
}

export interface RFQFilters {
  status?: RFQStatus;
  department?: string;
  vendorId?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  page?: number;
  limit?: number;
}

// ==================== Service Class ====================

class ProcurementRFQService {
  getAllRFQs(filters?: RFQFilters): Promise<{ data: ProcurementRFQ[]; total: number }> {
    const params = new URLSearchParams();
    Object.entries(filters ?? {}).forEach(([key, value]) => {
      if (value !== undefined && value !== '') params.append(key, String(value));
    });
    const qs = params.toString();
    return call(apiClient.get(`/procurement/rfqs${qs ? `?${qs}` : ''}`));
  }

  getRFQById(id: string): Promise<ProcurementRFQ> {
    return call(apiClient.get(`/procurement/rfqs/${id}`));
  }

  createRFQ(data: CreateRFQDto): Promise<ProcurementRFQ> {
    return call(apiClient.post('/procurement/rfqs', data));
  }

  updateRFQ(id: string, data: UpdateRFQDto): Promise<ProcurementRFQ> {
    return call(apiClient.put(`/procurement/rfqs/${id}`, data));
  }

  deleteRFQ(id: string): Promise<void> {
    return call(apiClient.delete(`/procurement/rfqs/${id}`));
  }

  sendRFQ(id: string): Promise<ProcurementRFQ> {
    return call(apiClient.post(`/procurement/rfqs/${id}/send`, {}));
  }

  compareQuotes(id: string): Promise<QuoteComparisonResult> {
    return call(apiClient.get(`/procurement/rfqs/${id}/compare`));
  }

  recordQuote(id: string, data: RecordQuoteDto): Promise<ProcurementRFQ> {
    return call(apiClient.post(`/procurement/rfqs/${id}/quotes`, data));
  }

  evaluateQuote(id: string, quoteId: string, score: number, notes?: string): Promise<ProcurementRFQ> {
    return call(apiClient.post(`/procurement/rfqs/${id}/quotes/${quoteId}/evaluate`, { score, notes }));
  }

  awardRFQ(id: string, vendorId: string, justification?: string): Promise<ProcurementRFQ> {
    return call(apiClient.post(`/procurement/rfqs/${id}/award`, { vendorId, justification }));
  }

  cancelRFQ(id: string, reason: string): Promise<ProcurementRFQ> {
    return call(apiClient.post(`/procurement/rfqs/${id}/cancel`, { reason }));
  }

  addVendorToRFQ(id: string, vendorId: string, vendorCode: string, vendorName: string, email: string): Promise<ProcurementRFQ> {
    return call(
      apiClient.post(`/procurement/rfqs/${id}/vendors`, {
        vendorId,
        vendorCode,
        vendorName,
        ...(email ? { email } : {}),
      }),
    );
  }

  removeVendorFromRFQ(id: string, vendorId: string): Promise<ProcurementRFQ> {
    return call(apiClient.delete(`/procurement/rfqs/${id}/vendors/${vendorId}`));
  }

  convertToPO(id: string, deliveryAddress?: string): Promise<{ rfq: ProcurementRFQ; poId: string; poNumber: string }> {
    return call(apiClient.post(`/procurement/rfqs/${id}/convert-to-po`, deliveryAddress ? { deliveryAddress } : {}));
  }

  getRFQStats(): Promise<{
    totalRFQs: number;
    draftCount: number;
    sentCount: number;
    underEvaluationCount: number;
    awardedCount: number;
    totalEstimatedValue: number;
  }> {
    return call(apiClient.get('/procurement/rfqs/stats'));
  }

  // ==================== Bids ====================

  getBids(rfqId: string): Promise<RFQBid[]> {
    return call(apiClient.get(`/procurement/rfq/${rfqId}/bids`));
  }

  createBid(rfqId: string, data: Partial<RFQBid>): Promise<RFQBid> {
    return call(apiClient.post(`/procurement/rfq/${rfqId}/bids`, data));
  }

  shortlistBid(bidId: string, notes?: string): Promise<RFQBid> {
    return call(apiClient.post(`/procurement/rfq/bids/${bidId}/shortlist`, { notes }));
  }

  rejectBid(bidId: string, notes?: string): Promise<RFQBid> {
    return call(apiClient.post(`/procurement/rfq/bids/${bidId}/reject`, { notes }));
  }

  awardBid(bidId: string, notes?: string): Promise<RFQBid> {
    return call(apiClient.post(`/procurement/rfq/bids/${bidId}/award`, { notes }));
  }

  // ==================== Templates ====================

  getTemplates(): Promise<RFQTemplate[]> {
    return call(apiClient.get('/procurement/rfq/templates'));
  }

  createTemplate(data: Partial<RFQTemplate>): Promise<RFQTemplate> {
    return call(apiClient.post('/procurement/rfq/templates', data));
  }

  deleteTemplate(id: string): Promise<void> {
    return call(apiClient.delete(`/procurement/rfq/templates/${id}`));
  }
}

export const procurementRFQService = new ProcurementRFQService();
