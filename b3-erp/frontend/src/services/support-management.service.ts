/**
 * Support Management Service
 * Comprehensive service for Support module with Prisma backend integration
 * Covers: Tickets, Agents, SLA, Assets, Automation, ITIL, Omnichannel, CSAT, Analytics
 */

import { coreService } from './core.service';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Interfaces - Tickets
// ============================================================================

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  subject: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'new' | 'assigned' | 'in_progress' | 'pending' | 'resolved' | 'closed' | 'reopened';
  channel: 'email' | 'chat' | 'phone' | 'web' | 'social' | 'portal';
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  categoryId?: string;
  category?: TicketCategory;
  assigneeId?: string;
  assignee?: SupportAgent;
  slaId?: string;
  slaPolicy?: SLAPolicy;
  slaDueDate?: Date;
  slaBreached: boolean;
  firstResponseAt?: Date;
  resolvedAt?: Date;
  closedAt?: Date;
  tags: string[];
  resolution?: string;
  relatedAssetId?: string;
  comments?: TicketComment[];
  history?: TicketHistory[];
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface TicketCategory {
  id: string;
  name: string;
  description?: string;
  parentId?: string;
  parent?: TicketCategory;
  children?: TicketCategory[];
  defaultPriority?: string;
  defaultSlaId?: string;
  isActive: boolean;
  companyId: string;
}

export interface TicketComment {
  id: string;
  ticketId: string;
  content: string;
  isInternal: boolean;
  createdById: string;
  createdByAgent?: SupportAgent;
  attachments?: unknown;
  companyId: string;
  createdAt: Date;
}

export interface TicketHistory {
  id: string;
  ticketId: string;
  action: string;
  fieldChanged?: string;
  oldValue?: string;
  newValue?: string;
  changedById: string;
  changedByName: string;
  companyId: string;
  createdAt: Date;
}

// ============================================================================
// Interfaces - Support Agents
// ============================================================================

