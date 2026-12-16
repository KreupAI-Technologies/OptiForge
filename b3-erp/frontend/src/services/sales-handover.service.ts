/**
 * Sales-to-project handover over /sales/handovers: an approved sales order is
 * handed to the project team with its document package. Sales uploads the
 * documents and submits; the project team (another user) accepts, which
 * creates the project and moves the order on, or rejects with a reason.
 */
import apiClient from '@/lib/api-client';

export type HandoverStatus = 'Pending' | 'Submitted' | 'Accepted' | 'Rejected';

export const HANDOVER_STATUS_LABEL: Record<HandoverStatus, string> = {
  Pending: 'Preparing package',
  Submitted: 'Awaiting project team',
  Accepted: 'Accepted, project created',
  Rejected: 'Sent back to sales',
};

export interface Handover {
  id: string;
  handoverNumber: string;
  orderId?: string;
  orderNumber?: string;
  projectId?: string;
  projectNumber?: string;
  projectName: string;
  customer?: string;
  salesPerson?: string;
  projectManager?: string;
  handoverDate?: string;
  clientRequestDate?: string;
  status: HandoverStatus;
  completionPercentage: number;
  documentsAttached: number;
  requiredDocuments: number;
  contractValue?: number | string;
  notes?: string;
  createdBy?: string;
  submittedAt?: string;
  submittedBy?: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  rejectionReason?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface HandoverDocument {
  id: string;
  handoverId: string;
  name: string;
  type?: string;
  status: 'Missing' | 'Uploaded';
  required: boolean;
  attachmentId?: string;
  fileName?: string;
  content?: string;
  uploadDate?: string;
  uploadedBy?: string;
  sortOrder: number;
}

export interface EligibleOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  orderDate?: string;
  requestedDeliveryDate?: string;
  totalAmount: number | string;
}

function apiError(err: any, fallback: string): Error {
  const data = err?.response?.data;
  const msg = Array.isArray(data?.message) ? data.message.join('; ') : data?.message;
  return new Error(msg || err?.message || fallback);
}

async function call<T>(fn: () => Promise<{ data: T }>, fallback: string): Promise<T> {
  try {
    return (await fn()).data;
  } catch (err) {
    throw apiError(err, fallback);
  }
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

class SalesHandoverService {
  list(statuses?: HandoverStatus[]) {
    return call<Handover[]>(
      () => apiClient.get('/sales/handovers', { params: statuses?.length ? { status: statuses.join(',') } : {} }),
      'Failed to load handovers',
    );
  }

  get(id: string) {
    return call<Handover>(() => apiClient.get(`/sales/handovers/${id}`), 'Handover not found');
  }

  eligibleOrders() {
    return call<EligibleOrder[]>(() => apiClient.get('/sales/handovers/eligible-orders'), 'Failed to load orders');
  }

  create(body: { orderId: string; projectName?: string; projectManager?: string; clientRequestDate?: string; notes?: string }) {
    return call<Handover>(() => apiClient.post('/sales/handovers', body), 'Failed to create the handover');
  }

  update(id: string, body: { projectName?: string; projectManager?: string; clientRequestDate?: string; notes?: string }) {
    return call<Handover>(() => apiClient.put(`/sales/handovers/${id}`, body), 'Failed to save the handover');
  }

  remove(id: string) {
    return call<{ deleted: boolean }>(() => apiClient.delete(`/sales/handovers/${id}`), 'Failed to delete the handover');
  }

  documents(id: string) {
    return call<HandoverDocument[]>(() => apiClient.get(`/sales/handovers/${id}/documents`), 'Failed to load documents');
  }

  addDocument(id: string, body: { name: string; type?: string; required?: boolean }) {
    return call<HandoverDocument>(() => apiClient.post(`/sales/handovers/${id}/documents`, body), 'Failed to add the document');
  }

  /** Uploads the file (if any) to attachments, then marks the document provided. */
  async provideDocument(id: string, docId: string, input: { file?: File | null; content?: string }) {
    let attachmentId: string | undefined;
    let fileName: string | undefined;
    if (input.file) {
      const form = new FormData();
      form.append('file', input.file);
      form.append('entityType', 'sales-handover');
      form.append('entityId', id);
      const att = await call<{ id: string; fileName?: string }>(
        () => apiClient.post('/attachments', form),
        'Failed to upload the file',
      );
      attachmentId = att.id;
      fileName = att.fileName || input.file.name;
    }
    return call<HandoverDocument>(
      () => apiClient.put(`/sales/handovers/${id}/documents/${docId}`, { attachmentId, fileName, content: input.content }),
      'Failed to save the document',
    );
  }

  clearDocument(id: string, docId: string) {
    return call<{ removed: boolean }>(
      () => apiClient.delete(`/sales/handovers/${id}/documents/${docId}`),
      'Failed to clear the document',
    );
  }

  /** Where the browser downloads an uploaded document (cookie-authenticated). */
  fileUrl(attachmentId: string) {
    return `${API_URL}/attachments/${attachmentId}/download`;
  }

  submit(id: string) {
    return call<Handover>(() => apiClient.post(`/sales/handovers/${id}/submit`), 'Failed to submit the handover');
  }

  accept(
    id: string,
    body: { startDate: string; endDate: string; projectManager?: string; projectType?: string; location?: string; remarks?: string },
  ) {
    return call<Handover>(() => apiClient.post(`/sales/handovers/${id}/accept`, body), 'Failed to accept the handover');
  }

  /** The handover's production work orders; creates them if accepting did not. */
  workOrders(id: string) {
    return call<{ created: boolean; workOrders: Array<{ id: string; workOrderNumber: string; itemName: string; plannedQuantity: number; status: string }> }>(
      () => apiClient.post(`/sales/handovers/${id}/work-orders`),
      'Failed to load the work orders',
    );
  }

  reject(id: string, reason: string) {
    return call<Handover>(() => apiClient.post(`/sales/handovers/${id}/reject`, { reason }), 'Failed to reject the handover');
  }
}

export const salesHandoverService = new SalesHandoverService();
