/**
 * The CPQ approval inbox over /cpq/approval-items. Quotes, proposals and
 * contracts open an item when they are submitted for approval; deciding an
 * item approves or rejects that record on the server (the decider can't be
 * the requester). payload.recordId links the item to its record.
 */
import { apiClient, call } from './http';

export type ApprovalCategory = 'quote' | 'contract' | 'discount' | 'legal' | 'executive' | 'proposal';
export type ApprovalItemStatus = 'pending' | 'approved' | 'rejected' | 'escalated';
export type ApprovalItemPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface ApprovalComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface CPQApprovalItem {
  id: string;
  companyId: string;
  category: ApprovalCategory;
  reference: string | null;
  title: string | null;
  customerName: string | null;
  value: number | null;
  requestedBy: string | null;
  status: ApprovalItemStatus;
  priority: ApprovalItemPriority;
  reason: string | null;
  dueDate: string | null;
  payload: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

const B = '/cpq/approval-items';

export const cpqApprovalService = {
  findAll(filters?: { category?: ApprovalCategory; status?: ApprovalItemStatus }): Promise<CPQApprovalItem[]> {
    return call(() => apiClient.get(B, { params: filters }), 'Could not load approvals');
  },
  findOne(id: string): Promise<CPQApprovalItem> {
    return call(() => apiClient.get(`${B}/${id}`), 'Could not load the approval');
  },
  create(data: Partial<CPQApprovalItem>): Promise<CPQApprovalItem> {
    return call(() => apiClient.post(B, data), 'Could not raise the approval request');
  },
  /** approved / rejected (comment required) / escalated. */
  decide(id: string, status: Exclude<ApprovalItemStatus, 'pending'>, comment?: string): Promise<CPQApprovalItem> {
    return call(() => apiClient.post(`${B}/${id}/decision`, { status, comment }), 'Could not record the decision');
  },
  addComment(id: string, text: string): Promise<CPQApprovalItem> {
    return call(() => apiClient.post(`${B}/${id}/comments`, { text }), 'Could not add the comment');
  },
};

export const approvalComments = (item: CPQApprovalItem): ApprovalComment[] =>
  Array.isArray(item.payload?.comments) ? (item.payload!.comments as ApprovalComment[]) : [];

/** Where the record behind an inbox item lives in the UI. */
export function approvalRecordHref(item: CPQApprovalItem): string | null {
  const id = item.payload?.recordId as string | undefined;
  if (!id) return null;
  if (item.category === 'quote' || item.category === 'discount') return `/cpq/quotes/view/${id}`;
  if (item.category === 'proposal') return `/cpq/proposals/${id}`;
  if (item.payload?.recordType === 'quote') return `/cpq/quotes/view/${id}`;
  return `/cpq/contracts/${id}`;
}
