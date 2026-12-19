import { apiClient } from '../api/client';

// ==================== TypeScript Interfaces ====================

export type DigitalTwinType = 'machine' | 'production_line' | 'work_center' | 'factory';
export type TwinStatus = 'connected' | 'disconnected' | 'syncing' | 'error';
export type HealthStatus = 'healthy' | 'warning' | 'critical' | 'unknown';

export interface DigitalTwin {
  id: string;
  companyId: string;
  code: string;
  name: string;
  description?: string;
  twinType: DigitalTwinType;
  status: TwinStatus;
  physicalAssetId: string;
  physicalAssetName: string;
  lastSyncAt?: string;
  syncIntervalSeconds: number;
  currentState?: {
    operationalStatus: string;
    temperature: number;
    vibration: number;
    powerConsumption: number;
    cycleTime: number;
    outputRate: number;
    errorCodes: string[];
    alerts: string[];
    lastUpdate: string;
  };
  sensors?: {
    sensorId: string;
    sensorType: string;
    name: string;
    unit: string;
    currentValue: number;
    minThreshold: number;
    maxThreshold: number;
    isActive: boolean;
  }[];
  performanceMetrics?: {
    oee: number;
    availability: number;
    performance: number;
    quality: number;
    mtbf: number;
    mttr: number;
    utilizationRate: number;
  };
  predictiveInsights?: {
    type: string;
    prediction: string;
    probability: number;
    recommendedAction: string;
    estimatedImpact: string;
    generatedAt: string;
  }[];
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EquipmentHealth {
  id: string;
  companyId: string;
  equipmentId: string;
  equipmentCode: string;
  equipmentName: string;
  healthScore: number;
  healthStatus: HealthStatus;
  assessmentDate: string;
  healthIndicators: {
    indicator: string;
    value: number;
    unit: string;
    status: HealthStatus;
    weight: number;
    trend: 'improving' | 'stable' | 'declining';
  }[];
  predictedFailureDate?: string;
  remainingUsefulLife?: number;
  maintenanceRecommendations?: {
    recommendation: string;
    priority: 'high' | 'medium' | 'low';
    estimatedCost: number;
    estimatedDowntime: number;
  }[];
  historicalScores: {
    date: string;
    score: number;
  }[];
  createdAt: string;
  updatedAt: string;
}

export interface AIInsight {
  id: string;
  companyId: string;
  insightType: 'prediction' | 'anomaly' | 'recommendation' | 'optimization';
  category: 'quality' | 'maintenance' | 'efficiency' | 'cost' | 'safety';
  title: string;
  description: string;
  confidence: number;
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  status: 'new' | 'acknowledged' | 'in_progress' | 'resolved' | 'dismissed';
  relatedEntityType?: string;
  relatedEntityId?: string;
  relatedEntityName?: string;
  impactMetrics?: {
    metric: string;
    currentValue: number;
    predictedValue: number;
    improvement: number;
    unit: string;
  }[];
  suggestedActions?: {
    action: string;
    priority: number;
    estimatedBenefit: string;
    complexity: 'low' | 'medium' | 'high';
  }[];
  validUntil?: string;
  generatedAt: string;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  createdAt: string;
}

// ==================== Service Class ====================

class ProductionIndustry40Service {
  private baseUrl = '/production';

  // Digital Twins
  async findAllDigitalTwins(filters?: { twinType?: DigitalTwinType; status?: TwinStatus }): Promise<DigitalTwin[]> {
    const params = new URLSearchParams();
    if (filters?.twinType) params.append('twinType', filters.twinType);
    if (filters?.status) params.append('status', filters.status);
    const response = await apiClient.get<DigitalTwin[]>(`${this.baseUrl}/digital-twins?${params.toString()}`);
    return response.data;
  }

  async findDigitalTwinById(id: string): Promise<DigitalTwin> {
    const response = await apiClient.get<DigitalTwin>(`${this.baseUrl}/digital-twins/${id}`);
    return response.data;
  }

  async syncDigitalTwin(id: string): Promise<DigitalTwin> {
    const response = await apiClient.post<DigitalTwin>(`${this.baseUrl}/digital-twins/${id}/sync`, {});
    return response.data;
  }

  // Equipment Health
  async findAllEquipmentHealth(filters?: { healthStatus?: HealthStatus }): Promise<EquipmentHealth[]> {
    const params = new URLSearchParams();
    if (filters?.healthStatus) params.append('healthStatus', filters.healthStatus);
    const response = await apiClient.get<EquipmentHealth[]>(`${this.baseUrl}/equipment-health?${params.toString()}`);
    return response.data;
  }

  async getEquipmentHealthById(equipmentId: string): Promise<EquipmentHealth> {
    const response = await apiClient.get<EquipmentHealth>(`${this.baseUrl}/equipment-health/${equipmentId}`);
    return response.data;
  }

  async getHealthTrend(equipmentId: string, days: number = 30): Promise<{ date: string; score: number }[]> {
    const response = await apiClient.get<{ date: string; score: number }[]>(
      `${this.baseUrl}/equipment-health/${equipmentId}/trend?days=${days}`
    );
    return response.data;
  }

  // AI Insights
  async findAllAIInsights(filters?: {
    insightType?: string;
    category?: string;
    status?: string;
    severity?: string;
  }): Promise<AIInsight[]> {
    const params = new URLSearchParams();
    if (filters?.insightType) params.append('insightType', filters.insightType);
    if (filters?.category) params.append('category', filters.category);
    if (filters?.status) params.append('status', filters.status);
    if (filters?.severity) params.append('severity', filters.severity);
    const response = await apiClient.get<AIInsight[]>(`${this.baseUrl}/ai-insights?${params.toString()}`);
    return response.data;
  }

  async acknowledgeInsight(id: string, acknowledgedBy: string): Promise<AIInsight> {
    const response = await apiClient.post<AIInsight>(`${this.baseUrl}/ai-insights/${id}/acknowledge`, { acknowledgedBy });
    return response.data;
  }

  async getInsightsDashboard(): Promise<{
    totalInsights: number;
    byStatus: Record<string, number>;
    bySeverity: Record<string, number>;
    byCategory: Record<string, number>;
    recentInsights: AIInsight[];
  }> {
    const response = await apiClient.get<{
      totalInsights: number;
      byStatus: Record<string, number>;
      bySeverity: Record<string, number>;
      byCategory: Record<string, number>;
      recentInsights: AIInsight[];
    }>(`${this.baseUrl}/ai-insights/dashboard`);
    return response.data;
  }
}

export const productionIndustry40Service = new ProductionIndustry40Service();
