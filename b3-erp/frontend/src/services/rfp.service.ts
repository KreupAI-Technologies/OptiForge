/**
 * Customer RFPs over /sales/rfp: the RFPs we respond to, our response's
 * internal approval, and the bid's outcome (submitted, shortlisted, won,
 * lost). Errors surface as the backend's message; there is no mock fallback,
 * so a failed save never looks like a success.
 */
import apiClient from '@/lib/api-client';
import { RFP, RFPStatus, RFPDashboard, RFPStatistics } from '@/types/rfp';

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

export class RFPService {
  static getAllRFPs(filters?: {
    status?: RFPStatus;
    bidStatus?: string;
    priority?: string;
    type?: string;
    customerId?: string;
    assignedTo?: string;
    fromDate?: string;
    toDate?: string;
    search?: string;
  }): Promise<RFP[]> {
    const params = Object.fromEntries(Object.entries(filters ?? {}).filter(([, v]) => v !== undefined && v !== ''));
    return call(() => apiClient.get<RFP[]>('/sales/rfp', { params }), 'Could not load RFPs');
  }

  static getRFPById(id: string): Promise<RFP> {
    return call(() => apiClient.get<RFP>(`/sales/rfp/${id}`), 'Could not load the RFP');
  }

  static createRFP(data: Partial<RFP>): Promise<RFP> {
    return call(() => apiClient.post<RFP>('/sales/rfp', data), 'Could not create the RFP');
  }

  static updateRFP(id: string, data: Partial<RFP>): Promise<RFP> {
    return call(() => apiClient.patch<RFP>(`/sales/rfp/${id}`, data), 'Could not save the RFP');
  }

  static async deleteRFP(id: string): Promise<void> {
    await call(() => apiClient.delete(`/sales/rfp/${id}`), 'Could not delete the RFP');
  }

  static updateStatus(id: string, status: RFPStatus, updatedBy: string, comments?: string): Promise<RFP> {
    return call(
      () => apiClient.patch<RFP>(`/sales/rfp/${id}/status`, { status, updatedBy, comments }),
      'Could not change the status',
    );
  }

  static addAttachment(id: string, attachment: any, uploadedBy: string): Promise<RFP> {
    return call(() => apiClient.post<RFP>(`/sales/rfp/${id}/attachments`, { attachment, uploadedBy }), 'Could not attach the file');
  }

  static removeAttachment(id: string, attachmentId: string, updatedBy: string): Promise<RFP> {
    return call(
      () => apiClient.delete<RFP>(`/sales/rfp/${id}/attachments/${attachmentId}`, { data: { updatedBy } }),
      'Could not remove the file',
    );
  }

  static addEvaluation(id: string, evaluation: any): Promise<RFP> {
    return call(() => apiClient.post<RFP>(`/sales/rfp/${id}/evaluations`, evaluation), 'Could not save the evaluation');
  }

  /** The approver is the signed-in user; the backend ignores any name sent. */
  static approveRFP(id: string, _approver?: string, comments?: string): Promise<RFP> {
    return call(() => apiClient.post<RFP>(`/sales/rfp/${id}/approve`, { comments }), 'Could not approve');
  }

  static rejectRFP(id: string, _approver: string | undefined, comments: string): Promise<RFP> {
    return call(() => apiClient.post<RFP>(`/sales/rfp/${id}/reject`, { comments }), 'Could not reject');
  }

  static getStatistics(): Promise<RFPStatistics> {
    return call(() => apiClient.get<RFPStatistics>('/sales/rfp/statistics'), 'Could not load statistics');
  }

  static getDashboard(): Promise<RFPDashboard> {
    return call(() => apiClient.get<RFPDashboard>('/sales/rfp/dashboard'), 'Could not load the dashboard');
  }

  // Bid outcome ---------------------------------------------------------------

  static submitBid(
    id: string,
    body: { prices: Record<string, number>; validityDays?: number; submittedDate?: string; notes?: string },
  ): Promise<RFP> {
    return call(() => apiClient.post<RFP>(`/sales/rfp/${id}/bid/submit`, body), 'Could not submit the bid');
  }

  static shortlistBid(id: string, notes?: string): Promise<RFP> {
    return call(() => apiClient.post<RFP>(`/sales/rfp/${id}/bid/shortlisted`, { notes }), 'Could not record the shortlist');
  }

  static wonBid(id: string, body: { awardedValue?: number; customerPoNumber?: string; decisionDate?: string }): Promise<RFP> {
    return call(() => apiClient.post<RFP>(`/sales/rfp/${id}/bid/won`, body), 'Could not record the win');
  }

  static lostBid(id: string, body: { reason: string; competitor?: string; decisionDate?: string }): Promise<RFP> {
    return call(() => apiClient.post<RFP>(`/sales/rfp/${id}/bid/lost`, body), 'Could not record the loss');
  }

  static noBid(id: string, reason: string): Promise<RFP> {
    return call(() => apiClient.post<RFP>(`/sales/rfp/${id}/bid/no-bid`, { reason }), 'Could not record the decision');
  }
}
