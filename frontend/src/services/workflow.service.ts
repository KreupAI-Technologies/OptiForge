import { sessionFetch } from '@/lib/session';
import { apiClient } from './api/client';

// ============================================================================
// Types & Interfaces
// ============================================================================

export enum WorkflowStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ARCHIVED = 'archived',
}

export enum InstanceStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  ON_HOLD = 'on_hold',
  FAILED = 'failed',
}

export enum StepType {
  APPROVAL = 'approval',
  TASK = 'task',
  NOTIFICATION = 'notification',
  CONDITION = 'condition',
  PARALLEL = 'parallel',
  SUBPROCESS = 'subprocess',
}

export interface WorkflowStepAssignee {
  type?: string;
  id: string;
  name?: string;
}

export interface WorkflowStep {
  id: string;
  name: string;
  type: StepType;
  description?: string;
  order?: number;
  assigneeType: 'user' | 'role' | 'department' | 'dynamic';
  assigneeId?: string;
  assigneeName?: string;
  assignees?: WorkflowStepAssignee[];
  dueInDays?: number;
  escalationDays?: number;
  escalateTo?: string;
  actions: string[];
  nextSteps: {
    action: string;
    targetStepId: string;
  }[];
  conditions?: {
    field: string;
    operator: string;
    value: any;
  }[];
  metadata?: Record<string, any>;
}

export interface WorkflowTemplate {
  id: string;
  code: string;
  name: string;
  description: string;
  category: string;
  version: number;
  status: WorkflowStatus;
  steps: WorkflowStep[];
  triggerType: 'manual' | 'automatic' | 'scheduled';
  triggerConditions?: Record<string, any>;
  entityType?: string;
  notificationSettings?: {
    onStart: boolean;
    onComplete: boolean;
    onStepComplete: boolean;
    reminderDays?: number[];
  };
  slaSettings?: {
    warningDays: number;
    criticalDays: number;
    maxDays: number;
  };
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  instanceCount: number;
}

export interface WorkflowInstance {
  id: string;
  templateId: string;
  templateName: string;
  templateCode: string;
  entityType: string;
  entityId: string;
  entityName: string;
  status: InstanceStatus;
  currentStepId: string;
  currentStepName: string;
  initiatedBy: string;
  initiatorName: string;
  startedAt: Date;
  completedAt?: Date;
  dueDate?: Date;
  priority: 'low' | 'medium' | 'high' | 'critical';
  progress: number;
  stepHistory: {
    stepId: string;
    stepName: string;
    action: string;
    performedBy: string;
    performedByName: string;
    performedAt: Date;
    comments?: string;
  }[];
  metadata?: Record<string, any>;
}

export interface CreateWorkflowStepDto {
  id?: string;
  name: string;
  type: StepType | string;
  description?: string;
  order?: number;
  assigneeType?: 'user' | 'role' | 'department' | 'dynamic' | 'position' | string;
  assigneeId?: string;
  assigneeName?: string;
  assignees?: Array<{ type?: string; id: string; name?: string }>;
  dueInDays?: number;
  escalationDays?: number;
  escalateTo?: string;
  actions?: string[];
  nextSteps?: {
    action: string;
    targetStepId: string;
  }[];
  conditions?: any;
  metadata?: Record<string, any>;
}

export interface CreateTemplateDto {
  code?: string;
  name: string;
  description?: string;
  category?: string;
  status?: WorkflowStatus;
  steps?: Array<CreateWorkflowStepDto | Record<string, any>>;
  triggerType?: 'manual' | 'automatic' | 'scheduled';
  triggerConditions?: Record<string, any>;
  entityType?: string;
  notificationSettings?: WorkflowTemplate['notificationSettings'];
  slaSettings?: Partial<WorkflowTemplate['slaSettings']>;
}

export interface InstanceFilters {
  status?: InstanceStatus;
  templateId?: string;
  entityType?: string;
  initiatedBy?: string;
  priority?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
}

export interface WorkflowStatistics {
  totalTemplates: number;
  activeTemplates: number;
  totalInstances: number;
  pendingInstances: number;
  completedInstances: number;
  instancesByStatus: Record<string, number>;
  avgCompletionDays: number;
}

