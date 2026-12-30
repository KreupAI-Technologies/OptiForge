/**
 * CRM Service
 * Comprehensive service for all CRM module API operations
 */

import { sessionFetch } from '@/lib/session';
import { CUSTOMER } from '@/lib/crm/customer-record';
import { fromRecord, toRecord, toRecordUpdate, type RecordShape } from '@/lib/record-shape';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Helper Functions
// ============================================================================

// The server scopes every call to the signed-in company.
const DEFAULT_COMPANY_ID =
  process.env.NEXT_PUBLIC_DEFAULT_COMPANY_ID || 'test';

async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const response = await sessionFetch(`${API_BASE_URL}${endpoint}`, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (!response.ok) {
    let message = `API Error: ${response.status} ${response.statusText}`;
    try {
      const body = await response.json();
      const m = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
      if (m) message = String(m);
    } catch {
      /* not JSON */
    }
    throw new Error(message);
  }

  // Handle 204 No Content
  if (response.status === 204) {
    return undefined as T;
  }

  // A 200 without a body means "nothing found"; parsing it would only say "Unexpected end of JSON input".
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
}

function buildQueryParams(params: Record<string, any>): string {
  const queryParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      queryParams.set(key, String(value));
    }
  });
  const queryString = queryParams.toString();
  return queryString ? `?${queryString}` : '';
}

/**
 * Defensive list normaliser. Backends variously return a bare array, a
 * `{ data: [...] }` envelope, or `{ items: [...] }`. Callers can wrap any
 * list-returning request in this to always receive an array.
 */
export function asArray<T = any>(payload: any): T[] {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.data)) return payload.data;
  if (payload && Array.isArray(payload.items)) return payload.items;
  if (payload && Array.isArray(payload.results)) return payload.results;
  return [];
}

// ============================================================================
// Field names: what the screens call a field, and where the API keeps it
// ============================================================================

const CONTACT: RecordShape = {
  names: { company: 'customerName', companyName: 'customerName', title: 'position', type: 'contactType' },
  bag: 'details',
  extras: [
    'salutation',
    'fax',
    'website',
    'accountLink',
    'reportsTo',
    'birthday',
    'assistant',
    'assistantPhone',
    'facebook',
    'preferredContactMethod',
  ],
};

const CONTRACT: RecordShape = {
  names: {
    value: 'contractValue',
    category: 'type',
    customerCompany: 'customerName',
    customer: 'contactName',
    customerEmail: 'contactEmail',
    assignedTo: 'ownerName',
    createdDate: 'createdAt',
  },
  bag: 'details',
  extras: ['paymentTerms', 'recurringValue', 'customerPhone', 'customerAddress', 'deliverables', 'tags', 'templateId'],
};

const TICKET: RecordShape = {
  names: { customerCompany: 'customerName', customer: 'contactName', assignedTo: 'assignedToName' },
};

const OPPORTUNITY: RecordShape = {
  names: { account: 'customerName', internalNotes: 'notes' },
  bag: 'customFields',
  extras: [
    'contactName',
    'contactEmail',
    'contactPhone',
    'type',
    'nextStep',
    'productInterest',
    'competitors',
    'customerRequirements',
    'painPoints',
    'decisionCriteria',
    'timeline',
  ],
};

const INTERACTION: RecordShape = {
  names: { performedBy: 'performedByName' },
  bag: 'metadata',
  extras: ['customer', 'relatedOpportunity', 'relatedOrder'],
};

const KNOWLEDGE: RecordShape = {
  names: { excerpt: 'summary', author: 'authorName' },
  bag: 'details',
  extras: ['type', 'difficultyLevel', 'estimatedReadTime', 'isPinned'],
};
const readArticle = (row: CrmKnowledgeArticle) => fromRecord(KNOWLEDGE, row);

/** Reads and writes one kind of record at `path`, in the screens' field names. */
function recordApi<T>(path: string, shape: RecordShape, name: string, fill: (row: any) => any = (row) => row) {
  const load = async (id: string) => {
    const row = await request<any>(`${path}/${id}`);
    if (!row) throw new Error(`${name} not found`);
    return row;
  };
  const read = (row: any) => fill(fromRecord<any>(shape, row)) as T;
  return {
    list: async (filters?: Record<string, any>): Promise<T[]> => {
      const rows = await request<any>(`${path}${buildQueryParams(filters ?? {})}`);
      return Array.isArray(rows) ? rows.map(read) : Array.isArray(rows?.data) ? { ...rows, data: rows.data.map(read) } : rows;
    },
    getById: async (id: string): Promise<T> => read(await load(id)),
    create: async (data: Record<string, any>): Promise<T> =>
      read(await request<any>(path, { method: 'POST', body: JSON.stringify(toRecord(shape, data)) })),
    update: async (id: string, data: Record<string, any>): Promise<T> =>
      read(
        await request<any>(`${path}/${id}`, {
          method: 'PUT',
          body: JSON.stringify(await toRecordUpdate(shape, data, () => load(id))),
        }),
      ),
  };
}

/** An opportunity linked to a contact record shows that person; others show the name typed on the form. */
const withContact = (row: any) => {
  const person = row?.contact;
  if (!person || typeof person !== 'object') return row;
  return {
    ...row,
    contactName: row.contactName || [person.firstName, person.lastName].filter(Boolean).join(' '),
    contactEmail: row.contactEmail || person.email,
    contactPhone: row.contactPhone || person.phone || person.mobile,
  };
};

const customerRecords = recordApi<any>('/crm/customers', CUSTOMER, 'Customer');
const contactRecords = recordApi<CrmContact>('/crm/contacts', CONTACT, 'Contact');
const contractRecords = recordApi<CrmContract>('/crm/contracts', CONTRACT, 'Contract');
const ticketRecords = recordApi<CrmSupportTicket>('/crm/tickets', TICKET, 'Ticket');
const opportunityRecords = recordApi<CrmOpportunity>('/crm/opportunities', OPPORTUNITY, 'Opportunity', withContact);
const interactionRecords = recordApi<any>('/crm/interactions-v2', INTERACTION, 'Interaction');

