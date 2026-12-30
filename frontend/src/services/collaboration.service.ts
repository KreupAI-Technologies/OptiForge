import { sessionFetch } from '@/lib/session';
import { apiClient } from './api/client';

// ============================================================================
// TYPES - Team Activity
// ============================================================================

export type ActivityType = 'create' | 'update' | 'delete' | 'comment' | 'assign' | 'complete' | 'approve' | 'reject' | 'upload' | 'download' | 'share' | 'mention';
export type ResourceActivityType = 'work_order' | 'production_plan' | 'shift' | 'machine' | 'quality_check' | 'maintenance' | 'inventory' | 'document' | 'other';
export type UserStatus = 'online' | 'away' | 'busy' | 'offline';

export interface TeamActivity {
  id: string;
  companyId: string;
  activityType: ActivityType;
  activityDescription: string;
  activityAt: Date;
  userId: string;
  userName: string;
  userAvatar?: string;
  userStatus?: UserStatus;
  teamId?: string;
  teamName?: string;
  resourceType?: ResourceActivityType;
  resourceId?: string;
  resourceName?: string;
  oldValue?: any;
  newValue?: any;
  metadata?: any;
  isImportant: boolean;
  createdAt: Date;
}

// ============================================================================
// TYPES - Team Message
// ============================================================================

export type MessageType = 'text' | 'file' | 'image' | 'system' | 'announcement';
export type ChannelType = 'direct' | 'group' | 'shift' | 'department' | 'broadcast';

export interface TeamMessage {
  id: string;
  companyId: string;
  channelId: string;
  channelType: ChannelType;
  channelName?: string;
  messageType: MessageType;
  content: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  replyToId?: string;
  mentions?: string[];
  attachments?: any[];
  reactions?: any[];
  readBy?: string[];
  isEdited: boolean;
  editedAt?: Date;
  isPinned: boolean;
  isDeleted: boolean;
  sentAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

// ============================================================================
// TYPES - Shift Handoff
// ============================================================================

export type HandoffStatus = 'pending' | 'in_progress' | 'completed' | 'acknowledged';
export type HandoffShiftType = 'morning' | 'afternoon' | 'night' | 'custom';
export type ItemPriority = 'low' | 'medium' | 'high' | 'critical';

export interface ShiftHandoff {
  id: string;
  companyId: string;
  handoffDate: Date;
  outgoingShiftType: HandoffShiftType;
  incomingShiftType: HandoffShiftType;
  outgoingShiftId: string;
  incomingShiftId: string;
  outgoingUserId: string;
  outgoingUserName: string;
  incomingUserId?: string;
  incomingUserName?: string;
  workstationId?: string;
  workstationName?: string;
  productionLineId?: string;
  productionLineName?: string;
  status: HandoffStatus;
  checklistItems?: any[];
  activeIssues?: any[];
  productionStatus?: any;
  pendingTasks?: any[];
  safetyNotes?: any[];
  generalNotes?: string;
  handoffStartedAt?: Date;
  handoffCompletedAt?: Date;
  acknowledgedAt?: Date;
  acknowledgementNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ============================================================================
// TYPES - Customer Portal Access
// ============================================================================

export type PortalAccessLevel = 'view_only' | 'limited' | 'standard' | 'full';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

export interface CustomerPortalAccess {
  id: string;
  companyId: string;
  customerId: string;
  customerName: string;
  contactEmail: string;
  contactName: string;
  accessLevel: PortalAccessLevel;
  approvalStatus: ApprovalStatus;
  approvedBy?: string;
  approvedAt?: Date;
  moduleAccess?: string[];
  dataFilters?: any;
  documentAccess?: string[];
  notificationPreferences?: any;
  lastLoginAt?: Date;
  loginCount: number;
  accessToken?: string;
  tokenExpiresAt?: Date;
  validFrom?: Date;
  validUntil?: Date;
  isActive: boolean;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ============================================================================
// SERVICE CLASS
// ============================================================================

class CollaborationService {
  // Team activity feed (production/collaboration/team-activities)
  async logActivity(data: {
    companyId: string;
    userId: string;
    userName: string;
    activityType: ActivityType;
    description: string;
    resourceType?: ResourceActivityType;
    resourceId?: string;
    resourceName?: string;
    metadata?: any;
  }): Promise<TeamActivity> {
    const response = await apiClient.post<TeamActivity>('/production/collaboration/team-activities', data);
    return response.data;
  }