export interface SupportAgent {
  id: string;
  userId: string;
  name: string;
  email: string;
  teamId?: string;
  role: 'agent' | 'supervisor' | 'manager' | 'admin';
  status: 'available' | 'busy' | 'away' | 'offline';
  maxTickets: number;
  currentTickets: number;
  channels: string[];
  skills?: AgentSkillMatrix[];
  assignedTickets?: SupportTicket[];
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AgentSkillMatrix {
  id: string;
  agentId: string;
  agent?: SupportAgent;
  skillCategory: string;
  skillName: string;
  proficiencyLevel: number;
  certifiedDate?: Date;
  expiryDate?: Date;
  companyId: string;
}

export interface WorkloadDistribution {
  id: string;
  agentId: string;
  agent?: SupportAgent;
  date: Date;
  totalTickets: number;
  openTickets: number;
  resolvedTickets: number;
  avgHandleTime: number;
  utilizationRate: number;
  companyId: string;
  calculatedAt: Date;
}

export interface TeamPerformance {
  agentId: string;
  agentName: string;
  totalTickets: number;
  resolvedTickets: number;
  openTickets: number;
  avgResolutionTime: number;
  slaCompliance: number;
}

// ============================================================================
// Interfaces - SLA Management
// ============================================================================

export interface SLAPolicy {
  id: string;
  name: string;
  description?: string;
  priority: string;
  firstResponseMinutes: number;
  resolutionMinutes: number;
  businessHoursOnly: boolean;
  escalationRules?: unknown;
  isActive: boolean;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SLABreach {
  id: string;
  ticketId: string;
  ticket?: SupportTicket;
  slaId: string;
  slaPolicy?: SLAPolicy;
  breachType: 'first_response' | 'resolution';
  targetTime: Date;
  breachedAt: Date;
  breachMinutes: number;
  resolved: boolean;
  resolvedAt?: Date;
  companyId: string;
}

export interface SLADashboard {
  activePolicies: number;
  breachesLast30Days: number;
  complianceRate: number;
  totalTickets: number;
  breachedTickets: number;
}

// ============================================================================
// Interfaces - IT Assets
// ============================================================================

export interface ITAsset {
  id: string;
  assetTag: string;
  name: string;
  assetType: 'hardware' | 'software' | 'network' | 'peripheral' | 'mobile';
  status: 'active' | 'inactive' | 'maintenance' | 'retired' | 'disposed';
  manufacturer?: string;
  model?: string;
  serialNumber?: string;
  purchaseDate?: Date;
  purchaseCost?: number;
  warrantyExpiry?: Date;
  location?: string;
  assignedTo?: string;
  assignedToName?: string;
  notes?: string;
  maintenanceRecords?: AssetMaintenanceRecord[];
  depreciation?: AssetDepreciation;
  relatedTickets?: SupportTicket[];
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AssetMaintenanceRecord {
  id: string;
  assetId: string;
  maintenanceType: 'preventive' | 'corrective' | 'upgrade' | 'inspection';
  description: string;
  scheduledDate: Date;
  completedDate?: Date;
  performedBy?: string;
  cost?: number;
  notes?: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  companyId: string;
}

export interface AssetDepreciation {
  id: string;
  assetId: string;
  asset?: ITAsset;
  depreciationMethod: 'straight_line' | 'declining_balance' | 'sum_of_years';
  usefulLifeYears: number;
  salvageValue: number;
  currentValue: number;
  depreciationPerYear: number;
  accumulatedDepreciation: number;
  companyId: string;
  calculatedAt: Date;
}

export interface SoftwareLicense {
  id: string;
  softwareName: string;
  vendor: string;
  licenseType: 'perpetual' | 'subscription' | 'concurrent' | 'site' | 'volume';
  licenseKey?: string;
  totalSeats: number;
  usedSeats: number;
  purchaseDate: Date;
  expiryDate?: Date;
  renewalDate?: Date;
  cost: number;
  renewalCost?: number;
  status: 'active' | 'expired' | 'pending_renewal';
  assignedUsers?: string[];
  notes?: string;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

// ============================================================================
// Interfaces - Automation
// ============================================================================

export interface SupportAutomationRule {
  id: string;
  name: string;
  description?: string;
  triggerType: 'ticket_created' | 'ticket_updated' | 'sla_warning' | 'sla_breach' | 'time_based';
  triggerConditions: unknown;
  actions: unknown;
  priority: number;
  isActive: boolean;
  executionCount: number;
  lastExecutedAt?: Date;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface EscalationRule {
  id: string;
  name: string;
  priority: string;
  triggerMinutes: number;
  escalationType: 'notify' | 'reassign' | 'escalate_tier';
  escalateTo: string;
  notifyChannels: string[];
  isActive: boolean;
  companyId: string;
  createdAt: Date;
}

export interface CannedResponse {
  id: string;
  title: string;
  content: string;
  category: string;
  shortcut?: string;
  variables?: string[];
  usageCount: number;
  isActive: boolean;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

// ============================================================================
// Interfaces - Problem Management (ITIL)
// ============================================================================

export interface KnownError {
  id: string;
  errorId: string;
  title: string;
  description: string;
  symptom: string;
  rootCause: string;
  workaround?: string;
  permanentFix?: string;
  affectedSystems: string[];
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'active' | 'resolved' | 'archived';
  relatedProblems?: string[];
  relatedIncidents?: string[];
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface RootCauseAnalysis {
  id: string;
  problemId: string;
  analysisMethod: 'five_whys' | 'fishbone' | 'fault_tree' | 'pareto';
  rootCauses: unknown;
  contributingFactors?: unknown;
  recommendedActions?: unknown;
  status: 'in_progress' | 'completed' | 'reviewed';
  analyzedById: string;
  reviewedById?: string;
  companyId: string;
  createdAt: Date;
  completedAt?: Date;
}

// ============================================================================
// Interfaces - Omnichannel
// ============================================================================

export interface OmnichannelConversation {
  id: string;
  conversationId: string;
  channel: 'email' | 'chat' | 'whatsapp' | 'facebook' | 'twitter' | 'phone' | 'sms';
  status: 'active' | 'waiting' | 'resolved' | 'closed';
  customerId: string;
  customerName: string;
  customerContact: string;
  assignedAgentId?: string;
  assignedAgent?: SupportAgent;
  ticketId?: string;
  lastMessageAt: Date;
  messageCount: number;
  messages?: OmnichannelMessage[];
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface OmnichannelMessage {
  id: string;
  conversationId: string;
  channel: string;
  content: string;
  senderType: 'customer' | 'agent' | 'bot';
  senderId: string;
  senderName: string;
  attachments?: unknown;
  isRead: boolean;
  companyId: string;
  createdAt: Date;
}

// ============================================================================
// Interfaces - CSAT
// ============================================================================

export interface CSATSurvey {
  id: string;
  name: string;
  triggerEvent: 'ticket_resolved' | 'ticket_closed' | 'conversation_ended' | 'manual';
  questions: unknown;
  thankYouMessage?: string;
  isActive: boolean;
  responseCount: number;
  avgRating?: number;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CSATResponse {
  id: string;
  surveyId: string;
  survey?: CSATSurvey;
  ticketId?: string;
  conversationId?: string;
  customerId: string;
  responses: unknown;
  overallRating: number;
  npsScore?: number;
  feedback?: string;
  submittedAt: Date;
  companyId: string;
}

export interface CSATAnalytics {
  totalResponses: number;
  avgRating: number;
  npsScore: number;
  promoters: number;
  passives: number;
  detractors: number;
}

// ============================================================================
// Interfaces - Analytics & Dashboard
// ============================================================================

export interface SupportDashboard {
  totalOpenTickets: number;
  unassignedTickets: number;
  overdueTickets: number;
  ticketsToday: number;
  resolvedToday: number;
  avgResponseTimeMinutes: number;
  csatScore: number;
  npsScore: number;
}

export interface SupportAnalyticsSnapshot {
  id: string;
  snapshotDate: Date;
  period: 'daily' | 'weekly' | 'monthly';
  totalTickets: number;
  resolvedTickets: number;
  avgResponseTime: number;
  avgResolutionTime: number;
  slaComplianceRate: number;
  csatScore?: number;
  ticketsByChannel: Record<string, number>;
  ticketsByPriority: Record<string, number>;
  ticketsByCategory: Record<string, number>;
  companyId: string;
}

export interface SupportModuleSettings {
  id: string;
  defaultTicketPriority: string;
  autoAssignEnabled: boolean;
  slaTrackingEnabled: boolean;
  csatEnabled: boolean;
  businessHoursStart: string;
  businessHoursEnd: string;
  businessDays: string[];
  ticketNumberPrefix: string;
  allowCustomerPortal: boolean;
  emailNotificationsEnabled: boolean;
  companyId: string;
}

// ============================================================================
// API Functions - Tickets
// ============================================================================

export async function getTickets(params: {
  companyId: string;
  status?: string;
  priority?: string;
  category?: string;
  channel?: string;
  assigneeId?: string;
  customerId?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ tickets: SupportTicket[]; total: number; page: number; limit: number; totalPages: number }> {

  return coreService.request<{ tickets: SupportTicket[]; total: number; page: number; limit: number; totalPages: number }>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/tickets`,
    params,
  });
}

export async function getTicketById(id: string, companyId: string): Promise<SupportTicket | null> {

  return coreService.request<SupportTicket>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/tickets/${id}`,
    params: { companyId },
  });
}

export async function createTicket(data: {
  companyId: string;
  subject: string;
  description: string;
  priority: string;
  channel: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  categoryId?: string;
  tags?: string[];
}): Promise<SupportTicket> {

  return coreService.request<SupportTicket>({
    method: 'POST',
    url: `${API_BASE_URL}/api/support/tickets`,
    data,
  });
}

export async function updateTicket(id: string, companyId: string, data: Partial<SupportTicket>): Promise<SupportTicket> {

  return coreService.request<SupportTicket>({
    method: 'PUT',
    url: `${API_BASE_URL}/api/support/tickets/${id}`,
    params: { companyId },
    data,
  });
}

export async function assignTicket(ticketId: string, companyId: string, assigneeId: string): Promise<SupportTicket> {

  return coreService.request<SupportTicket>({
    method: 'POST',
    url: `${API_BASE_URL}/api/support/tickets/${ticketId}/assign`,
    params: { companyId },
    data: { assigneeId },
  });
}

export async function addTicketComment(ticketId: string, companyId: string, data: {
  content: string;
  isInternal: boolean;
  createdById: string;
}): Promise<TicketComment> {

  return coreService.request<TicketComment>({
    method: 'POST',
    url: `${API_BASE_URL}/api/support/tickets/${ticketId}/comments`,
    params: { companyId },
    data,
  });
}

// ============================================================================
// API Functions - Ticket Categories
// ============================================================================

export async function getTicketCategories(companyId: string): Promise<TicketCategory[]> {

  return coreService.request<TicketCategory[]>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/ticket-categories`,
    params: { companyId },
  });
}

// ============================================================================
// API Functions - Support Agents
// ============================================================================

export async function getSupportAgents(params: {
  companyId: string;
  status?: string;
  teamId?: string;
}): Promise<SupportAgent[]> {

  return coreService.request<SupportAgent[]>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/agents`,
    params,
  });
}

export async function getAgentById(id: string, companyId: string): Promise<SupportAgent | null> {

  return coreService.request<SupportAgent>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/agents/${id}`,
    params: { companyId },
  });
}

export async function updateAgentStatus(agentId: string, companyId: string, status: string): Promise<SupportAgent> {

  return coreService.request<SupportAgent>({
    method: 'PATCH',
    url: `${API_BASE_URL}/api/support/agents/${agentId}/status`,
    params: { companyId },
    data: { status },
  });
}

export async function getAgentSkillMatrix(companyId: string): Promise<AgentSkillMatrix[]> {

  return coreService.request<AgentSkillMatrix[]>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/agents/skill-matrix`,
    params: { companyId },
  });
}

export async function getTeamPerformance(companyId: string, dateFrom?: Date, dateTo?: Date): Promise<TeamPerformance[]> {

  return coreService.request<TeamPerformance[]>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/team-performance`,
    params: { companyId, dateFrom: dateFrom?.toISOString(), dateTo: dateTo?.toISOString() },
  });
}

export async function getWorkloadDistribution(companyId: string): Promise<WorkloadDistribution[]> {

  return coreService.request<WorkloadDistribution[]>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/workload-distribution`,
    params: { companyId },
  });
}

// ============================================================================
// API Functions - SLA Management
// ============================================================================

export async function getSLAPolicies(companyId: string): Promise<SLAPolicy[]> {

  return coreService.request<SLAPolicy[]>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/sla-policies`,
    params: { companyId },
  });
}

export async function createSLAPolicy(data: Omit<SLAPolicy, 'id' | 'createdAt' | 'updatedAt'>): Promise<SLAPolicy> {

  return coreService.request<SLAPolicy>({
    method: 'POST',
    url: `${API_BASE_URL}/api/support/sla-policies`,
    data,
  });
}

export async function getSLABreaches(params: {
  companyId: string;
  breachType?: string;
  resolved?: boolean;
  dateFrom?: Date;
  dateTo?: Date;
}): Promise<SLABreach[]> {

  return coreService.request<SLABreach[]>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/sla-breaches`,
    params: {
      ...params,
      dateFrom: params.dateFrom?.toISOString(),
      dateTo: params.dateTo?.toISOString(),
    },
  });
}

