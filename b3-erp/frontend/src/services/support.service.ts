/**
 * Support Service
 * Handles all support-related API operations for omnichannel, knowledge base,
 * AI responses, SLA, CSAT, backlog forecasting, and ITIL workflows
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Interfaces - Support Channels
// ============================================================================

export type ChannelType = 'email' | 'chat' | 'phone' | 'social' | 'portal' | 'whatsapp' | 'video' | 'sms';

export interface SupportChannel {
  id: string;
  code: string;
  name: string;
  type: ChannelType;
  description?: string;
  priority: number;
  isEnabled: boolean;
  autoAssign: boolean;
  defaultTeamId?: string;
  defaultAgentId?: string;
  autoResponseEnabled: boolean;
  autoResponseTemplate?: string;
  slaOverrideId?: string;
  integrationConfig?: Record<string, unknown>;
  ticketCount: number;
  avgResponseTime?: number;
  avgResolutionTime?: number;
  agentsOnline?: number;
  satisfaction?: number;
  volumeToday?: number;
  isActive: boolean;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateChannelDto {
  code: string;
  name: string;
  type: ChannelType;
  description?: string;
  priority?: number;
  autoAssign?: boolean;
  defaultTeamId?: string;
  defaultAgentId?: string;
  autoResponseEnabled?: boolean;
  autoResponseTemplate?: string;
  slaOverrideId?: string;
  integrationConfig?: Record<string, unknown>;
  companyId: string;
}

// ============================================================================
// Interfaces - Routing Rules
// ============================================================================

export type RoutingStrategy = 'round-robin' | 'skill-based' | 'load-balanced' | 'priority-based' | 'ai-suggested';

export interface RoutingCondition {
  field: string;
  operator: 'equals' | 'not_equals' | 'contains' | 'not_contains' | 'in' | 'not_in' | 'starts_with' | 'ends_with';
  value: string | string[];
}

export interface ChannelRoutingRule {
  id: string;
  name: string;
  description?: string;
  priority: number;
  channelId?: string;
  channel?: SupportChannel;
  conditions: RoutingCondition[];
  assignToTeamId?: string;
  assignToAgentId?: string;
  setPriority?: string;
  setCategory?: string;
  addTags: string[];
  autoResponse?: string;
  escalateAfter?: number;
  activeHoursStart?: string;
  activeHoursEnd?: string;
  activeDays: number[];
  isActive: boolean;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateRoutingRuleDto {
  name: string;
  description?: string;
  priority?: number;
  channelId?: string;
  conditions: RoutingCondition[];
  assignToTeamId?: string;
  assignToAgentId?: string;
  setPriority?: string;
  setCategory?: string;
  addTags?: string[];
  autoResponse?: string;
  escalateAfter?: number;
  activeHoursStart?: string;
  activeHoursEnd?: string;
  activeDays?: number[];
  companyId: string;
}

// ============================================================================
// Interfaces - Knowledge Base
// ============================================================================

export interface KnowledgeCategory {
  id: string;
  code: string;
  name: string;
  description?: string;
  parentId?: string;
  parent?: KnowledgeCategory;
  children?: KnowledgeCategory[];
  icon?: string;
  color?: string;
  displayOrder: number;
  isPublic: boolean;
  isInternal: boolean;
  allowedRoles: string[];
  articleCount: number;
  isActive: boolean;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface KnowledgeArticle {
  id: string;
  articleNumber: string;
  title: string;
  content: string;
  summary?: string;
  category: string;
  subcategory?: string;
  tags: string[];
  isPublic: boolean;
  isInternal: boolean;
  status: 'draft' | 'published' | 'archived';
  authorId?: string;
  authorName?: string;
  publishedDate?: Date;
  viewCount: number;
  helpfulCount: number;
  notHelpfulCount: number;
  relatedArticles: string[];
  attachments?: Record<string, unknown>;
  isActive: boolean;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateArticleDto {
  title: string;
  content: string;
  summary?: string;
  category: string;
  subcategory?: string;
  tags?: string[];
  isPublic?: boolean;
  isInternal?: boolean;
  authorId?: string;
  authorName?: string;
  relatedArticles?: string[];
  attachments?: Record<string, unknown>;
  companyId: string;
}

// ============================================================================
// Interfaces - AI Response Templates
// ============================================================================

export interface AIResponseTemplate {
  id: string;
  code: string;
  name: string;
  description?: string;
  content: string;
  shortcut?: string;
  category?: string;
  tags: string[];
  ticketTypes: string[];
  ticketCategories: string[];
  ticketPriorities: string[];
  useAiEnhancement: boolean;
  aiPrompt?: string;
  usageCount: number;
  avgRating?: number;
  isActive: boolean;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AIResponseSuggestion {
  id: string;
  ticketId: string;
  templateId?: string;
  suggestedResponse: string;
  confidence: number;
  usedArticles: string[];
  usedTemplates: string[];
  wasUsed: boolean;
  wasModified: boolean;
  finalResponse?: string;
  agentFeedback?: 'helpful' | 'not_helpful' | 'neutral';
  companyId: string;
  createdAt: Date;
}

// ============================================================================
// Interfaces - CSAT Surveys
// ============================================================================

export interface SurveyQuestion {
  id: string;
  type: 'rating' | 'text' | 'select' | 'multiselect';
  question: string;
  required: boolean;
  scale?: number;
  labels?: Record<number, string>;
  options?: string[];
  maxLength?: number;
  isNPS?: boolean;
}

export interface CSATSurveyTemplate {
  id: string;
  code: string;
  name: string;
  description?: string;
  surveyType: string;
  triggerEvent?: string;
  questions: SurveyQuestion[];
  sendDelay: number;
  expiresAfter: number;
  reminderEnabled: boolean;
  reminderAfter: number;
  headerImage?: string;
  thankYouMessage?: string;
  isDefault: boolean;
  isActive: boolean;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CSATSurveyResponse {
  id: string;
  surveyId: string;
  survey?: CSATSurveyTemplate;
  ticketId?: string;
  customerId?: string;
  customerEmail?: string;
  customerName?: string;
  responses: Record<string, unknown>;
  overallRating?: number;
  npsScore?: number;
  sentAt: Date;
  openedAt?: Date;
  completedAt?: Date;
  followUpRequired: boolean;
  followUpNotes?: string;
  followUpBy?: string;
  followUpAt?: Date;
  companyId: string;
}

export interface CSATMetrics {
  totalSent: number;
  totalResponses: number;
  responseRate: number;
  csatScore: number;
  avgRating: number;
  nps: number;
  ratingDistribution: Record<number, number>;
}

// ============================================================================
// Interfaces - ITIL
// ============================================================================

export interface ITILIncident {
  id: string;
  incidentNumber: string;
  title: string;
  description: string;
  impact: 'low' | 'medium' | 'high' | 'critical';
  urgency: 'low' | 'medium' | 'high' | 'critical';
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed';
  category?: string;
  subcategory?: string;
  reportedBy?: string;
  assignedTo?: string;
  assignedTeam?: string;
  relatedTicketId?: string;
  relatedProblemId?: string;
  resolutionCode?: string;
  resolutionNotes?: string;
  resolvedAt?: Date;
  closedAt?: Date;
  reopenedCount: number;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ITILProblem {
  id: string;
  problemNumber: string;
  title: string;
  description: string;
  status: 'open' | 'root_cause_identified' | 'known_error' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high' | 'critical';
  category?: string;
  rootCause?: string;
  workaround?: string;
  permanentFix?: string;
  affectedCI?: string;
  assignedTo?: string;
  assignedTeam?: string;
  resolvedAt?: Date;
  closedAt?: Date;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ITILChange {
  id: string;
  changeNumber: string;
  title: string;
  description: string;
  type: 'standard' | 'normal' | 'emergency';
  status: 'draft' | 'submitted' | 'approved' | 'scheduled' | 'implementing' | 'completed' | 'failed' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'critical';
  risk: 'low' | 'medium' | 'high';
  impact: 'low' | 'medium' | 'high';
  category?: string;
  reason?: string;
  implementationPlan?: string;
  backoutPlan?: string;
  testPlan?: string;
  affectedServices?: string[];
  requestedBy?: string;
  assignedTo?: string;
  scheduledStart?: Date;
  scheduledEnd?: Date;
  actualStart?: Date;
  actualEnd?: Date;
  reviewNotes?: string;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

// ============================================================================
// Interfaces - Backlog & Settings
// ============================================================================

export interface BacklogSnapshot {
  id: string;
  snapshotDate: Date;
  totalOpen: number;
  newToday: number;
  closedToday: number;
  byPriority: Record<string, number>;
  byCategory: Record<string, number>;
  byAge: Record<string, number>;
  avgAge: number;
  forecastCloseRate: number;
  forecastClearDate?: Date;
  companyId: string;
}

export interface BacklogForecast {
  currentBacklog: number;
  avgDailyInflow: number;
  avgDailyOutflow: number;
  forecastClearDays: number;
  trend: 'increasing' | 'decreasing' | 'stable';
  byPriority: Record<string, { current: number; forecast7d: number }>;
}

export interface SupportSettings {
  id: string;
  companyId: string;
  ticketPrefix: string;
  autoAssignEnabled: boolean;
  autoAssignStrategy?: string;
  businessHoursStart: string;
  businessHoursEnd: string;
  businessDays: number[];
  timezone: string;
  defaultResponseTime: number;
  defaultResolutionTime: number;
  csatEnabled: boolean;
  csatAutoSend: boolean;
  csatDelay: number;
  csatDefaultTemplate?: string;
  aiSuggestionsEnabled: boolean;
  aiAutoResponse: boolean;
  aiConfidenceThreshold: number;
  itilEnabled: boolean;
  incidentPrefix: string;
  problemPrefix: string;
  changePrefix: string;
  escalationNotifyEmail: boolean;
  escalationNotifySms: boolean;
  breachNotifyEmail: boolean;
  breachNotifySms: boolean;
}

// ============================================================================
// API Helper
// ============================================================================

async function apiRequest<T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...options,
  });

  if (!response.ok) {
    throw new Error(`API error: ${response.statusText}`);
  }

  return response.json();
}

// ============================================================================
// Channel Service
// ============================================================================

export const ChannelService = {
  async getChannels(companyId: string): Promise<SupportChannel[]> {
    return apiRequest<SupportChannel[]>(`/api/support/channels?companyId=${companyId}`);
  },

  async getChannelById(id: string): Promise<SupportChannel> {
    return apiRequest<SupportChannel>(`/api/support/channels/${id}`);
  },

  async createChannel(data: CreateChannelDto): Promise<SupportChannel> {
    return apiRequest<SupportChannel>('/api/support/channels', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateChannel(id: string, data: Partial<SupportChannel>): Promise<SupportChannel> {
    return apiRequest<SupportChannel>(`/api/support/channels/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  async deleteChannel(id: string): Promise<void> {
    return apiRequest(`/api/support/channels/${id}`, { method: 'DELETE' });
  },

  async getChannelAnalytics(companyId: string): Promise<{
    channels: (SupportChannel & { percentage: number })[];
    totalTickets: number;
    byType: Record<string, number>;
  }> {
    return apiRequest(`/api/support/channels/analytics?companyId=${companyId}`);
  },
};

// ============================================================================
// Routing Rule Service
// ============================================================================

export const RoutingRuleService = {
  async getRules(companyId: string, channelId?: string): Promise<ChannelRoutingRule[]> {
    const params = new URLSearchParams({ companyId });
    if (channelId) params.append('channelId', channelId);
    return apiRequest<ChannelRoutingRule[]>(`/api/support/routing-rules?${params}`);
  },

  async getRuleById(id: string): Promise<ChannelRoutingRule> {
    return apiRequest<ChannelRoutingRule>(`/api/support/routing-rules/${id}`);
  },

  async createRule(data: CreateRoutingRuleDto): Promise<ChannelRoutingRule> {
    return apiRequest<ChannelRoutingRule>('/api/support/routing-rules', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateRule(id: string, data: Partial<ChannelRoutingRule>): Promise<ChannelRoutingRule> {
    return apiRequest<ChannelRoutingRule>(`/api/support/routing-rules/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  async deleteRule(id: string): Promise<void> {
    return apiRequest(`/api/support/routing-rules/${id}`, { method: 'DELETE' });
  },

  async evaluateRouting(ticket: {
    channel: string;
    subject: string;
    category?: string;
    priority?: string;
    customerId?: string;
    tags?: string[];
  }, companyId: string): Promise<{
    assignToTeamId?: string;
    assignToAgentId?: string;
    priority?: string;
    category?: string;
    tags?: string[];
    autoResponse?: string;
  } | null> {
    return apiRequest(`/api/support/routing-rules/evaluate`, {
      method: 'POST',
      body: JSON.stringify({ ticket, companyId }),
    });
  },
};

// ============================================================================
// Knowledge Base Service
// ============================================================================

export const KnowledgeBaseService = {
  async getCategories(companyId: string, options?: {
    parentId?: string | null;
    isPublic?: boolean;
  }): Promise<KnowledgeCategory[]> {
    const params = new URLSearchParams({ companyId });
    if (options?.parentId) params.append('parentId', options.parentId);
    if (options?.isPublic !== undefined) params.append('isPublic', String(options.isPublic));
    return apiRequest<KnowledgeCategory[]>(`/support/knowledge/categories?${params}`);
  },

  async getCategoryById(id: string): Promise<KnowledgeCategory> {
    return apiRequest<KnowledgeCategory>(`/support/knowledge/categories/${id}`);
  },

  async getArticles(companyId: string, options?: {
    category?: string;
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: KnowledgeArticle[]; total: number; page: number; limit: number }> {
    const params = new URLSearchParams({ companyId });
    if (options?.category) params.append('category', options.category);
    if (options?.status) params.append('status', options.status);
    if (options?.search) params.append('search', options.search);
    if (options?.page) params.append('page', String(options.page));
    if (options?.limit) params.append('limit', String(options.limit));
    return apiRequest(`/support/knowledge/articles?${params}`);
  },

  async getArticleById(id: string): Promise<KnowledgeArticle> {
    return apiRequest<KnowledgeArticle>(`/support/knowledge/articles/${id}`);
  },

  async createArticle(data: CreateArticleDto): Promise<KnowledgeArticle> {
    return apiRequest<KnowledgeArticle>('/support/knowledge/articles', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateArticle(id: string, data: Partial<KnowledgeArticle>): Promise<KnowledgeArticle> {
    return apiRequest<KnowledgeArticle>(`/support/knowledge/articles/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  async publishArticle(id: string): Promise<KnowledgeArticle> {
    return apiRequest<KnowledgeArticle>(`/support/knowledge/articles/${id}/publish`, {
      method: 'POST',
    });
  },

  async rateArticle(id: string, helpful: boolean): Promise<void> {
    return apiRequest(`/support/knowledge/articles/${id}/rate`, {
      method: 'POST',
      body: JSON.stringify({ helpful }),
    });
  },

  async searchArticles(companyId: string, query: string, limit = 10): Promise<KnowledgeArticle[]> {
    return apiRequest<KnowledgeArticle[]>(
      `/support/knowledge/articles/search?companyId=${companyId}&query=${encodeURIComponent(query)}&limit=${limit}`
    );
  },

  async archiveArticle(id: string): Promise<KnowledgeArticle> {
    return apiRequest<KnowledgeArticle>(`/support/knowledge/articles/${id}/archive`, { method: 'POST' });
  },

  async deleteArticle(id: string): Promise<{ success: boolean }> {
    return apiRequest<{ success: boolean }>(`/support/knowledge/articles/${id}`, { method: 'DELETE' });
  },

  async recordView(id: string): Promise<KnowledgeArticle> {
    return apiRequest<KnowledgeArticle>(`/support/knowledge/articles/${id}/view`, { method: 'POST' });
  },

  async getPopularArticles(companyId: string, limit = 10): Promise<KnowledgeArticle[]> {
    return apiRequest<KnowledgeArticle[]>(
      `/support/knowledge/articles/popular?companyId=${companyId}&limit=${limit}`
    );
  },
};

// ============================================================================
// AI Response Service
// ============================================================================

export const AIResponseService = {
  async getTemplates(companyId: string, options?: {
    category?: string;
    ticketType?: string;
  }): Promise<AIResponseTemplate[]> {
    const params = new URLSearchParams({ companyId });
    if (options?.category) params.append('category', options.category);
    if (options?.ticketType) params.append('ticketType', options.ticketType);
    return apiRequest<AIResponseTemplate[]>(`/api/support/ai/templates?${params}`);
  },

  async getTemplateById(id: string): Promise<AIResponseTemplate> {
    return apiRequest<AIResponseTemplate>(`/api/support/ai/templates/${id}`);
  },

  async getTemplateByShortcut(shortcut: string, companyId: string): Promise<AIResponseTemplate | null> {
    return apiRequest<AIResponseTemplate | null>(
      `/api/support/ai/templates/shortcut?shortcut=${shortcut}&companyId=${companyId}`
    );
  },

  async generateSuggestion(ticketId: string, context: {
    subject: string;
    description: string;
    category?: string;
    priority?: string;
  }, companyId: string): Promise<AIResponseSuggestion> {
    return apiRequest<AIResponseSuggestion>('/api/support/ai/suggest', {
      method: 'POST',
      body: JSON.stringify({ ticketId, context, companyId }),
    });
  },

  async recordSuggestionUsage(suggestionId: string, data: {
    wasUsed: boolean;
    wasModified?: boolean;
    finalResponse?: string;
    feedback?: 'helpful' | 'not_helpful' | 'neutral';
  }): Promise<void> {
    return apiRequest(`/api/support/ai/suggestions/${suggestionId}/usage`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
};

// ============================================================================
// CSAT Service
// ============================================================================

export const CSATService = {
  async getSurveyTemplates(companyId: string): Promise<CSATSurveyTemplate[]> {
    return apiRequest<CSATSurveyTemplate[]>(`/api/support/csat/templates?companyId=${companyId}`);
  },

  async getMetrics(companyId: string, options?: {
    fromDate?: Date;
    toDate?: Date;
    surveyId?: string;
  }): Promise<CSATMetrics> {
    const params = new URLSearchParams({ companyId });
    if (options?.fromDate) params.append('fromDate', options.fromDate.toISOString());
    if (options?.toDate) params.append('toDate', options.toDate.toISOString());
    if (options?.surveyId) params.append('surveyId', options.surveyId);
    return apiRequest<CSATMetrics>(`/api/support/csat/metrics?${params}`);
  },

  async getTrend(companyId: string, days = 30): Promise<{
    date: string;
    responses: number;
    avgRating: number;
  }[]> {
    return apiRequest(`/api/support/csat/trend?companyId=${companyId}&days=${days}`);
  },

  async sendSurvey(data: {
    surveyId: string;
    ticketId?: string;
    customerId?: string;
    customerEmail?: string;
    customerName?: string;
    companyId: string;
  }): Promise<CSATSurveyResponse> {
    return apiRequest<CSATSurveyResponse>('/api/support/csat/send', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async getResponses(companyId: string, options?: {
    surveyId?: string;
    completed?: boolean;
    page?: number;
    limit?: number;
  }): Promise<{ data: CSATSurveyResponse[]; total: number }> {
    const params = new URLSearchParams({ companyId });
    if (options?.surveyId) params.append('surveyId', options.surveyId);
    if (options?.completed !== undefined) params.append('completed', String(options.completed));
    if (options?.page) params.append('page', String(options.page));
    if (options?.limit) params.append('limit', String(options.limit));
    return apiRequest(`/api/support/csat/responses?${params}`);
  },
};

// ============================================================================
// Backlog Service
// ============================================================================

export const BacklogService = {
  async getForecast(companyId: string): Promise<BacklogForecast> {
    return apiRequest<BacklogForecast>(`/api/support/backlog/forecast?companyId=${companyId}`);
  },

  async getSnapshots(companyId: string, days = 30): Promise<BacklogSnapshot[]> {
    return apiRequest<BacklogSnapshot[]>(`/api/support/backlog/snapshots?companyId=${companyId}&days=${days}`);
  },

  async getWorkloadAnalysis(companyId: string): Promise<{
    byTeam: Record<string, { assigned: number; capacity: number; utilization: number }>;
    byAgent: Record<string, { assigned: number; avgResolutionTime: number }>;
    recommendations: string[];
  }> {
    return apiRequest(`/api/support/backlog/workload?companyId=${companyId}`);
  },
};

// ============================================================================
// ITIL Service
// ============================================================================

export const ITILService = {
  // Incidents
  async getIncidents(companyId: string, options?: {
    status?: string;
    priority?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: ITILIncident[]; total: number }> {
    const params = new URLSearchParams({ companyId });
    if (options?.status) params.append('status', options.status);
    if (options?.priority) params.append('priority', options.priority);
    return apiRequest(`/support/itil/incidents?${params}`);
  },

  async getIncidentById(id: string, companyId: string): Promise<ITILIncident> {
    return apiRequest<ITILIncident>(`/support/itil/incidents/${id}?companyId=${companyId}`);
  },

  async createIncident(data: Partial<ITILIncident> & { companyId: string }): Promise<ITILIncident> {
    return apiRequest<ITILIncident>('/support/itil/incidents', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateIncident(id: string, data: Partial<ITILIncident>): Promise<ITILIncident> {
    return apiRequest<ITILIncident>(`/support/itil/incidents/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // Problems
  async getProblems(companyId: string, options?: {
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: ITILProblem[]; total: number }> {
    const params = new URLSearchParams({ companyId });
    if (options?.status) params.append('status', options.status);
    return apiRequest(`/support/itil/problems?${params}`);
  },

  async createProblem(data: Partial<ITILProblem> & { companyId: string }): Promise<ITILProblem> {
    return apiRequest<ITILProblem>('/support/itil/problems', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // Changes
  async getChanges(companyId: string, options?: {
    status?: string;
    type?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: ITILChange[]; total: number }> {
    const params = new URLSearchParams({ companyId });
    if (options?.status) params.append('status', options.status);
    if (options?.type) params.append('type', options.type);
    return apiRequest(`/support/itil/changes?${params}`);
  },

  async createChange(data: Partial<ITILChange> & { companyId: string }): Promise<ITILChange> {
    return apiRequest<ITILChange>('/support/itil/changes', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async approveChange(id: string, approver: string, notes?: string): Promise<ITILChange> {
    return apiRequest<ITILChange>(`/support/itil/changes/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ approver, notes }),
    });
  },
};

// ============================================================================
// Settings Service
// ============================================================================

export const SupportSettingsService = {
  async getSettings(companyId: string): Promise<SupportSettings> {
    return apiRequest<SupportSettings>(`/api/support/settings?companyId=${companyId}`);
  },

  async updateSettings(companyId: string, data: Partial<SupportSettings>): Promise<SupportSettings> {
    return apiRequest<SupportSettings>(`/api/support/settings`, {
      method: 'PATCH',
      body: JSON.stringify({ companyId, ...data }),
    });
  },

  async isWithinBusinessHours(companyId: string): Promise<boolean> {
    return apiRequest<boolean>(`/api/support/settings/business-hours?companyId=${companyId}`);
  },
};

// ============================================================================
// Ticket Category Service (net-new: /support/tickets/categories)
// ============================================================================

export interface SupportTicketCategory {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  color?: string;
  ticketCount: number;
  avgResolutionTime?: string;
  slaTarget?: string;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export const TicketCategoryService = {
  async getCategories(companyId = 'company-1'): Promise<SupportTicketCategory[]> {
    return apiRequest<SupportTicketCategory[]>(
      `/support/tickets/categories?companyId=${encodeURIComponent(companyId)}`
    );
  },

  async createCategory(
    data: Partial<SupportTicketCategory> & { companyId?: string }
  ): Promise<SupportTicketCategory> {
    return apiRequest<SupportTicketCategory>('/support/tickets/categories', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateCategory(
    id: string,
    data: Partial<SupportTicketCategory>
  ): Promise<SupportTicketCategory> {
    return apiRequest<SupportTicketCategory>(`/support/tickets/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteCategory(id: string): Promise<{ success: boolean }> {
    return apiRequest<{ success: boolean }>(`/support/tickets/categories/${id}`, {
      method: 'DELETE',
    });
  },
};

// ============================================================================
// Response Template Service (net-new: /support/automation/responses)
// ============================================================================

export interface SupportResponseTemplate {
  id: string;
  companyId: string;
  name: string;
  category?: string;
  subject?: string;
  body?: string;
  trigger?: { type: string; conditions: string[] };
  language: string;
  active: boolean;
  usageCount: number;
  effectivenessRate: number;
  avgResponseTime?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const ResponseTemplateService = {
  async getTemplates(
    companyId = 'company-1',
    options?: { category?: string; active?: boolean }
  ): Promise<SupportResponseTemplate[]> {
    const params = new URLSearchParams({ companyId });
    if (options?.category) params.append('category', options.category);
    if (options?.active !== undefined) params.append('active', String(options.active));
    return apiRequest<SupportResponseTemplate[]>(
      `/support/automation/responses?${params.toString()}`
    );
  },

  async createTemplate(
    data: Partial<SupportResponseTemplate> & { companyId?: string }
  ): Promise<SupportResponseTemplate> {
    return apiRequest<SupportResponseTemplate>('/support/automation/responses', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateTemplate(
    id: string,
    data: Partial<SupportResponseTemplate>
  ): Promise<SupportResponseTemplate> {
    return apiRequest<SupportResponseTemplate>(`/support/automation/responses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteTemplate(id: string): Promise<{ success: boolean }> {
    return apiRequest<{ success: boolean }>(`/support/automation/responses/${id}`, {
      method: 'DELETE',
    });
  },
};

// ============================================================================
// SLA Settings Service (net-new: /support/sla/settings)
// ============================================================================

export interface SupportSlaSettingRecord {
  id?: string;
  companyId: string;
  slaConfigs: Array<Record<string, unknown>>;
  businessHours: Array<Record<string, unknown>>;
  escalationRules: Array<Record<string, unknown>>;
  notifications: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
}

export const SlaSettingsService = {
  async getSlaSettings(companyId = 'company-1'): Promise<SupportSlaSettingRecord> {
    return apiRequest<SupportSlaSettingRecord>(
      `/support/sla/settings?companyId=${encodeURIComponent(companyId)}`
    );
  },

  async saveSlaSettings(
    data: Partial<SupportSlaSettingRecord> & { companyId?: string }
  ): Promise<SupportSlaSettingRecord> {
    return apiRequest<SupportSlaSettingRecord>('/support/sla/settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
};

// ============================================================================
// SLA Policy Service (reuses GET /support/sla/policies + /support/sla/dashboard)
// Backs the SLA tab of /support/advanced-features
// ============================================================================

export interface SlaPolicyRecord {
  id: string;
  slaCode: string;
  slaName: string;
  description?: string;
  priority?: string;
  firstResponseMinutes: number;
  resolutionMinutes: number;
  responseBusinessHours: boolean;
  resolutionBusinessHours: boolean;
  isDefault: boolean;
  isActive: boolean;
  companyId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SlaDashboardRecord {
  activePolicies: number;
  breachesLast30Days: number;
  complianceRate: number;
  totalTickets: number;
  breachedTickets: number;
}

export const SlaPolicyService = {
  async getPolicies(companyId = 'company-1'): Promise<SlaPolicyRecord[]> {
    return apiRequest<SlaPolicyRecord[]>(
      `/support/sla/policies?companyId=${encodeURIComponent(companyId)}`
    );
  },

  async getDashboard(companyId = 'company-1'): Promise<SlaDashboardRecord> {
    return apiRequest<SlaDashboardRecord>(
      `/support/sla/dashboard?companyId=${encodeURIComponent(companyId)}`
    );
  },
};

// ============================================================================
// Team Agents Service (net-new: /support/team/agents)
// ============================================================================

export interface SupportAgentRecord {
  id: string;
  companyId: string;
  name: string;
  email?: string;
  phone?: string;
  role?: string;
  team?: string;
  status: string;
  avatar?: string;
  joinDate?: string;
  location?: string;
  shift?: string;
  activeTickets: number;
  resolvedToday: number;
  resolvedThisMonth: number;
  avgResolutionTime?: string;
  satisfaction: number;
  responseTime?: string;
  slaCompliance: number;
  skills?: string[];
  specializations?: string[];
  certifications?: string[];
  performance?: { thisMonth: number; lastMonth: number; trend: string };
  createdAt?: string;
  updatedAt?: string;
}

export const SupportAgentService = {
  async getAgents(companyId = 'company-1'): Promise<SupportAgentRecord[]> {
    return apiRequest<SupportAgentRecord[]>(
      `/support/team/agents?companyId=${encodeURIComponent(companyId)}`
    );
  },
  async createAgent(
    data: Partial<SupportAgentRecord> & { companyId?: string }
  ): Promise<SupportAgentRecord> {
    return apiRequest<SupportAgentRecord>('/support/team/agents', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async updateAgent(
    id: string,
    data: Partial<SupportAgentRecord>
  ): Promise<SupportAgentRecord> {
    return apiRequest<SupportAgentRecord>(`/support/team/agents/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  async deleteAgent(id: string): Promise<{ success: boolean }> {
    return apiRequest<{ success: boolean }>(`/support/team/agents/${id}`, {
      method: 'DELETE',
    });
  },
};

// ============================================================================
// Agent Skills Service (net-new: /support/team/skills)
// ============================================================================

export interface SupportAgentSkillRecord {
  id: string;
  companyId: string;
  agentId?: string;
  agentName: string;
  team?: string;
  avatar?: string;
  skills?: Array<{
    category: string;
    skillName: string;
    level: string;
    yearsExperience: number;
    certifications: string[];
    lastUpdated: string;
  }>;
  totalSkills: number;
  expertLevel: number;
  certifications: number;
  createdAt?: string;
  updatedAt?: string;
}

export const SupportAgentSkillService = {
  async getSkills(companyId = 'company-1'): Promise<SupportAgentSkillRecord[]> {
    return apiRequest<SupportAgentSkillRecord[]>(
      `/support/team/skills?companyId=${encodeURIComponent(companyId)}`
    );
  },
  async createSkill(
    data: Partial<SupportAgentSkillRecord> & { companyId?: string }
  ): Promise<SupportAgentSkillRecord> {
    return apiRequest<SupportAgentSkillRecord>('/support/team/skills', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async updateSkill(
    id: string,
    data: Partial<SupportAgentSkillRecord>
  ): Promise<SupportAgentSkillRecord> {
    return apiRequest<SupportAgentSkillRecord>(`/support/team/skills/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  async deleteSkill(id: string): Promise<{ success: boolean }> {
    return apiRequest<{ success: boolean }>(`/support/team/skills/${id}`, {
      method: 'DELETE',
    });
  },
};

// ============================================================================
// Escalation Rule Service (net-new: /support/automation/escalation)
// ============================================================================

export interface SupportEscalationRuleRecord {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  level: number;
  trigger?: { type: string; threshold: string };
  escalateTo?: string;
  notificationChannels?: string[];
  active: boolean;
  executionCount: number;
  avgResponseTime?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const SupportEscalationRuleService = {
  async getRules(companyId = 'company-1'): Promise<SupportEscalationRuleRecord[]> {
    return apiRequest<SupportEscalationRuleRecord[]>(
      `/support/automation/escalation?companyId=${encodeURIComponent(companyId)}`
    );
  },
  async createRule(
    data: Partial<SupportEscalationRuleRecord> & { companyId?: string }
  ): Promise<SupportEscalationRuleRecord> {
    return apiRequest<SupportEscalationRuleRecord>('/support/automation/escalation', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async updateRule(
    id: string,
    data: Partial<SupportEscalationRuleRecord>
  ): Promise<SupportEscalationRuleRecord> {
    return apiRequest<SupportEscalationRuleRecord>(`/support/automation/escalation/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  async deleteRule(id: string): Promise<{ success: boolean }> {
    return apiRequest<{ success: boolean }>(`/support/automation/escalation/${id}`, {
      method: 'DELETE',
    });
  },
};

// ============================================================================
// Assignment Rule Service (net-new: /support/automation/assignment)
// ============================================================================

export interface SupportAssignmentRuleRecord {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  priority: number;
  conditions?: Array<{ field: string; operator: string; value: string }>;
  assignmentLogic: string;
  assignTo?: string;
  active: boolean;
  matchedTickets: number;
  avgAssignmentTime?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const SupportAssignmentRuleService = {
  async getRules(companyId = 'company-1'): Promise<SupportAssignmentRuleRecord[]> {
    return apiRequest<SupportAssignmentRuleRecord[]>(
      `/support/automation/assignment?companyId=${encodeURIComponent(companyId)}`
    );
  },
  async createRule(
    data: Partial<SupportAssignmentRuleRecord> & { companyId?: string }
  ): Promise<SupportAssignmentRuleRecord> {
    return apiRequest<SupportAssignmentRuleRecord>('/support/automation/assignment', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async updateRule(
    id: string,
    data: Partial<SupportAssignmentRuleRecord>
  ): Promise<SupportAssignmentRuleRecord> {
    return apiRequest<SupportAssignmentRuleRecord>(`/support/automation/assignment/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  async deleteRule(id: string): Promise<{ success: boolean }> {
    return apiRequest<{ success: boolean }>(`/support/automation/assignment/${id}`, {
      method: 'DELETE',
    });
  },
};

// ============================================================================
// Guide Service (net-new: /support/knowledge/guides)
// ============================================================================

export interface SupportGuideRecord {
  id: string;
  companyId: string;
  guideId?: string;
  title: string;
  description?: string;
  category?: string;
  difficulty: string;
  readTime?: string;
  views: number;
  helpful: number;
  notHelpful?: number;
  content?: string;
  lastUpdated?: string;
  author?: string;
  tags?: string[];
  sections: number;
  featured: boolean;
  format: string;
  thumbnail?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const SupportGuideService = {
  async getGuides(companyId = 'company-1'): Promise<SupportGuideRecord[]> {
    return apiRequest<SupportGuideRecord[]>(
      `/support/knowledge/guides?companyId=${encodeURIComponent(companyId)}`
    );
  },
  async createGuide(
    data: Partial<SupportGuideRecord> & { companyId?: string }
  ): Promise<SupportGuideRecord> {
    return apiRequest<SupportGuideRecord>('/support/knowledge/guides', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async updateGuide(
    id: string,
    data: Partial<SupportGuideRecord>
  ): Promise<SupportGuideRecord> {
    return apiRequest<SupportGuideRecord>(`/support/knowledge/guides/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  async deleteGuide(id: string): Promise<{ success: boolean }> {
    return apiRequest<{ success: boolean }>(`/support/knowledge/guides/${id}`, {
      method: 'DELETE',
    });
  },
  /** Counts one read and returns the updated guide. */
  async recordView(id: string): Promise<SupportGuideRecord> {
    return apiRequest<SupportGuideRecord>(`/support/knowledge/guides/${id}/view`, { method: 'POST' });
  },
  async recordFeedback(id: string, helpful: boolean): Promise<SupportGuideRecord> {
    return apiRequest<SupportGuideRecord>(`/support/knowledge/guides/${id}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ helpful }),
    });
  },
};

// ============================================================================
// Troubleshooting Article Service (net-new: /support/knowledge/troubleshooting)
// ============================================================================

export interface SupportTroubleshootingArticleRecord {
  id: string;
  companyId: string;
  articleId?: string;
  title: string;
  problem?: string;
  solution?: string;
  category?: string;
  severity: string;
  steps?: string[];
  causes?: string[];
  prevention?: string[];
  tags?: string[];
  views: number;
  helpful: number;
  notHelpful?: number;
  lastUpdated?: string;
  author?: string;
  relatedArticles?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export const SupportTroubleshootingService = {
  async getArticles(
    companyId = 'company-1'
  ): Promise<SupportTroubleshootingArticleRecord[]> {
    return apiRequest<SupportTroubleshootingArticleRecord[]>(
      `/support/knowledge/troubleshooting?companyId=${encodeURIComponent(companyId)}`
    );
  },
  async createArticle(
    data: Partial<SupportTroubleshootingArticleRecord> & { companyId?: string }
  ): Promise<SupportTroubleshootingArticleRecord> {
    return apiRequest<SupportTroubleshootingArticleRecord>('/support/knowledge/troubleshooting', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async updateArticle(
    id: string,
    data: Partial<SupportTroubleshootingArticleRecord>
  ): Promise<SupportTroubleshootingArticleRecord> {
    return apiRequest<SupportTroubleshootingArticleRecord>(`/support/knowledge/troubleshooting/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  async deleteArticle(id: string): Promise<{ success: boolean }> {
    return apiRequest<{ success: boolean }>(`/support/knowledge/troubleshooting/${id}`, {
      method: 'DELETE',
    });
  },
  async recordView(id: string): Promise<SupportTroubleshootingArticleRecord> {
    return apiRequest<SupportTroubleshootingArticleRecord>(`/support/knowledge/troubleshooting/${id}/view`, {
      method: 'POST',
    });
  },
  async recordFeedback(id: string, helpful: boolean): Promise<SupportTroubleshootingArticleRecord> {
    return apiRequest<SupportTroubleshootingArticleRecord>(`/support/knowledge/troubleshooting/${id}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ helpful }),
    });
  },
};

// ============================================================================
// Known Error Service (net-new: /support/problems/known-errors)
// ============================================================================

export interface SupportKnownErrorRecord {
  id: string;
  companyId: string;
  errorId?: string;
  title: string;
  description?: string;
  workaround?: string;
  status: string;
  category?: string;
  affectedSystems?: string[];
  relatedProblems?: string[];
  documentedBy?: string;
  documentedDate?: string;
  lastUpdated?: string;
  affectedUsers: number;
  severity: string;
  createdAt?: string;
  updatedAt?: string;
}

export const SupportKnownErrorService = {
  async getErrors(companyId = 'company-1'): Promise<SupportKnownErrorRecord[]> {
    return apiRequest<SupportKnownErrorRecord[]>(
      `/support/problems/known-errors?companyId=${encodeURIComponent(companyId)}`
    );
  },
  async createError(
    data: Partial<SupportKnownErrorRecord> & { companyId?: string }
  ): Promise<SupportKnownErrorRecord> {
    return apiRequest<SupportKnownErrorRecord>('/support/problems/known-errors', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async updateError(
    id: string,
    data: Partial<SupportKnownErrorRecord>
  ): Promise<SupportKnownErrorRecord> {
    return apiRequest<SupportKnownErrorRecord>(`/support/problems/known-errors/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  async deleteError(id: string): Promise<{ success: boolean }> {
    return apiRequest<{ success: boolean }>(`/support/problems/known-errors/${id}`, {
      method: 'DELETE',
    });
  },
};

// ============================================================================
// Hardware Asset Service (net-new: /support/assets/hardware)
// ============================================================================

export interface SupportHardwareAssetRecord {
  id: string;
  companyId: string;
  assetTag?: string;
  name: string;
  category: string;
  manufacturer?: string;
  model?: string;
  serialNumber?: string;
  status: string;
  condition: string;
  location?: { building: string; floor: string; room: string };
  assignedTo?: { name: string; department: string; email: string } | null;
  purchase?: { date: string; cost: number; vendor: string; warrantyExpiry: string };
  specifications?: Record<string, string>;
  maintenance?: { lastService: string; nextService: string; serviceCount: number };
  lifecycle?: { age: string; expectedLife: string; remainingLife: string; depreciation: number };
  createdAt?: string;
  updatedAt?: string;
}

export const SupportHardwareAssetService = {
  async getAssets(companyId = 'company-1'): Promise<SupportHardwareAssetRecord[]> {
    return apiRequest<SupportHardwareAssetRecord[]>(
      `/support/assets/hardware?companyId=${encodeURIComponent(companyId)}`
    );
  },
  async createAsset(
    data: Partial<SupportHardwareAssetRecord> & { companyId?: string }
  ): Promise<SupportHardwareAssetRecord> {
    return apiRequest<SupportHardwareAssetRecord>('/support/assets/hardware', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async updateAsset(
    id: string,
    data: Partial<SupportHardwareAssetRecord>
  ): Promise<SupportHardwareAssetRecord> {
    return apiRequest<SupportHardwareAssetRecord>(`/support/assets/hardware/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  async deleteAsset(id: string): Promise<{ success: boolean }> {
    return apiRequest<{ success: boolean }>(`/support/assets/hardware/${id}`, {
      method: 'DELETE',
    });
  },
};

// ============================================================================
// Software Asset Service (net-new: /support/assets/software)
// ============================================================================

export interface SupportSoftwareAssetRecord {
  id: string;
  companyId: string;
  name: string;
  vendor?: string;
  category: string;
  version?: string;
  licenseType: string;
  licenses?: { total: number; used: number; available: number };
  cost?: { perLicense: number; totalAnnual: number; billingCycle: string };
  deployment?: { type: string; installCount: number; lastDeployed: string };
  contract?: {
    startDate: string;
    renewalDate: string;
    vendor: string;
    contactPerson: string;
    contactEmail: string;
  };
  compliance?: { status: string; lastAudit: string; nextAudit: string };
  support?: { level: string; expiryDate: string; supportHours: string };
  createdAt?: string;
  updatedAt?: string;
}

export const SupportSoftwareAssetService = {
  async getAssets(companyId = 'company-1'): Promise<SupportSoftwareAssetRecord[]> {
    return apiRequest<SupportSoftwareAssetRecord[]>(
      `/support/assets/software?companyId=${encodeURIComponent(companyId)}`
    );
  },
  async createAsset(
    data: Partial<SupportSoftwareAssetRecord> & { companyId?: string }
  ): Promise<SupportSoftwareAssetRecord> {
    return apiRequest<SupportSoftwareAssetRecord>('/support/assets/software', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async updateAsset(
    id: string,
    data: Partial<SupportSoftwareAssetRecord>
  ): Promise<SupportSoftwareAssetRecord> {
    return apiRequest<SupportSoftwareAssetRecord>(`/support/assets/software/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  async deleteAsset(id: string): Promise<{ success: boolean }> {
    return apiRequest<{ success: boolean }>(`/support/assets/software/${id}`, {
      method: 'DELETE',
    });
  },
};

// ============================================================================
// Scheduled Change Service (net-new: /support/changes/scheduled)
// ============================================================================

export interface SupportScheduledChangeRecord {
  id: string;
  companyId: string;
  ticketNumber?: string;
  title: string;
  type: string;
  category?: string;
  priority: string;
  implementer?: string;
  implementationDate?: string;
  implementationTime?: string;
  duration?: string;
  status: string;
  affectedSystems?: string[];
  downtime: boolean;
  backupCompleted: boolean;
  stakeholdersNotified: boolean;
  changeWindow?: string;
  approvedBy?: string;
  approvalDate?: string;
  rollbackPlan: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export const SupportScheduledChangeService = {
  async getChanges(companyId = 'company-1'): Promise<SupportScheduledChangeRecord[]> {
    return apiRequest<SupportScheduledChangeRecord[]>(
      `/support/changes/scheduled?companyId=${encodeURIComponent(companyId)}`
    );
  },
  async createChange(
    data: Partial<SupportScheduledChangeRecord> & { companyId?: string }
  ): Promise<SupportScheduledChangeRecord> {
    return apiRequest<SupportScheduledChangeRecord>('/support/changes/scheduled', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async updateChange(
    id: string,
    data: Partial<SupportScheduledChangeRecord>
  ): Promise<SupportScheduledChangeRecord> {
    return apiRequest<SupportScheduledChangeRecord>(`/support/changes/scheduled/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  async deleteChange(id: string): Promise<{ success: boolean }> {
    return apiRequest<{ success: boolean }>(`/support/changes/scheduled/${id}`, {
      method: 'DELETE',
    });
  },
};

// ============================================================================
// Omnichannel Interaction Service (net-new: /support/omnichannel)
// ============================================================================

export interface OmnichannelInteraction {
  id: string;
  companyId: string;
  ticketId: string;
  subject: string;
  customerName: string;
  customerEmail?: string;
  customerAvatar?: string;
  channel: string;
  lastMessage?: string;
  lastMessageTime?: string;
  unreadCount: number;
  priority: 'critical' | 'high' | 'medium' | 'low';
  status: 'open' | 'pending' | 'resolved' | 'closed';
  assignedToName?: string;
  assignedToAvatar?: string;
  tags?: string[];
  starred?: boolean;
  hasAttachments?: boolean;
  slaDeadline?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const OmnichannelService = {
  async getInteractions(
    companyId = 'company-1',
    options?: { channel?: string; status?: string; search?: string }
  ): Promise<OmnichannelInteraction[]> {
    const params = new URLSearchParams({ companyId });
    if (options?.channel) params.append('channel', options.channel);
    if (options?.status) params.append('status', options.status);
    if (options?.search) params.append('search', options.search);
    return apiRequest<OmnichannelInteraction[]>(
      `/support/omnichannel?${params.toString()}`
    );
  },

  async getInteraction(id: string): Promise<OmnichannelInteraction> {
    return apiRequest<OmnichannelInteraction>(`/support/omnichannel/${id}`);
  },
};

// ============================================================================
// Unified Export
// ============================================================================

export const SupportService = {
  channels: ChannelService,
  routing: RoutingRuleService,
  knowledge: KnowledgeBaseService,
  ai: AIResponseService,
  csat: CSATService,
  backlog: BacklogService,
  itil: ITILService,
  settings: SupportSettingsService,
  ticketCategories: TicketCategoryService,
  responseTemplates: ResponseTemplateService,
  slaSettings: SlaSettingsService,
  agents: SupportAgentService,
  agentSkills: SupportAgentSkillService,
  escalationRules: SupportEscalationRuleService,
  assignmentRules: SupportAssignmentRuleService,
  guides: SupportGuideService,
  troubleshooting: SupportTroubleshootingService,
  knownErrors: SupportKnownErrorService,
  hardwareAssets: SupportHardwareAssetService,
  softwareAssets: SupportSoftwareAssetService,
  scheduledChanges: SupportScheduledChangeService,
  omnichannel: OmnichannelService,
};

export default SupportService;
