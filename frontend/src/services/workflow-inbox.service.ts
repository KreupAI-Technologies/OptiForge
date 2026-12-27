import { apiClient } from './api/client';

export type InboxFolder = 'inbox' | 'snoozed' | 'sent' | 'done' | 'all' | 'queue';
export type InboxFilter = 'unread' | 'flagged' | 'overdue' | 'due-soon';
export type InboxSort = 'newest' | 'oldest' | 'due' | 'priority';
export type InboxAction = 'approve' | 'reject' | 'send-back' | 'delegate';

/** One line of the inbox. `key` is the approval's id, or `queue-<id>` for the company queue. */
export interface InboxItem {
  key: string;
  source: 'approval' | 'queue';
  reference: string;
  type: string;
  typeLabel: string;
  subject: string;
  requester: string;
  receivedAt: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  step: number;
  totalSteps: number;
  dueAt: string | null;
  sla: 'on-track' | 'warning' | 'breached' | null;
  amount: number | null;
  currency: string | null;
  unread: boolean;
  flagged: boolean;
  snoozedUntil: string | null;
  canDecide: boolean;
  comments: number;
  attachments: number;
  preview: string | null;
}

export interface InboxCounts {
  inbox: number;
  unread: number;
  flagged: number;
  overdue: number;
  dueSoon: number;
  snoozed: number;
  sent: number;
  done: number;
  /** null: the user may not open this folder. */
  all: number | null;
  queue: number | null;
}

export interface InboxPage {
  items: InboxItem[];
  total: number;
  page: number;
  pageSize: number;
  types: { value: string; label: string }[];
  counts: InboxCounts;
}

export interface InboxRecord {
  kind: string;
  number: string;
  status: string | null;
  url: string;
  amount: number | null;
  currency: string | null;
  facts: { label: string; value: string | number; kind?: 'money' | 'date' }[];
  lines: { item: string; quantity: number | null; unit: string | null; price: number | null; total: number | null }[];
}

export interface InboxStep {
  stepNumber: number;
  approver: string;
  role: string | null;
  status: string;
  decidedAt: string | null;
  comments: string | null;
  delegatedFrom: string | null;
  delegationReason: string | null;
}

export interface InboxDetail extends InboxItem {
  description: string | null;
  completedAt: string | null;
  canDelegate: boolean;
  canComment: boolean;
  steps: InboxStep[];
  record: InboxRecord | null;
  /** The reader's role does not open this kind of record. */
  recordHidden: boolean;
  /** Page the request was raised from; company queue only. */
  link: string | null;
  project: { name: string; code: string | null; url: string } | null;
  thread: { id: string; author: string; body: string; at: string }[];
  files: { id: string; name: string; size: number | null; mimeType: string | null; url: string }[];
}

export interface InboxQuery {
  folder?: InboxFolder;
  filter?: InboxFilter;
  sort?: InboxSort;
  search?: string;
  type?: string;
  page?: number;
  pageSize?: number;
}

export interface InboxActionResult {
  done: string[];
  failed: { key: string; message: string }[];
}

const BASE = '/workflow/inbox';

export const workflowInboxService = {
  async list(query: InboxQuery = {}): Promise<InboxPage> {
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(query)) if (value) params.set(name, String(value));
    return (await apiClient.get<InboxPage>(`${BASE}?${params.toString()}`)).data;
  },

  /** By key, or by the number of the record (PR-2026-0001). */
  async detail(ref: string): Promise<InboxDetail> {
    return (await apiClient.get<InboxDetail>(`${BASE}/${encodeURIComponent(ref)}`)).data;
  },

  /** People an approval can be handed on to. */
  async people(): Promise<{ id: string; name: string }[]> {
    return (await apiClient.get<{ id: string; name: string }[]>(`${BASE}/people`)).data ?? [];
  },

  /** The same decision on up to 100 items; the ones refused come back with the reason. */
  async act(keys: string[], action: InboxAction, comment?: string, toUserId?: string): Promise<InboxActionResult> {
    return (await apiClient.post<InboxActionResult>(`${BASE}/action`, { keys, action, comment, toUserId })).data;
  },

  async mark(keys: string[], marks: { read?: boolean; flagged?: boolean; snoozedUntil?: string | null }): Promise<void> {
    await apiClient.post(`${BASE}/marks`, { keys, ...marks });
  },
};