// ---------------------------------------------------------------------------
// Order Tracking detail (live) — matches the OrderTracking ORM entity shape
// Backend controller: @Controller('api/workflow/order-tracking') @Get(':orderId')
// ---------------------------------------------------------------------------

export interface OrderTrackingEventInfo {
  status: string;
  timestamp: string;
  description: string;
  userId?: string;
  metadata?: Record<string, any>;
}

export interface OrderTrackingWorkOrderInfo {
  workOrderId?: string;
  workOrderNumber: string;
  itemName: string;
  quantity: number;
  status: string;
  plannedStartDate?: string;
  plannedEndDate?: string;
  actualStartDate?: string;
  actualEndDate?: string;
}

export interface OrderTrackingDetail {
  id: string;
  orderId: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  status: string;
  totalAmount: number;
  itemCount: number;
  expectedDeliveryDate?: string;
  actualDeliveryDate?: string;
  completedDate?: string;
  events: OrderTrackingEventInfo[];
  workOrders: OrderTrackingWorkOrderInfo[];
  shipments?: any[];
  invoices?: any[];
  payments?: any[];
  metadata?: Record<string, any>;
  createdAt?: string;
  updatedAt?: string;
}

// ============================================================================
// Service Class
// ============================================================================

export class WorkflowService {
  private static async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const response = await apiClient.request<T>({
      url: endpoint,
      method: options?.method || 'GET',
      data: options?.body ? JSON.parse(options.body as string) : undefined,
      headers: options?.headers as any,
    });