  async getRecentActivity(companyId: string, limit?: number): Promise<TeamActivity[]> {
    let url = `/production/collaboration/team-activities/recent?companyId=${companyId}`;
    if (limit) url += `&limit=${limit}`;
    const response = await apiClient.get<TeamActivity[]>(url);
    return response.data;
  }
}

export const collaborationService = new CollaborationService();

// ============================================================================
// COLLABORATION ORPHAN PAGES — files / folders / channels / messages
// Direct fetch against the NestJS collaboration module (port 3001, /api/v1)
// the signed-in company (the server resolves it). Reads are defensive and resolve to an array.
// ============================================================================

const COLLAB_API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

async function collabGetJson<T>(path: string): Promise<T> {
  const res = await sessionFetch(`${COLLAB_API_BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    credentials: 'include',
  });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json() as Promise<T>;
}

async function collabPostJson<T>(path: string, body: unknown): Promise<T> {
  const res = await sessionFetch(`${COLLAB_API_BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = json && typeof json === 'object' ? (json as any).message : null;
    throw new Error(Array.isArray(msg) ? msg.join(', ') : msg || `Request failed (${res.status})`);
  }
  return json as T;
}

function collabToArray<T = any>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === 'object' && Array.isArray((raw as any).data)) {
    return (raw as any).data as T[];
  }
  return [];
}

export interface CollabFolderItem {
  id: string;
  name?: string;
  itemCount?: number;
  sizeBytes?: number | string;
  owner?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface CollabFileItem {
  id: string;
  name?: string;
  fileType?: string;
  sizeBytes?: number | string;
  owner?: string;
  isStarred?: boolean;
  isShared?: boolean;
  updatedAt?: string;
  [key: string]: any;
}

export interface CollabChannelItem {
  id: string;
  name?: string;
  channelType?: string;
  lastMessage?: string;
  lastMessageAt?: string;
  unreadCount?: number;
  memberCount?: number;
  status?: string;
  [key: string]: any;
}

export interface CollabMessageItem {
  id: string;
  channelId?: string;
  senderName?: string;
  senderId?: string;
  content?: string;
  messageType?: string;
  status?: string;
  sentAt?: string;
  createdAt?: string;
  [key: string]: any;
}

export const collaborationOrphanService = {
  async getFolders(): Promise<CollabFolderItem[]> {
    return collabToArray<CollabFolderItem>(await collabGetJson('/collaboration/folders'));
  },
  async getFiles(): Promise<CollabFileItem[]> {
    return collabToArray<CollabFileItem>(await collabGetJson('/collaboration/files'));
  },
  async getChannels(): Promise<CollabChannelItem[]> {
    return collabToArray<CollabChannelItem>(await collabGetJson('/collaboration/channels'));
  },
  async getMessages(channelId?: string): Promise<CollabMessageItem[]> {
    const q = channelId ? `?channelId=${encodeURIComponent(channelId)}` : '';
    return collabToArray<CollabMessageItem>(await collabGetJson(`/collaboration/messages${q}`));
  },
  async createChannel(name: string, channelType: 'channel' | 'group' | 'direct' = 'channel'): Promise<CollabChannelItem> {
    return collabPostJson<CollabChannelItem>('/collaboration/channels', { name, channelType });
  },
  async sendMessage(channelId: string, content: string): Promise<CollabMessageItem> {
    return collabPostJson<CollabMessageItem>('/collaboration/messages', { channelId, content });
  },
};
