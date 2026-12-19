import { apiClient } from './api/client';

// ==================== TypeScript Interfaces ====================

export type MessageType =
  | 'inquiry'
  | 'clarification'
  | 'quotation_update'
  | 'negotiation'
  | 'general'
  | 'document_request'
  | 'specification_change'
  | 'deadline_extension'
  | 'award_notification'
  | 'rejection_notification';

export type MessageStatus = 'draft' | 'sent' | 'delivered' | 'read' | 'replied' | 'archived';
export type MessagePriority = 'low' | 'normal' | 'high' | 'urgent';

export interface MessageAttachment {
  fileName: string;
  fileUrl: string;
  fileSize: number;
  fileType: string;
  uploadedAt: string;
}

export interface VendorMessage {
  id: string;
  companyId: string;
  rfqId: string;
  rfqNumber: string;
  quotationId?: string;
  vendorId: string;
  vendorName: string;
  vendorEmail?: string;
  vendorContactPerson?: string;
  messageType: MessageType;
  priority: MessagePriority;
  subject: string;
  message: string;
  status: MessageStatus;
  isOutbound: boolean;
  parentMessageId?: string;
  threadId?: string;
  attachments?: MessageAttachment[];
  sentAt?: string;
  deliveredAt?: string;
  readAt?: string;
  repliedAt?: string;
  requiresResponse: boolean;
  responseDeadline?: string;
  isResponded: boolean;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMessageDto {
  companyId: string;
  rfqId: string;
  rfqNumber: string;
  quotationId?: string;
  vendorId: string;
  vendorName: string;
  vendorEmail?: string;
  vendorContactPerson?: string;
  messageType: MessageType;
  priority?: MessagePriority;
  subject: string;
  message: string;
  isOutbound: boolean;
  attachments?: MessageAttachment[];
  requiresResponse?: boolean;
  responseDeadline?: string;
  createdBy: string;
  createdByName: string;
}

export interface MessageFilter {
  companyId: string;
  rfqId?: string;
  vendorId?: string;
  messageType?: MessageType;
  status?: MessageStatus;
  isOutbound?: boolean;
  requiresResponse?: boolean;
  fromDate?: string;
  toDate?: string;
  page?: number;
  limit?: number;
}

export interface MessageResponse {
  data: VendorMessage[];
  total: number;
  page: number;
  limit: number;
}

// ==================== Service Class ====================

class VendorCollaborationService {
  private baseUrl = '/procurement/vendor-collaboration';

  async createMessage(dto: CreateMessageDto): Promise<VendorMessage> {
    const response = await apiClient.post<VendorMessage>(`${this.baseUrl}/messages`, dto);
    return response.data;
  }

  async getMessages(filter: MessageFilter): Promise<MessageResponse> {
    const params = new URLSearchParams();
    params.append('companyId', filter.companyId);
    if (filter.rfqId) params.append('rfqId', filter.rfqId);
    if (filter.vendorId) params.append('vendorId', filter.vendorId);
    if (filter.messageType) params.append('messageType', filter.messageType);
    if (filter.status) params.append('status', filter.status);
    if (filter.isOutbound !== undefined) params.append('isOutbound', String(filter.isOutbound));
    if (filter.requiresResponse !== undefined)
      params.append('requiresResponse', String(filter.requiresResponse));
    if (filter.fromDate) params.append('fromDate', filter.fromDate);
    if (filter.toDate) params.append('toDate', filter.toDate);
    if (filter.page) params.append('page', filter.page.toString());
    if (filter.limit) params.append('limit', filter.limit.toString());

    const response = await apiClient.get<MessageResponse>(
      `${this.baseUrl}/messages?${params.toString()}`
    );
    return response.data;
  }

  async getMessageById(id: string): Promise<VendorMessage> {
    const response = await apiClient.get<VendorMessage>(`${this.baseUrl}/messages/${id}`);
    return response.data;
  }

  async sendMessage(id: string): Promise<VendorMessage> {
    const response = await apiClient.post<VendorMessage>(`${this.baseUrl}/messages/${id}/send`, {});
    return response.data;
  }

  async markAsRead(id: string): Promise<VendorMessage> {
    const response = await apiClient.post<VendorMessage>(`${this.baseUrl}/messages/${id}/read`, {});
    return response.data;
  }

  async replyToMessage(
    parentMessageId: string,
    dto: {
      companyId: string;
      messageType: MessageType;
      priority?: MessagePriority;
      subject: string;
      message: string;
      isOutbound: boolean;
      attachments?: MessageAttachment[];
      requiresResponse?: boolean;
      responseDeadline?: string;
      createdBy: string;
      createdByName: string;
    }
  ): Promise<VendorMessage> {
    const response = await apiClient.post<VendorMessage>(
      `${this.baseUrl}/messages/${parentMessageId}/reply`,
      dto
    );
    return response.data;
  }

  async getThread(threadId: string): Promise<VendorMessage[]> {
    const response = await apiClient.get<VendorMessage[]>(`${this.baseUrl}/thread/${threadId}`);
    return response.data;
  }

  async getRfqMessages(rfqId: string): Promise<VendorMessage[]> {
    const response = await apiClient.get<VendorMessage[]>(
      `${this.baseUrl}/rfq/${rfqId}/messages`
    );
    return response.data;
  }

  async getPendingResponses(companyId: string): Promise<VendorMessage[]> {
    const response = await apiClient.get<VendorMessage[]>(
      `${this.baseUrl}/pending-responses?companyId=${companyId}`
    );
    return response.data;
  }

  async getUnreadCount(companyId: string, isOutbound: boolean): Promise<number> {
    const response = await apiClient.get<{ count: number }>(
      `${this.baseUrl}/unread-count?companyId=${companyId}&isOutbound=${isOutbound}`
    );
    return response.data.count;
  }

  async archiveMessage(id: string): Promise<VendorMessage> {
    const response = await apiClient.post<VendorMessage>(
      `${this.baseUrl}/messages/${id}/archive`,
      {}
    );
    return response.data;
  }

  async deleteMessage(id: string): Promise<void> {
    await apiClient.delete(`${this.baseUrl}/messages/${id}`);
  }
}

export const vendorCollaborationService = new VendorCollaborationService();