// ============================================================================
// Interfaces
// ============================================================================

export interface CrmContact {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  mobile?: string;
  position?: string;
  department?: string;
  contactType: string;
  status: string;
  customerId?: string;
  customerName?: string;
  street?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  linkedIn?: string;
  twitter?: string;
  value: number;
  lastContactDate?: string;
  notes?: string;
  tags: string[];
  roles?: Array<{ id: string; role: string; department: string; isPrimary: boolean }> | null;
  details?: Record<string, unknown> | null;
  companyId: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CrmOpportunity {
  id: string;
  opportunityNumber: string;
  name: string;
  description?: string;
  customerId?: string;
  customerName?: string;
  contactId?: string;
  stage: string;
  probability: number;
  amount: number;
  currency: string;
  expectedCloseDate?: string;
  actualCloseDate?: string;
  leadSource?: string;
  campaignId?: string;
  ownerId?: string;
  ownerName?: string;
  teamId?: string;
  winReason?: string;
  lossReason?: string;
  competitor?: string;
  products?: any[];
  tags: string[];
  customFields?: Record<string, any>;
  notes?: string;
  companyId: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A CRM activity (crm_activity_records): call, email, meeting, task or note. */
export interface CrmActivityRecord {
  id: string;
  companyId?: string | null;
  type: string;
  subject: string;
  description?: string | null;
  status: string;
  priority: string;
  /** Display name of the record the activity is about. */
  relatedTo?: string | null;
  /** lead | opportunity | customer | contact | internal */
  relatedType?: string | null;
  relatedId?: string | null;
  contactId?: string | null;
  contactName?: string | null;
  customerId?: string | null;
  assignedTo?: string | null;
  dueDate?: string | null;
  scheduledAt?: string | null;
  completedAt?: string | null;
  durationMinutes?: number | null;
  outcome?: string | null;
  direction?: string | null;
  location?: string | null;
  meetingLink?: string | null;
  tags?: string[] | null;
  likeCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CrmActivityRecordFilters {
  type?: string;
  status?: string;
  relatedType?: string;
  relatedId?: string;
  contactId?: string;
  customerId?: string;
}

export interface CrmSegmentRule {
  field: string;
  operator: string;
  value: string;
}

/** Measured on every read from CRM customers and their sales orders. */
export interface CrmSegmentStats {
  /** null when a rule cannot be evaluated (see unmeasurable). */
  customerCount: number | null;
  totalRevenue: number | null;
  avgLifetimeValue: number | null;
  /** Members gained in the last 90 days as % of members before; null without a base. */
  growthRate: number | null;
  unmeasurable: string[];
}

export interface CrmSegment extends CrmSegmentStats {
  id: string;
  name: string;
  description?: string | null;
  /** Rules; older segments may hold free-text strings. */
  criteria: Array<CrmSegmentRule | string> | null;
  color: string;
  status: 'active' | 'inactive' | string;
  createdAt: string;
  updatedAt: string;
}

export interface CrmSegmentInput {
  name: string;
  description?: string;
  criteria?: CrmSegmentRule[];
  color?: string;
  status?: 'active' | 'inactive';
}

export interface CrmSegmentMember {
  id: string;
  customerName: string;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  industry: string | null;
  status: string | null;
  totalSpent: number;
  lastOrderDate: string | null;
}

export interface CrmCampaign {
  id: string;
  campaignNumber: string;
  name: string;
  type: string;
  status: string;
  startDate: string;
  endDate: string;
  description?: string;
  objective?: string;
  targetAudience?: string;
  budget: number;
  actualCost: number;
  expectedRevenue: number;
  actualRevenue: number;
  currency: string;
  totalLeads: number;
  convertedLeads: number;
  totalOpportunities: number;
  wonOpportunities: number;
  assignedToId?: string;
  assignedToName?: string;
  parentCampaignId?: string;
  tags: string[];
  notes?: string;
  companyId: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CrmQuote {
  id: string;
  quoteNumber: string;
  title: string;
  description?: string;
  status: string;
  validUntil?: string;
  customerId?: string;
  customerName?: string;
  contactName?: string;
  contactEmail?: string;
  opportunityId?: string;
  billingAddress?: any;
  shippingAddress?: any;
  items?: any[];
  subtotal: number;
  discountAmount: number;
  discountPercent: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  paymentTerms?: string;
  paymentTermDays?: number;
  preparedById?: string;
  preparedByName?: string;
  approvedById?: string;
  approvedByName?: string;
  sentDate?: string;
  acceptedDate?: string;
  rejectedDate?: string;
  notes?: string;
  termsConditions?: string;
  attachments?: any[];
  companyId: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CrmContract {
  id: string;
  contractNumber: string;
  title: string;
  description?: string;
  type: string;
  status: string;
  customerId?: string;
  customerName?: string;
  contactName?: string;
  contactEmail?: string;
  opportunityId?: string;
  quoteId?: string;
  startDate: string;
  endDate: string;
  signedDate?: string;
  renewalDate?: string;
  contractValue: number;
  currency: string;
  billingCycle?: string;
  autoRenew: boolean;
  renewalTerms?: string;
  renewalNoticeDays?: number;
  ownerId?: string;
  ownerName?: string;
  terms?: string;
  termsAndConditions?: any;
  attachments?: any[];
  notes?: string;
  companyId: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CrmSupportTicket {
  id: string;
  ticketNumber: string;
  subject: string;
  description: string;
  type: string;
  status: string;
  priority: string;
  customerId?: string;
  customerName?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  category?: string;
  subcategory?: string;
  assignedToId?: string;
  assignedToName?: string;
  teamId?: string;
  slaId?: string;
  responseDeadline?: string;
  resolutionDeadline?: string;
  firstResponseAt?: string;
  resolvedAt?: string;
  closedAt?: string;
  resolution?: string;
  resolutionNotes?: string;
  customerSatisfaction?: number;
  feedbackNotes?: string;
  relatedTicketId?: string;
  source?: string;
  attachments?: any[];
  tags: string[];
  companyId: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CrmSla {
  id: string;
  slaCode: string;
  name: string;
  description?: string;
  responseTimeHours: number;
  resolutionTimeHours: number;
  priorityTimes?: any;
  businessHoursOnly: boolean;
  businessHoursStart?: string;
  businessHoursEnd?: string;
  excludeWeekends: boolean;
  excludeHolidays: boolean;
  escalationEnabled: boolean;
  escalationRules?: any[];
  customerCategories: string[];
  ticketCategories: string[];
  status: string;
  isDefault: boolean;
  companyId: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CrmKnowledgeArticle {
  id: string;
  articleNumber: string;
  title: string;
  content: string;
  summary?: string;
  category: string;
  subcategory?: string;
  tags: string[];
  status: string;
  publishedDate?: string;
  isPublic: boolean;
  isInternal: boolean;
  authorId?: string;
  authorName?: string;
  viewCount: number;
  helpfulCount: number;
  notHelpfulCount: number;
  relatedArticles: string[];
  relatedTickets: string[];
  attachments?: any[];
  details?: Record<string, unknown> | null;
  companyId: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// CRM Service
// ============================================================================

export const crmService = {
  // ===========================
  // CONTACTS
  // ===========================
  contacts: {
    getAll: (filters?: { search?: string; status?: string; department?: string; customerId?: string }) =>
      contactRecords.list(filters),

    getById: (id: string) => contactRecords.getById(id),

    create: (data: Partial<CrmContact>) => contactRecords.create(data),

    update: (id: string, data: Partial<CrmContact>) => contactRecords.update(id, data),

    delete: (id: string) => request<void>(`/crm/contacts/${id}`, { method: 'DELETE' }),

    getStats: () => request<any>('/crm/contacts/stats'),
  },

  // ===========================
  // OPPORTUNITIES
  // ===========================
  opportunities: {
    getAll: (filters?: { search?: string; stage?: string; ownerId?: string; customerId?: string; campaignId?: string }) => opportunityRecords.list(filters),

    getById: (id: string) => opportunityRecords.getById(id),

    create: (data: Partial<CrmOpportunity>) => opportunityRecords.create(data),

    update: (id: string, data: Partial<CrmOpportunity>) => opportunityRecords.update(id, data),

    delete: (id: string) => request<void>(`/crm/opportunities/${id}`, { method: 'DELETE' }),

    getStats: () => request<any>('/crm/opportunities/stats'),

    getForecast: () => request<any>('/crm/opportunities/forecast'),

    // Related activity timeline for the opportunity detail view.
    getActivities: (opportunityId: string) =>
      request<CrmActivityRecord[]>(
        `/crm/activity-records${buildQueryParams({ relatedType: 'opportunity', relatedId: opportunityId })}`,
      ).then((r) => asArray<CrmActivityRecord>(r)),
  },

  // ===========================
  // CAMPAIGNS
  // ===========================
  campaigns: {
    getAll: (filters?: { search?: string; type?: string; status?: string; assignedToId?: string }) =>
      request<CrmCampaign[]>(`/crm/campaigns${buildQueryParams(filters || {})}`),

    getById: (id: string) => request<CrmCampaign>(`/crm/campaigns/${id}`),

    create: (data: Partial<CrmCampaign>) =>
      request<CrmCampaign>('/crm/campaigns', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: Partial<CrmCampaign>) =>
      request<CrmCampaign>(`/crm/campaigns/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/campaigns/${id}`, { method: 'DELETE' }),

    getStats: () => request<any>('/crm/campaigns/stats'),
  },

  // ===========================
  // QUOTES
  // ===========================
  quotes: {
    getAll: (filters?: { search?: string; status?: string; customerId?: string; opportunityId?: string }) =>
      request<CrmQuote[]>(`/crm/quotes${buildQueryParams(filters || {})}`),

    getById: (id: string) => request<CrmQuote>(`/crm/quotes/${id}`),

    create: (data: Partial<CrmQuote>) =>
      request<CrmQuote>('/crm/quotes', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: Partial<CrmQuote>) =>
      request<CrmQuote>(`/crm/quotes/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    send: (id: string) => request<CrmQuote>(`/crm/quotes/${id}/send`, { method: 'POST' }),

    /** New draft copy with its own number. */
    duplicate: (id: string) => request<CrmQuote>(`/crm/quotes/${id}/duplicate`, { method: 'POST' }),

    accept: (id: string) => request<CrmQuote>(`/crm/quotes/${id}/accept`, { method: 'POST' }),

    reject: (id: string) => request<CrmQuote>(`/crm/quotes/${id}/reject`, { method: 'POST' }),

    delete: (id: string) => request<void>(`/crm/quotes/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // CONTRACTS
  // ===========================
  contracts: {
    getAll: (filters?: { search?: string; status?: string; type?: string; customerId?: string }) => contractRecords.list(filters),

    getById: (id: string) => contractRecords.getById(id),

    create: (data: Partial<CrmContract>) => contractRecords.create(data),

    update: (id: string, data: Partial<CrmContract>) => contractRecords.update(id, data),

    activate: (id: string) => request<CrmContract>(`/crm/contracts/${id}/activate`, { method: 'POST' }),

    delete: (id: string) => request<void>(`/crm/contracts/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // SUPPORT TICKETS
  // ===========================
  tickets: {
    getAll: (filters?: { search?: string; status?: string; priority?: string; type?: string; assignedToId?: string; customerId?: string }) => ticketRecords.list(filters),

    getById: (id: string) => ticketRecords.getById(id),

    create: (data: Partial<CrmSupportTicket>) => ticketRecords.create(data),

    update: (id: string, data: Partial<CrmSupportTicket>) => ticketRecords.update(id, data),

    resolve: (id: string, resolution: string) =>
      request<CrmSupportTicket>(`/crm/tickets/${id}/resolve`, { method: 'POST', body: JSON.stringify({ resolution }) }),

    close: (id: string) => request<CrmSupportTicket>(`/crm/tickets/${id}/close`, { method: 'POST' }),

    getStats: () => request<any>('/crm/tickets/stats'),
  },

  // ===========================
  // SLA
  // ===========================
  slas: {
    getAll: () => request<CrmSla[]>('/crm/slas'),

    getPerformance: () => request<any[]>('/crm/slas/performance'),

    getById: (id: string) => request<CrmSla>(`/crm/slas/${id}`),

    create: (data: Partial<CrmSla>) =>
      request<CrmSla>('/crm/slas', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: Partial<CrmSla>) =>
      request<CrmSla>(`/crm/slas/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/slas/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // KNOWLEDGE ARTICLES
  // ===========================
  knowledgeArticles: {
    getAll: (filters?: { search?: string; status?: string; category?: string; isPublic?: boolean }) =>
      request<CrmKnowledgeArticle[]>(`/crm/knowledge-articles${buildQueryParams(filters || {})}`).then((rows) =>
        rows.map(readArticle),
      ),

    getById: (id: string) => request<CrmKnowledgeArticle>(`/crm/knowledge-articles/${id}`).then(readArticle),

    create: (data: Record<string, unknown>) =>
      request<CrmKnowledgeArticle>('/crm/knowledge-articles', { method: 'POST', body: JSON.stringify(toRecord(KNOWLEDGE, data)) }).then(readArticle),

    update: (id: string, data: Record<string, unknown>) =>
      request<CrmKnowledgeArticle>(`/crm/knowledge-articles/${id}`, { method: 'PUT', body: JSON.stringify(toRecord(KNOWLEDGE, data)) }).then(readArticle),

    publish: (id: string) => request<CrmKnowledgeArticle>(`/crm/knowledge-articles/${id}/publish`, { method: 'POST' }).then(readArticle),

    markHelpful: (id: string, helpful: boolean) =>
      request<CrmKnowledgeArticle>(`/crm/knowledge-articles/${id}/helpful`, { method: 'POST', body: JSON.stringify({ helpful }) }).then(
        readArticle,
      ),
  },

  // ===========================
  // INTERACTIONS (v2 - Prisma-based)
  // ===========================
  interactions: {
    getAll: (filters?: { type?: string; leadId?: string; contactId?: string; customerId?: string; opportunityId?: string }) => interactionRecords.list(filters),

    create: (data: any) => interactionRecords.create(data),

    update: (id: string, data: any) => interactionRecords.update(id, data),

    delete: (id: string) => request<void>(`/crm/interactions-v2/${id}`, { method: 'DELETE' }),

    getStats: () => request<any>('/crm/interactions-v2/stats'),

    // v2 (Prisma) single-record fetch: GET /crm/interactions-v2/:id
    getById: (id: string) => interactionRecords.getById(id),

    // Legacy TypeORM-backed interactions controller (GET /crm/interactions).
    // Returns a bare array of raw interaction records.
    getAllLegacy: (filters?: { type?: string; customerId?: string; contactId?: string; opportunityId?: string }) =>
      request<any[]>(`/crm/interactions${buildQueryParams(filters || {})}`),

    // Legacy TypeORM-backed single-record fetch: GET /crm/interactions/:id
    getByIdLegacy: (id: string) => request<any>(`/crm/interactions/${id}`),
  },

  // ===========================
  // LEADS (TypeORM-backed: /crm/leads)
  // ===========================
  leads: {
    getAll: (filters?: { search?: string; status?: string; source?: string; assignedToId?: string }) =>
      request<any[]>(`/crm/leads${buildQueryParams(filters || {})}`),

    getById: (id: string) => request<any>(`/crm/leads/${id}`),

    create: (data: any) =>
      request<any>('/crm/leads', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/leads/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/leads/${id}`, { method: 'DELETE' }),

    getStats: () => request<any>('/crm/leads/stats'),

    /** Creates an opportunity from the lead (once) and returns both. */
    convertToOpportunity: (id: string) =>
      request<{ lead: any; opportunity: { id: string; name: string } }>(`/crm/leads/${id}/convert-to-opportunity`, {
        method: 'POST',
      }),
  },

  // ===========================
  // PRICING RULES (TypeORM-backed: /crm/pricing-rules)
  // ===========================
  pricingRules: {
    getAll: () => request<any[]>('/crm/pricing-rules'),

    getById: (id: string) => request<any>(`/crm/pricing-rules/${id}`),

    create: (data: any) =>
      request<any>('/crm/pricing-rules', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/pricing-rules/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/pricing-rules/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // SALES TERRITORIES
  // ===========================
  salesTerritories: {
    getAll: () => request<any[]>('/crm/sales-territories'),

    getById: (id: string) => request<any>(`/crm/sales-territories/${id}`),

    create: (data: any) =>
      request<any>('/crm/sales-territories', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/sales-territories/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/sales-territories/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // TERRITORIES (TypeORM-backed sales-territory controller: GET /crm/territories)
  // ===========================
  territories: {
    getAll: () => request<any[]>('/crm/territories'),

    getById: (id: string) => request<any>(`/crm/territories/${id}`),

    create: (data: any) =>
      request<any>('/crm/territories', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/territories/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  },

  // ===========================
  // LEAD STATUSES
  // ===========================
  leadStatuses: {
    getAll: () => request<any[]>('/crm/lead-statuses'),

    create: (data: any) =>
      request<any>('/crm/lead-statuses', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/lead-statuses/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/lead-statuses/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // LEAD SOURCES
  // ===========================
  leadSources: {
    getAll: () => request<any[]>('/crm/lead-sources'),

    create: (data: any) =>
      request<any>('/crm/lead-sources', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/lead-sources/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/lead-sources/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // EMAIL TEMPLATES (marketing)
  // ===========================
  emailTemplates: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/email-templates${buildQueryParams({ companyId })}`),

    getById: (id: string) => request<any>(`/crm/email-templates/${id}`),

    create: (data: any) =>
      request<any>('/crm/email-templates', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/email-templates/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/email-templates/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // SALES ANALYTICS (aggregated from leads)
  // ===========================
  salesAnalytics: {
    getSummary: () => request<any>('/crm/analytics/sales/summary'),
    /** Period metrics vs the previous period, 12-month trend, team, deal sizes, product mix. */
    getDashboard: (range: 'week' | 'month' | 'quarter' | 'year') =>
      request<SalesDashboard>(`/crm/analytics/sales/dashboard${buildQueryParams({ range })}`),
  },

  // ===========================
  // QUOTE TEMPLATES
  // ===========================
  quoteTemplates: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/quote-templates${buildQueryParams({ companyId })}`),

    getById: (id: string) => request<any>(`/crm/quote-templates/${id}`),

    create: (data: any) =>
      request<any>('/crm/quote-templates', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/quote-templates/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/quote-templates/${id}`, { method: 'DELETE' }),

    // Records a use of the template (usage count, last used) and returns it.
    use: (id: string) => request<any>(`/crm/quote-templates/${id}/use`, { method: 'POST' }),
  },

  // ===========================
  // CONTRACT TEMPLATES
  // ===========================
  contractTemplates: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/contract-templates${buildQueryParams({ companyId })}`),

    getById: (id: string) => request<any>(`/crm/contract-templates/${id}`),

    create: (data: any) =>
      request<any>('/crm/contract-templates', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/contract-templates/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/contract-templates/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // CAMPAIGN TEMPLATES (email design templates)
  // ===========================
  campaignTemplates: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/campaign-templates${buildQueryParams({ companyId })}`),

    getById: (id: string) => request<any>(`/crm/campaign-templates/${id}`),

    create: (data: any) =>
      request<any>('/crm/campaign-templates', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/campaign-templates/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/campaign-templates/${id}`, { method: 'DELETE' }),

    // Starts a draft email campaign from the template; returns the campaign.
    use: (id: string) => request<{ id: string }>(`/crm/campaign-templates/${id}/use`, { method: 'POST' }),
  },

  // ===========================
  // SALES TEAMS (settings)
  // ===========================
  salesTeams: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/sales-teams${buildQueryParams({ companyId })}`),

    getById: (id: string) => request<any>(`/crm/sales-teams/${id}`),

    create: (data: any) =>
      request<any>('/crm/sales-teams', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/sales-teams/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/sales-teams/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // ASSIGNMENT RULES (settings)
  // ===========================
  assignmentRules: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/assignment-rules${buildQueryParams({ companyId })}`),

    getById: (id: string) => request<any>(`/crm/assignment-rules/${id}`),

    create: (data: any) =>
      request<any>('/crm/assignment-rules', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/assignment-rules/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/assignment-rules/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // CUSTOMER SEGMENTS
  // ===========================
  customerSegments: {
    getAll: () => request<CrmSegment[]>('/crm/customer-segments'),

    getById: (id: string) => request<CrmSegment>(`/crm/customer-segments/${id}`),

    create: (data: CrmSegmentInput) =>
      request<CrmSegment>('/crm/customer-segments', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: Partial<CrmSegmentInput>) =>
      request<CrmSegment>(`/crm/customer-segments/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    /** Fields and operators a rule can use. */
    fields: () =>
      request<{ fields: Array<{ value: string; label: string; numeric: boolean }>; operators: string[] }>('/crm/customer-segments/fields'),

    /** Counts for unsaved rules. */
    preview: (criteria: CrmSegmentRule[]) =>
      request<CrmSegmentStats>('/crm/customer-segments/preview', { method: 'POST', body: JSON.stringify({ criteria }) }),

    /** Customers currently matching the segment. */
    customers: (id: string) =>
      request<{ unmeasurable: string[]; customers: CrmSegmentMember[] }>(`/crm/customer-segments/${id}/customers`),

    delete: (id: string) => request<void>(`/crm/customer-segments/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // CONTACT LISTS
  // ===========================
  contactLists: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/contact-lists${buildQueryParams({ companyId })}`),

    getById: (id: string) => request<any>(`/crm/contact-lists/${id}`),

    create: (data: any) =>
      request<any>('/crm/contact-lists', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/contact-lists/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/contact-lists/${id}`, { method: 'DELETE' }),

    members: (id: string) => request<ContactListMemberView[]>(`/crm/contact-lists/${id}/members`),

    addMembers: (id: string, contactIds: string[]) =>
      request<any>(`/crm/contact-lists/${id}/members`, { method: 'POST', body: JSON.stringify({ contactIds }) }),

    removeMember: (id: string, contactId: string) =>
      request<any>(`/crm/contact-lists/${id}/members/${contactId}`, { method: 'DELETE' }),

    setMemberStatus: (id: string, contactId: string, status: 'subscribed' | 'unsubscribed' | 'bounced') =>
      request<ContactListMemberView[]>(`/crm/contact-lists/${id}/members/${contactId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      }),

    duplicate: (id: string) => request<any>(`/crm/contact-lists/${id}/duplicate`, { method: 'POST' }),

    /** Emails the subscribed contacts; recorded as an email campaign. */
    send: (id: string, data: { subject: string; body: string }) =>
      request<{ campaignId: string; audience: number; sent: number; skipped: number; failed: number }>(
        `/crm/contact-lists/${id}/send`,
        { method: 'POST', body: JSON.stringify(data) },
      ),
  },

  // ===========================
  // CONTACT ROLES
  // ===========================
  contactRoles: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/contact-roles${buildQueryParams({ companyId })}`),

    getById: (id: string) => request<any>(`/crm/contact-roles/${id}`),

    create: (data: any) =>
      request<any>('/crm/contact-roles', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/contact-roles/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/contact-roles/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // ACTIVITY RECORDS (calls / tasks / emails / meetings)
  // ===========================
  // The single store for CRM activities (the old /crm/activities endpoints were retired).
  activityRecords: {
    getAll: (filters?: CrmActivityRecordFilters) =>
      request<CrmActivityRecord[]>(`/crm/activity-records${buildQueryParams(filters || {})}`),

    getById: (id: string) => request<CrmActivityRecord>(`/crm/activity-records/${id}`),

    create: (data: Partial<CrmActivityRecord>) =>
      request<CrmActivityRecord>('/crm/activity-records', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: Partial<CrmActivityRecord>) =>
      request<CrmActivityRecord>(`/crm/activity-records/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/activity-records/${id}`, { method: 'DELETE' }),

    // Marks the activity completed (status + completedAt).
    complete: (id: string) => request<CrmActivityRecord>(`/crm/activity-records/${id}/complete`, { method: 'POST' }),

    // User IDs that liked each activity, by activity id.
    getAllLikes: () => request<Record<string, string[]>>('/crm/activity-records/likes'),

    // User IDs that liked an activity.
    getLikes: (id: string) => request<string[]>(`/crm/activity-records/${id}/likes`),

    // Toggle the current user's like on an activity. Returns { liked, likeCount, likes }.
    toggleLike: (id: string, userId: string) =>
      request<{ liked: boolean; likeCount: number; likes: string[] }>(
        `/crm/activity-records/${id}/like`,
        { method: 'POST', body: JSON.stringify({ userId }) },
      ),
  },

  // ===========================
  // ACCOUNT RELATIONSHIPS (advanced-features/account-hierarchy)
  // Typed (non-hierarchy) relationships such as partner / competitor.
  // ===========================
  accountRelationships: {
    getAll: (filters?: { companyId?: string; accountId?: string; relationshipType?: string }) =>
      request<any[]>(`/crm/account-relationships${buildQueryParams(filters || {})}`),

    getById: (id: string) => request<any>(`/crm/account-relationships/${id}`),

    create: (data: {
      companyId?: string;
      sourceAccountId: string;
      targetAccountId: string;
      targetAccountName?: string;
      relationshipType: string;
      bidirectional?: boolean;
    }) =>
      request<any>('/crm/account-relationships', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    update: (id: string, data: any) =>
      request<any>(`/crm/account-relationships/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),

    delete: (id: string) =>
      request<void>(`/crm/account-relationships/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // PIPELINE STAGE CONFIGS (settings/stages)
  // ===========================
  pipelineStageConfigs: {
    getAll: (filters?: { companyId?: string; pipelineType?: string }) =>
      request<any[]>(`/crm/pipeline-stage-configs${buildQueryParams(filters || {})}`),

    getById: (id: string) => request<any>(`/crm/pipeline-stage-configs/${id}`),

    create: (data: any) =>
      request<any>('/crm/pipeline-stage-configs', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/pipeline-stage-configs/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/pipeline-stage-configs/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // CRM ANALYTICS (aggregated GETs — no new table)
  // ===========================
  crmAnalytics: {
    getLeadScoring: () => request<any>('/crm/analytics/lead-scoring'),
    getForecast: () => request<any>('/crm/analytics/forecast'),
    getInteractionAnalysis: (period?: string) =>
      request<any>(`/crm/analytics/interaction-analysis${buildQueryParams({ period })}`),
  },

  // ===========================
  // CUSTOMERS (second-pass)
  // ===========================
  customers: {
    getAll: (companyId?: string) => customerRecords.list({ companyId }),

    getHierarchy: (companyId?: string) =>
      request<any[]>(`/crm/customers/hierarchy${buildQueryParams({ companyId })}`),

    getById: (id: string) => customerRecords.getById(id),

    create: (data: any) => customerRecords.create(data),

    update: (id: string, data: any) => customerRecords.update(id, data),

    delete: (id: string) => request<void>(`/crm/customers/${id}`, { method: 'DELETE' }),

    // Related lists for the customer detail view. There is no dedicated
    // customer-orders/invoices endpoint in the CRM module, so the "orders"
    // panel is fed from the customer's quotes and the activity timeline from
    // the customer's CRM activities (both support ?customerId=).
    getQuotes: (customerId: string) =>
      request<any>(`/crm/quotes${buildQueryParams({ customerId })}`).then(asArray),

    getOpportunities: (customerId: string) =>
      request<any>(`/crm/opportunities${buildQueryParams({ customerId })}`).then(asArray),

    getContacts: (customerId: string) =>
      request<any>(`/crm/contacts${buildQueryParams({ customerId })}`).then(asArray),

    getActivities: (customerId: string) =>
      request<CrmActivityRecord[]>(`/crm/activity-records${buildQueryParams({ customerId })}`).then((r) =>
        asArray<CrmActivityRecord>(r),
      ),
  },

  // ===========================
  // PRODUCTS (CPQ catalogue — reused for quote line-item picker)
  // ===========================
  products: {
    getAll: (filters?: { search?: string; category?: string; isActive?: string }) =>
      request<any>(`/cpq/products${buildQueryParams(filters || {})}`).then(asArray),

    getById: (id: string) => request<any>(`/cpq/products/${id}`),
  },

  // ===========================
  // PROPOSALS (second-pass)
  // ===========================
  proposals: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/proposals${buildQueryParams({ companyId })}`),

    getById: (id: string) => request<any>(`/crm/proposals/${id}`),

    create: (data: any) =>
      request<any>('/crm/proposals', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/proposals/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/proposals/${id}`, { method: 'DELETE' }),

    /** New draft copy with its own number. */
    duplicate: (id: string) => request<any>(`/crm/proposals/${id}/duplicate`, { method: 'POST' }),

    /** Marks a draft proposal as sent. */
    send: (id: string) => request<any>(`/crm/proposals/${id}/send`, { method: 'POST' }),
  },

  // ===========================
  // MARKETING CAMPAIGNS (second-pass)
  // ===========================
  marketingCampaigns: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/marketing-campaigns${buildQueryParams({ companyId })}`),

    getById: (id: string) => request<any>(`/crm/marketing-campaigns/${id}`),

    create: (data: any) =>
      request<any>('/crm/marketing-campaigns', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/marketing-campaigns/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/marketing-campaigns/${id}`, { method: 'DELETE' }),

    // Leads, conversions and value attributed to the campaign (from crm_leads).
    getPerformance: (id: string) =>
      request<{
        totalLeads: number;
        qualified: number;
        won: number;
        lost: number;
        conversionRate: number;
        pipelineValue: number;
        wonValue: number;
        costPerLead: number | null;
        roi: number | null;
      }>(`/crm/marketing-campaigns/${id}/performance`),
  },

  // ===========================
  // EMAIL CAMPAIGNS + PERFORMANCE (second-pass)
  // ===========================
  emailCampaigns: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/email-campaigns${buildQueryParams({ companyId })}`),

    getPerformance: (period?: string) =>
      request<any>(`/crm/email-campaigns/performance${buildQueryParams({ period })}`),

    getById: (id: string) => request<any>(`/crm/email-campaigns/${id}`),

    create: (data: any) =>
      request<any>('/crm/email-campaigns', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/email-campaigns/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/email-campaigns/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // CONTRACT RENEWALS (second-pass)
  // ===========================
  contractRenewals: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/contract-renewals${buildQueryParams({ companyId })}`),

    getById: (id: string) => request<any>(`/crm/contract-renewals/${id}`),

    create: (data: any) =>
      request<any>('/crm/contract-renewals', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/contract-renewals/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/contract-renewals/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // CONTRACT AMENDMENTS (second-pass)
  // ===========================
  contractAmendments: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/contract-amendments${buildQueryParams({ companyId })}`),

    getById: (id: string) => request<any>(`/crm/contract-amendments/${id}`),

    create: (data: any) =>
      request<any>('/crm/contract-amendments', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: any) =>
      request<any>(`/crm/contract-amendments/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    delete: (id: string) => request<void>(`/crm/contract-amendments/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // OPPORTUNITY VIEWS (crm_opportunities by stage, see lib/crm/opportunity-stages)
  // ===========================
  opportunityViews: {
    getPipeline: () => request<any>('/crm/opportunities-views/pipeline'),
    getWon: () => request<any>('/crm/opportunities-views/won'),
    getLost: () => request<any>('/crm/opportunities-views/lost'),
  },

  // ===========================
  // CAMPAIGN AUTOMATIONS (follow-up pass)
  // ===========================
  campaignAutomations: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/campaign-automations${buildQueryParams({ companyId })}`),
    getById: (id: string) => request<any>(`/crm/campaign-automations/${id}`),
    create: (data: any) =>
      request<any>('/crm/campaign-automations', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: any) =>
      request<any>(`/crm/campaign-automations/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request<void>(`/crm/campaign-automations/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // APPROVAL WORKFLOWS (follow-up pass — settings/approval-workflows)
  // ===========================
  approvalWorkflows: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/approval-workflows${buildQueryParams({ companyId })}`),
    getById: (id: string) => request<any>(`/crm/approval-workflows/${id}`),
    create: (data: any) =>
      request<any>('/crm/approval-workflows', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: any) =>
      request<any>(`/crm/approval-workflows/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request<void>(`/crm/approval-workflows/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // CUSTOM FIELDS (follow-up pass — settings/fields)
  // ===========================
  customFields: {
    getAll: (filters?: { companyId?: string; module?: string }) =>
      request<any[]>(`/crm/custom-fields${buildQueryParams(filters || {})}`),
    getById: (id: string) => request<any>(`/crm/custom-fields/${id}`),
    create: (data: any) =>
      request<any>('/crm/custom-fields', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: any) =>
      request<any>(`/crm/custom-fields/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request<void>(`/crm/custom-fields/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // TASKS (follow-up pass — advanced-features/task-management)
  // ===========================
  tasks: {
    getAll: (filters?: { companyId?: string; status?: string; assignedToId?: string }) =>
      request<any[]>(`/crm/tasks${buildQueryParams(filters || {})}`),
    getById: (id: string) => request<any>(`/crm/tasks/${id}`),
    create: (data: any) =>
      request<any>('/crm/tasks', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: any) =>
      request<any>(`/crm/tasks/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request<void>(`/crm/tasks/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // PORTAL USERS (follow-up pass — customers/portal)
  // ===========================
  portalUsers: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/portal-users${buildQueryParams({ companyId })}`),
    getById: (id: string) => request<any>(`/crm/portal-users/${id}`),
    create: (data: any) =>
      request<any>('/crm/portal-users', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: any) =>
      request<any>(`/crm/portal-users/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request<void>(`/crm/portal-users/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // SOCIAL ACCOUNTS (follow-up pass — integrations/social-media)
  // ===========================
  socialAccounts: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/social-accounts${buildQueryParams({ companyId })}`),
    getById: (id: string) => request<any>(`/crm/social-accounts/${id}`),
    create: (data: any) =>
      request<any>('/crm/social-accounts', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: any) =>
      request<any>(`/crm/social-accounts/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request<void>(`/crm/social-accounts/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // SALES TEAM MEMBERS (settings/teams) — performance computed from leads + activities
  // ===========================
  teamMembers: {
    getAll: (teamId?: string) => request<any[]>(`/crm/sales-team-members${buildQueryParams({ teamId })}`),
    teamSummaries: () => request<Record<string, any>>('/crm/sales-team-members/team-summaries'),
    create: (data: any) => request<any>('/crm/sales-team-members', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: any) =>
      request<any>(`/crm/sales-team-members/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request<void>(`/crm/sales-team-members/${id}`, { method: 'DELETE' }),
  },

  // ===========================
  // LEAD SCORING (rule based)
  // ===========================
  leadScoring: {
    getRules: () => request<{ usingDefaults: boolean; rules: any[] }>('/crm/lead-scoring/rules'),
    createRule: (data: any) => request<any>('/crm/lead-scoring/rules', { method: 'POST', body: JSON.stringify(data) }),
    updateRule: (id: string, data: any) =>
      request<any>(`/crm/lead-scoring/rules/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    deleteRule: (id: string) => request<void>(`/crm/lead-scoring/rules/${id}`, { method: 'DELETE' }),
    adoptDefaults: () => request<any[]>('/crm/lead-scoring/rules/adopt-defaults', { method: 'POST' }),
    getScoredLeads: (limit = 50) => request<any>(`/crm/lead-scoring/leads${buildQueryParams({ limit })}`),
    recalculate: () => request<{ updated: number }>('/crm/lead-scoring/recalculate', { method: 'POST' }),
  },

  // ===========================
  // WORKFLOW RULES (lead automation)
  // ===========================
  workflowRules: {
    getAll: () => request<any[]>('/crm/workflow-rules'),
    getById: (id: string) => request<any>(`/crm/workflow-rules/${id}`),
    create: (data: any) => request<any>('/crm/workflow-rules', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: any) =>
      request<any>(`/crm/workflow-rules/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request<void>(`/crm/workflow-rules/${id}`, { method: 'DELETE' }),
    test: (id: string, record: Record<string, any>) =>
      request<any>(`/crm/workflow-rules/${id}/test`, { method: 'POST', body: JSON.stringify({ record }) }),
    run: (id: string, leadId: string) =>
      request<any>(`/crm/workflow-rules/${id}/run`, { method: 'POST', body: JSON.stringify({ leadId }) }),
  },

  // ===========================
  // SAVED REPORTS (follow-up pass — analytics/custom)
  // ===========================
  savedReports: {
    getAll: (companyId?: string) =>
      request<any[]>(`/crm/saved-reports${buildQueryParams({ companyId })}`),
    getById: (id: string) => request<any>(`/crm/saved-reports/${id}`),
    create: (data: any) =>
      request<any>('/crm/saved-reports', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: any) =>
      request<any>(`/crm/saved-reports/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request<void>(`/crm/saved-reports/${id}`, { method: 'DELETE' }),
    /** Runs the report on current data and records the run. */
    run: (id: string) =>
      request<{ report: SavedReportRecord; result: ReportRunResult }>(`/crm/saved-reports/${id}/run`, { method: 'POST' }),
    /** Runs an unsaved definition. */
    preview: (definition: ReportDefinition) =>
      request<ReportRunResult>('/crm/saved-reports/preview', {
        method: 'POST',
        body: JSON.stringify({ definition }),
      }),
  },

  // ===========================
  // CRM ANALYTICS (follow-up pass — aggregated GETs, no new table)
  // ===========================
  analyticsViews: {
    getConversion: (days: number) => request<ConversionReport>(`/crm/analytics/conversion?days=${days}`),
    getCustomers: () => request<any>('/crm/analytics/customers'),
    getRevenue: () => request<any>('/crm/analytics/revenue'),
    getTeam: (period?: string) => request<any>(period ? `/crm/analytics/team?period=${encodeURIComponent(period)}` : '/crm/analytics/team'),
    getOverview: (period?: string) => request<any>(period ? `/crm/analytics/overview?period=${encodeURIComponent(period)}` : '/crm/analytics/overview'),
    getInteractionAnalysis: (period?: string) =>
      request<any>(period ? `/crm/analytics/interaction-analysis?period=${encodeURIComponent(period)}` : '/crm/analytics/interaction-analysis'),
    getPipelineForecast: () => request<any>('/crm/analytics/pipeline-forecast'),
  },
};

export default crmService;

export interface ContactListMemberView {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  title: string | null;
  addedDate: string | null;
  lastEngagement: string | null;
  status: 'subscribed' | 'unsubscribed' | 'bounced';
}

// ===========================
// SAVED REPORTS & CONVERSION
// ===========================

export type ReportDataSource = 'leads' | 'opportunities' | 'customers' | 'contacts' | 'activities' | 'contracts' | 'tickets';
export type ReportDateRange = 'last_7_days' | 'last_30_days' | 'last_quarter' | 'last_year' | 'all_time' | 'custom';

export interface ReportDefinition {
  dataSource: ReportDataSource;
  /** `count`, `sum:<field>`, `avg:<field>`, `min:<field>`, `max:<field>` */
  metrics: string[];
  /** Fields to group by; `<dateField>:month` groups by month. */
  dimensions: string[];
  filters: { field: string; operator: string; value?: string }[];
  dateRange: ReportDateRange;
  dateField?: string;
  dateFrom?: string;
  dateTo?: string;
  sharedWith?: string[];
  status?: 'draft' | 'active' | 'archived';
}

export interface SavedReportRecord {
  id: string;
  name: string;
  description?: string | null;
  reportType: string;
  module?: string | null;
  category?: string | null;
  definition?: ReportDefinition | null;
  schedule?: 'daily' | 'weekly' | 'monthly' | null;
  recipients?: string[] | null;
  nextRunAt?: string | null;
  lastError?: string | null;
  isFavorite: boolean;
  isShared: boolean;
  createdBy?: string | null;
  lastRun?: string | null;
  runCount: number;
  createdAt: string;
}

export interface ReportRunResult {
  dataSource: ReportDataSource;
  columns: string[];
  rows: Record<string, string | number | null>[];
  totalRecords: number;
  generatedAt: string;
  from: string | null;
  to: string | null;
}

export interface ConversionPeriod {
  totalLeads: number;
  wonLeads: number;
  lostLeads: number;
  conversionRate: number;
  winRate: number;
  avgDaysToWon: number | null;
  wonValue: number;
}

export interface ConversionReport extends ConversionPeriod {
  days: number;
  from: string;
  to: string;
  previous: ConversionPeriod;
  change: { conversionRate: number; totalLeads: number; avgDaysToWon: number | null };
  byStatus: { status: string; count: number; percentage: number }[];
  bySource: { source: string; totalLeads: number; wonLeads: number; conversionRate: number }[];
  weekly: { weekStart: string; totalLeads: number; wonLeads: number; conversionRate: number }[];
  weeklyAverageConversion: number;
}

export interface SalesDashboardMetric {
  value: number;
  previous: number;
  change: number | null;
}

export interface SalesDashboard {
  range: 'week' | 'month' | 'quarter' | 'year';
  period: { label: string; from: string; to: string };
  metrics: Record<'revenue' | 'deals' | 'avgDealSize' | 'winRate' | 'salesCycle' | 'newLeads', SalesDashboardMetric>;
  quota: { total: number; attainment: number | null };
  monthly: Array<{ month: string; year: number; revenue: number; deals: number; newLeads: number }>;
  team: Array<{
    id: string;
    name: string;
    inMaster: boolean;
    dealsWon: number;
    revenue: number;
    quota: number;
    quotaAttainment: number | null;
    avgDealSize: number;
    winRate: number;
    openDeals: number;
    pipelineValue: number;
  }>;
  dealSizes: Array<{ range: string; count: number; percentage: number }>;
  productMix: Array<{ product: string; revenue: number; deals: number; avgDeal: number }>;
}