    return response.data;
  }

  // -------------------------------------------------------------------------
  // Template Methods
  // -------------------------------------------------------------------------

  /**
   * Get all workflow templates
   */
  static async getAllWorkflowTemplates(): Promise<WorkflowTemplate[]> {
    return this.request<WorkflowTemplate[]>('/api/workflow/templates');
  }

  /**
   * Get a single workflow template by ID
   */
  static async getTemplateById(id: string): Promise<WorkflowTemplate> {
    return this.request<WorkflowTemplate>(`/api/workflow/templates/${id}`);
  }

  /**
   * Create a new workflow template
   */
  static async createTemplate(data: CreateTemplateDto): Promise<WorkflowTemplate> {
    return this.request<WorkflowTemplate>('/api/workflow/templates', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  /**
   * Update a workflow template
   */
  static async updateTemplate(id: string, data: Partial<CreateTemplateDto>): Promise<WorkflowTemplate> {
    return this.request<WorkflowTemplate>(`/api/workflow/templates/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  /**
   * Delete a workflow template
   */
  static async deleteTemplate(id: string): Promise<void> {
    await this.request<void>(`/api/workflow/templates/${id}`, {
      method: 'DELETE',
    });
  }

  /**
   * Create a new workflow template (alias for createTemplate)
   */
  static async createWorkflowTemplate(data: Partial<CreateTemplateDto>): Promise<WorkflowTemplate> {
    return this.createTemplate(data as CreateTemplateDto);
  }

  /**
   * Import a workflow template from a parsed JSON definition.
   * Persists via the backend import endpoint (POST /api/workflow/templates/import),
   * which strips any incoming id/timestamps and creates a fresh record.
   */
  static async importTemplate(definition: Record<string, any>): Promise<WorkflowTemplate> {
    return this.request<WorkflowTemplate>('/api/workflow/templates/import', {
      method: 'POST',
      body: JSON.stringify(definition),
    });
  }

  /**
   * Update a workflow template (alias for updateTemplate)
   */
  static async updateWorkflowTemplate(id: string, data: Partial<CreateTemplateDto>): Promise<WorkflowTemplate> {
    return this.updateTemplate(id, data);
  }

  /**
   * Instantiate a workflow from a template
   */
  static async instantiateTemplate(
    id: string,
    entityData?: { entityId: string; entityName: string; metadata?: Record<string, any> }
  ): Promise<WorkflowInstance> {
    return this.request<WorkflowInstance>(`/api/workflow/templates/${id}/instantiate`, {
      method: 'POST',
      body: JSON.stringify(entityData),
    });
  }

  /**
   * Template and instance counts for the workflow dashboards, read from the
   * templates list and the workflow repository's instances.
   */
  static async getWorkflowStatistics(): Promise<WorkflowStatistics> {
    const [templates, instances] = await Promise.all([
      this.getAllWorkflowTemplates(),
      this.request<Array<{ status: string; startedAt?: string | null; completedAt?: string | null }>>(
        '/workflow-repository/instances',
      ),
    ]);
    const rows = Array.isArray(instances) ? instances : [];
    const instancesByStatus: Record<string, number> = {};
    for (const i of rows) instancesByStatus[i.status] = (instancesByStatus[i.status] || 0) + 1;

    const durations = rows
      .filter((i) => i.status === 'completed' && i.startedAt && i.completedAt)
      .map((i) => (new Date(i.completedAt!).getTime() - new Date(i.startedAt!).getTime()) / 86_400_000);
    const avgCompletionDays = durations.length
      ? Math.round((durations.reduce((a, d) => a + d, 0) / durations.length) * 10) / 10
      : 0;

    const list = Array.isArray(templates) ? templates : [];
    return {
      totalTemplates: list.length,
      activeTemplates: list.filter((t) => t.status === WorkflowStatus.ACTIVE).length,
      totalInstances: rows.length,
      pendingInstances:
        (instancesByStatus.pending || 0) + (instancesByStatus.running || 0) + (instancesByStatus.paused || 0),
      completedInstances: instancesByStatus.completed || 0,
      instancesByStatus,
      avgCompletionDays,
    };
  }

  // -------------------------------------------------------------------------
  // Order Tracking (live) — GET /api/workflow/order-tracking
  // -------------------------------------------------------------------------

  /**
   * Get order-tracking rows (raw ORM shape). Optionally filter by status.
   * Backend controller: @Controller('api/workflow/order-tracking') @Get()
   */
  static async getOrderTracking(status?: string): Promise<any[]> {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    const data = await this.request<any>(`/api/workflow/order-tracking${query}`);
    return Array.isArray(data) ? data : [];
  }

  // -------------------------------------------------------------------------
  // Task Inbox (live) — GET /api/workflow/tasks/inbox/:userId
  // -------------------------------------------------------------------------

  /**
   * Get a user's task inbox (raw ORM shape). Backend wraps rows in
   * { success, data }, so this unwraps to the array.
   * Backend controller: @Controller('api/workflow/tasks') @Get('inbox/:userId')
   */
  static async getTaskInbox(userId: string): Promise<any[]> {
    const res = await this.request<any>(
      `/api/workflow/tasks/inbox/${encodeURIComponent(userId)}`
    );
    if (Array.isArray(res)) return res;
    if (res && Array.isArray(res.data)) return res.data;
    return [];
  }

  /**
   * Get a user's task counts.
   * Backend controller: @Controller('api/workflow/tasks') @Get('counts/:userId')
   */
  static async getTaskCounts(userId: string): Promise<Record<string, number>> {
    const res = await this.request<any>(
      `/api/workflow/tasks/counts/${encodeURIComponent(userId)}`
    );
    const raw = res && res.data ? res.data : res;
    return (raw as Record<string, number>) ?? {};
  }

  // -------------------------------------------------------------------------
  // Order Tracking detail (live) — GET /api/workflow/order-tracking/:orderId
  // -------------------------------------------------------------------------

  /**
   * Get a single order-tracking record by its orderId (the [id] route param).
   * The backend controller returns the OrderTracking entity directly (not
   * wrapped in { success, data }), so this fetches raw and returns the object.
   * Backend controller: @Controller('api/workflow/order-tracking') @Get(':orderId')
   */
  static async getOrderTrackingById(orderId: string): Promise<OrderTrackingDetail> {
    const base =
      process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
    const response = await sessionFetch(
      `${base}/api/workflow/order-tracking/${encodeURIComponent(orderId)}`,
      {
        method: 'GET',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      }
    );
    if (!response.ok) {
      let message = response.statusText || `HTTP ${response.status}`;
      try {
        const body = await response.json();
        if (body?.message) {
          message = Array.isArray(body.message) ? body.message.join('; ') : body.message;
        }
      } catch {
        // keep fallback
      }
      throw new Error(message);
    }
    const body = await response.json();
    // Tolerate both the raw entity and a { data } envelope.
    return (body && body.data ? body.data : body) as OrderTrackingDetail;
  }
}

// Export singleton instance
export const workflowService = WorkflowService;