export async function getSLADashboard(companyId: string): Promise<SLADashboard> {

  return coreService.request<SLADashboard>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/sla-dashboard`,
    params: { companyId },
  });
}

// ============================================================================
// API Functions - IT Assets
// ============================================================================

export async function getITAssets(params: {
  companyId: string;
  assetType?: string;
  status?: string;
  assignedTo?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ assets: ITAsset[]; total: number; page: number; limit: number; totalPages: number }> {

  return coreService.request<{ assets: ITAsset[]; total: number; page: number; limit: number; totalPages: number }>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/it-assets`,
    params,
  });
}

export async function getITAssetById(id: string, companyId: string): Promise<ITAsset | null> {

  return coreService.request<ITAsset>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/it-assets/${id}`,
    params: { companyId },
  });
}

export async function createITAsset(data: Omit<ITAsset, 'id' | 'createdAt' | 'updatedAt' | 'maintenanceRecords' | 'depreciation' | 'relatedTickets'>): Promise<ITAsset> {

  return coreService.request<ITAsset>({
    method: 'POST',
    url: `${API_BASE_URL}/api/support/it-assets`,
    data,
  });
}

export async function updateITAsset(id: string, companyId: string, data: Partial<ITAsset>): Promise<ITAsset> {

  return coreService.request<ITAsset>({
    method: 'PUT',
    url: `${API_BASE_URL}/api/support/it-assets/${id}`,
    params: { companyId },
    data,
  });
}

export async function getSoftwareLicenses(params: {
  companyId: string;
  status?: string;
  licenseType?: string;
  search?: string;
}): Promise<SoftwareLicense[]> {

  return coreService.request<SoftwareLicense[]>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/software-licenses`,
    params,
  });
}

