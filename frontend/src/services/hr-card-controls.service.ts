/**
 * Corporate card controls on the NestJS backend (/hr/cards/*): block and
 * unblock cards, approve / reject / review transactions, attach receipts and
 * reconcile monthly statements.
 */
import apiClient from '@/lib/api-client';
import { AttachmentsService } from '@/services/attachments.service';

export interface CardReconciliation {
  id: string;
  reconciliationNumber: string;
  cardNumber: string;
  cardholderName?: string | null;
  employeeCode?: string | null;
  department?: string | null;
  period: string;
  statementAmount: number | string;
  recordedAmount: number | string;
  difference: number | string;
  transactions: number;
  reconciled: number;
  pending: number;
  discrepancies: number;
  recoverableAmount: number | string;
  status: 'in_progress' | 'issues' | 'completed' | string;
  notes?: string | null;
  reconciledBy?: string | null;
  reconciledAt?: string | null;
}

/** Spends at or above this need a receipt before approval (mirrors the backend rule). */
export const RECEIPT_REQUIRED_FROM = 2000;

async function call<T>(fn: () => Promise<{ data: T }>, fallback: string): Promise<T> {
  try {
    return (await fn()).data;
  } catch (err: any) {
    const d = err?.response?.data;
    const msg = Array.isArray(d?.message) ? d.message.join('; ') : d?.message;
    throw new Error(msg || err?.message || fallback);
  }
}

export const CardControls = {
  block: (id: string, reason: string) => call(() => apiClient.post(`/hr/cards/${id}/block`, { reason }), 'Could not block the card'),
  unblock: (id: string) => call(() => apiClient.post(`/hr/cards/${id}/unblock`, {}), 'Could not unblock the card'),
  approve: (id: string, note?: string) => call(() => apiClient.post(`/hr/cards/transactions/${id}/approve`, { note: note || undefined }), 'Could not approve'),
  reject: (id: string, reason: string) => call(() => apiClient.post(`/hr/cards/transactions/${id}/reject`, { reason }), 'Could not reject'),
  review: (id: string, note: string) => call(() => apiClient.post(`/hr/cards/transactions/${id}/review`, { note }), 'Could not send for review'),
  async uploadReceipt(id: string, file: File) {
    const attachment = await AttachmentsService.upload(file, 'card-transaction', id);
    return call(
      () => apiClient.post(`/hr/cards/transactions/${id}/receipt`, { receiptUrl: AttachmentsService.downloadUrl(attachment.id), fileName: file.name }),
      'Could not attach the receipt',
    );
  },
  reconciliations: () => call<CardReconciliation[]>(() => apiClient.get('/hr/cards/reconciliations'), 'Could not load reconciliations').then((r) => (Array.isArray(r) ? r : [])),
  reconcile: (body: { cardNumber: string; period: string; statementAmount: number; notes?: string }) =>
    call<CardReconciliation>(() => apiClient.post('/hr/cards/reconciliations', body), 'Could not reconcile'),
  refresh: (id: string, statementAmount?: number) =>
    call<CardReconciliation>(() => apiClient.post(`/hr/cards/reconciliations/${id}/refresh`, { statementAmount }), 'Could not re-run the reconciliation'),
};
