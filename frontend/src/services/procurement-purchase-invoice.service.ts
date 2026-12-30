// Procurement Purchase Invoices service.
// Hits the NestJS domain backend (OptiForge) at NEXT_PUBLIC_API_URL.
// Endpoint source of truth: procurement/controllers/purchase-invoice.controller.ts
//   @Controller('procurement/purchase-invoices') -> @Get() findAll

import { sessionFetch } from '@/lib/session';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await sessionFetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    let message = `Request failed (${res.status}) for ${path}`;
    try {
      const body = await res.json();
      const m = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
      if (m) message = m;
    } catch {
      /* not JSON */
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** One billed line; the server computes line total, tax and total. */
export interface PurchaseInvoiceLineInput {
  poItemId?: string;
  itemId?: string;
  itemCode?: string;
  itemName?: string;
  description?: string;
  uom?: string;
  invoicedQuantity: number;
  unitPrice: number;
  discountPercentage?: number;
  taxRate?: number;
}

export interface CreatePurchaseInvoiceInput {
  vendorInvoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  invoiceType: 'Standard' | 'Debit Note' | 'Credit Note' | 'Advance' | 'Final';
  purchaseOrderId?: string;
  purchaseOrderNumber?: string;
  vendorId: string;
  vendorName: string;
  items: PurchaseInvoiceLineInput[];
  currency?: string;
  paymentTerms?: string;
  notes?: string;
}

// Raw ORM shape is loosely typed; the page transforms it into its view model.
export const procurementPurchaseInvoiceService = {
  // GET /procurement/purchase-invoices -> PurchaseInvoice[]
  async getInvoices(): Promise<any[]> {
    const data = await request<any>('/procurement/purchase-invoices');
    return Array.isArray(data) ? data : (data?.data ?? []);
  },

  // GET /procurement/purchase-invoices/:id -> PurchaseInvoice
  async getInvoiceById(id: string): Promise<any> {
    return request<any>(`/procurement/purchase-invoices/${encodeURIComponent(id)}`);
  },

  // POST /procurement/purchase-invoices/:id/three-way-match
  //   -> { invoice: PurchaseInvoice, matchingDetails: { isMatched, matchingStatus, variances, exceptions } }
  async performThreeWayMatch(id: string): Promise<any> {
    return request<any>(
      `/procurement/purchase-invoices/${encodeURIComponent(id)}/three-way-match`,
      { method: 'POST' },
    );
  },

  // GET /procurement/purchase-invoices/pending -> invoices awaiting approval
  async getPending(): Promise<any[]> {
    const data = await request<any>('/procurement/purchase-invoices/pending');
    return Array.isArray(data) ? data : (data?.data ?? []);
  },

  // GET /procurement/purchase-invoices?status=Approved -> approved, not yet posted
  async getByStatus(status: string): Promise<any[]> {
    const data = await request<any>(`/procurement/purchase-invoices?status=${encodeURIComponent(status)}`);
    return Array.isArray(data) ? data : (data?.data ?? []);
  },

  // POST :id/submit -> { invoice, matchingDetails } (matches on the way in)
  async submit(id: string): Promise<any> {
    return request<any>(`/procurement/purchase-invoices/${encodeURIComponent(id)}/submit`, { method: 'POST' });
  },

  // POST :id/approve { notes } (notes required when the invoice did not match)
  async approve(id: string, notes?: string): Promise<any> {
    return request<any>(`/procurement/purchase-invoices/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      body: JSON.stringify(notes ? { notes } : {}),
    });
  },

  // POST :id/reject { reason }
  async reject(id: string, reason: string): Promise<any> {
    return request<any>(`/procurement/purchase-invoices/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  // POST :id/post-to-accounting -> journal against GRNI / expense, GST input, payable
  async postToAccounting(id: string): Promise<any> {
    return request<any>(`/procurement/purchase-invoices/${encodeURIComponent(id)}/post-to-accounting`, {
      method: 'POST',
    });
  },

  // POST /procurement/purchase-invoices -> a Draft invoice (submit to match it)
  async create(data: CreatePurchaseInvoiceInput): Promise<any> {
    return request<any>('/procurement/purchase-invoices', { method: 'POST', body: JSON.stringify(data) });
  },

  // DELETE /procurement/purchase-invoices/:id (draft only)
  async remove(id: string): Promise<void> {
    await request<void>(`/procurement/purchase-invoices/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
};