export async function getAssetDepreciation(companyId: string): Promise<AssetDepreciation[]> {

  return coreService.request<AssetDepreciation[]>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/asset-depreciation`,
    params: { companyId },
  });
}

// ============================================================================
// API Functions - Automation
// ============================================================================

export async function getAutomationRules(companyId: string): Promise<SupportAutomationRule[]> {

  return coreService.request<SupportAutomationRule[]>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/automation-rules`,
    params: { companyId },
  });
}

export async function createAutomationRule(data: Omit<SupportAutomationRule, 'id' | 'executionCount' | 'lastExecutedAt' | 'createdAt' | 'updatedAt'>): Promise<SupportAutomationRule> {

  return coreService.request<SupportAutomationRule>({
    method: 'POST',
    url: `${API_BASE_URL}/api/support/automation-rules`,
    data,
  });
}

export async function getEscalationRules(companyId: string): Promise<EscalationRule[]> {

  return coreService.request<EscalationRule[]>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/escalation-rules`,
    params: { companyId },
  });
}

export async function getCannedResponses(companyId: string, category?: string): Promise<CannedResponse[]> {

  return coreService.request<CannedResponse[]>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/canned-responses`,
    params: { companyId, category },
  });
}

// ============================================================================
// API Functions - Problem Management (ITIL)
// ============================================================================

export async function getKnownErrors(companyId: string): Promise<KnownError[]> {

  return coreService.request<KnownError[]>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/known-errors`,
    params: { companyId },
  });
}

export async function getRootCauseAnalyses(companyId: string, problemId?: string): Promise<RootCauseAnalysis[]> {

  return coreService.request<RootCauseAnalysis[]>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/root-cause-analyses`,
    params: { companyId, problemId },
  });
}

// ============================================================================
// API Functions - Omnichannel
// ============================================================================

export async function getOmnichannelConversations(params: {
  companyId: string;
  channel?: string;
  status?: string;
  agentId?: string;
  page?: number;
  limit?: number;
}): Promise<{ conversations: OmnichannelConversation[]; total: number; page: number; limit: number; totalPages: number }> {

  return coreService.request<{ conversations: OmnichannelConversation[]; total: number; page: number; limit: number; totalPages: number }>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/omnichannel/conversations`,
    params,
  });
}

export async function getConversationMessages(conversationId: string, companyId: string): Promise<OmnichannelMessage[]> {

  return coreService.request<OmnichannelMessage[]>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/omnichannel/conversations/${conversationId}/messages`,
    params: { companyId },
  });
}

export async function sendOmnichannelMessage(conversationId: string, companyId: string, data: {
  content: string;
  senderType: string;
  senderId: string;
  senderName: string;
}): Promise<OmnichannelMessage> {

  return coreService.request<OmnichannelMessage>({
    method: 'POST',
    url: `${API_BASE_URL}/api/support/omnichannel/conversations/${conversationId}/messages`,
    params: { companyId },
    data,
  });
}

// ============================================================================
// API Functions - CSAT
// ============================================================================

export async function getCSATSurveys(companyId: string): Promise<CSATSurvey[]> {

  return coreService.request<CSATSurvey[]>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/csat/surveys`,
    params: { companyId },
  });
}

export async function getCSATResponses(params: {
  companyId: string;
  surveyId?: string;
  ticketId?: string;
  dateFrom?: Date;
  dateTo?: Date;
}): Promise<CSATResponse[]> {

  return coreService.request<CSATResponse[]>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/csat/responses`,
    params: {
      ...params,
      dateFrom: params.dateFrom?.toISOString(),
      dateTo: params.dateTo?.toISOString(),
    },
  });
}

export async function getCSATAnalytics(companyId: string, dateFrom?: Date, dateTo?: Date): Promise<CSATAnalytics> {

  return coreService.request<CSATAnalytics>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/csat/analytics`,
    params: { companyId, dateFrom: dateFrom?.toISOString(), dateTo: dateTo?.toISOString() },
  });
}

// ============================================================================
// API Functions - Dashboard & Analytics
// ============================================================================

export async function getSupportDashboard(companyId: string): Promise<SupportDashboard> {

  return coreService.request<SupportDashboard>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/dashboard`,
    params: { companyId },
  });
}

export async function getAnalyticsSnapshot(companyId: string, period: string): Promise<SupportAnalyticsSnapshot | null> {

  return coreService.request<SupportAnalyticsSnapshot>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/analytics/snapshot`,
    params: { companyId, period },
  });
}

// ============================================================================
// API Functions - Settings
// ============================================================================

export async function getSupportSettings(companyId: string): Promise<SupportModuleSettings> {

  return coreService.request<SupportModuleSettings>({
    method: 'GET',
    url: `${API_BASE_URL}/api/support/settings`,
    params: { companyId },
  });
}

export async function updateSupportSettings(companyId: string, data: Partial<SupportModuleSettings>): Promise<SupportModuleSettings> {

  return coreService.request<SupportModuleSettings>({
    method: 'PUT',
    url: `${API_BASE_URL}/api/support/settings`,
    params: { companyId },
    data,
  });
}

// ============================================================================
// Export Service Object
// ============================================================================

export const supportManagementService = {
  // Tickets
  getTickets,
  getTicketById,
  createTicket,
  updateTicket,
  assignTicket,
  addTicketComment,
  getTicketCategories,

  // Agents
  getSupportAgents,
  getAgentById,
  updateAgentStatus,
  getAgentSkillMatrix,
  getTeamPerformance,
  getWorkloadDistribution,

  // SLA
  getSLAPolicies,
  createSLAPolicy,
  getSLABreaches,
  getSLADashboard,

  // IT Assets
  getITAssets,
  getITAssetById,
  createITAsset,
  updateITAsset,
  getSoftwareLicenses,
  getAssetDepreciation,

  // Automation
  getAutomationRules,
  createAutomationRule,
  getEscalationRules,
  getCannedResponses,

  // Problem Management
  getKnownErrors,
  getRootCauseAnalyses,

  // Omnichannel
  getOmnichannelConversations,
  getConversationMessages,
  sendOmnichannelMessage,

  // CSAT
  getCSATSurveys,
  getCSATResponses,
  getCSATAnalytics,

  // Dashboard & Analytics
  getSupportDashboard,
  getAnalyticsSnapshot,

  // Settings
  getSupportSettings,
  updateSupportSettings,
};

export default supportManagementService;
