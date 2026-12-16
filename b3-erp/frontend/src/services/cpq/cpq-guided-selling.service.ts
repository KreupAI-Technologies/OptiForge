import { apiClient } from '../api/client';

// ==================== TypeScript Interfaces ====================

export interface SalesPlaybook {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  industry?: string;
  customerSegment?: string;
  stages: {
    stageNumber: number;
    stageName: string;
    objectives: string[];
    keyQuestions: string[];
    recommendedProducts?: string[];
    talkingPoints?: string[];
    objectionHandling?: { objection: string; response: string }[];
  }[];
  attachments?: { name: string; url: string; type: string }[];
  usageCount: number;
  successRate?: number;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecommendationRule {
  id: string;
  companyId: string;
  ruleName: string;
  recommendationType: 'cross_sell' | 'up_sell' | 'bundle' | 'alternative';
  sourceProductId: string;
  sourceProductName?: string;
  targetProductIds: string[];
  targetProductNames?: string[];
  conditions?: { field: string; operator: string; value: unknown }[];
  priority: number;
  discountOffer?: number;
  reason: string;
  effectivenessScore?: number;
  isActive: boolean;
}

export interface SalesQuestionnaire {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  industry?: string;
  productCategory?: string;
  questions: {
    questionId: string;
    questionText: string;
    questionType: 'single_choice' | 'multiple_choice' | 'scale' | 'text' | 'number';
    options?: { value: string; label: string; score?: number }[];
    isRequired: boolean;
    displayOrder: number;
    logic?: { dependsOn: string; showWhen: string };
  }[];
  scoringLogic?: Record<string, unknown>;
  productMapping?: { scoreRange: { min: number; max: number }; productIds: string[] }[];
  isActive: boolean;
  createdAt: string;
}

export interface QuestionnaireResponse {
  id: string;
  companyId: string;
  questionnaireId: string;
  questionnaireName?: string;
  customerId?: string;
  opportunityId?: string;
  responses: { questionId: string; answer: unknown }[];
  totalScore?: number;
  recommendedProducts?: string[];
  completedAt: string;
  salesRepId: string;
}

export interface ProductRecommendation {
  productId: string;
  productName: string;
  reason: string;
  priority: number;
  discountOffer?: number;
  recommendationType: 'cross_sell' | 'up_sell' | 'bundle' | 'alternative';
}

export interface RecommendationMetrics {
  totalImpressions: number;
  totalClicks: number;
  totalConversions: number;
  clickThroughRate: number;
  conversionRate: number;
  totalRevenue: number;
}

// ==================== Service Class ====================

class CPQGuidedSellingService {
  private baseUrl = '/cpq/guided-selling';

  // Playbooks
  async findAllPlaybooks(filters?: {
    industry?: string;
    customerSegment?: string;
    isActive?: boolean;
  }): Promise<SalesPlaybook[]> {
    const params = new URLSearchParams();
    if (filters?.industry) params.append('industry', filters.industry);
    if (filters?.customerSegment) params.append('customerSegment', filters.customerSegment);
    if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));
    const response = await apiClient.get<SalesPlaybook[]>(`${this.baseUrl}/playbooks?${params.toString()}`);
    return response.data;
  }

  async findPlaybookById(id: string): Promise<SalesPlaybook> {
    const response = await apiClient.get<SalesPlaybook>(`${this.baseUrl}/playbooks/${id}`);
    return response.data;
  }

  async createPlaybook(data: Partial<SalesPlaybook>): Promise<SalesPlaybook> {
    const response = await apiClient.post<SalesPlaybook>(`${this.baseUrl}/playbooks`, data);
    return response.data;
  }

  async updatePlaybook(id: string, data: Partial<SalesPlaybook>): Promise<SalesPlaybook> {
    const response = await apiClient.patch<SalesPlaybook>(`${this.baseUrl}/playbooks/${id}`, data);
    return response.data;
  }

  async recordPlaybookUsage(id: string): Promise<void> {
    await apiClient.post(`${this.baseUrl}/playbooks/${id}/usage`, {});
  }

  // Recommendations
  async findAllRecommendationRules(filters?: {
    recommendationType?: string;
    sourceProductId?: string;
    isActive?: boolean;
  }): Promise<RecommendationRule[]> {
    const params = new URLSearchParams();
    if (filters?.recommendationType) params.append('recommendationType', filters.recommendationType);
    if (filters?.sourceProductId) params.append('sourceProductId', filters.sourceProductId);
    if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));
    const response = await apiClient.get<RecommendationRule[]>(`${this.baseUrl}/recommendations?${params.toString()}`);
    return response.data;
  }

  async getProductRecommendations(
    productId: string,
    recommendationType?: 'cross_sell' | 'up_sell'
  ): Promise<ProductRecommendation[]> {
    const params = new URLSearchParams();
    if (recommendationType) params.append('type', recommendationType);
    const response = await apiClient.get<ProductRecommendation[]>(
      `${this.baseUrl}/recommendations/products/${productId}?${params.toString()}`
    );
    return response.data;
  }

  async createRecommendationRule(data: Partial<RecommendationRule>): Promise<RecommendationRule> {
    const response = await apiClient.post<RecommendationRule>(`${this.baseUrl}/recommendations`, data);
    return response.data;
  }

  // Questionnaires
  async findAllQuestionnaires(filters?: {
    industry?: string;
    productCategory?: string;
    isActive?: boolean;
  }): Promise<SalesQuestionnaire[]> {
    const params = new URLSearchParams();
    if (filters?.industry) params.append('industry', filters.industry);
    if (filters?.productCategory) params.append('productCategory', filters.productCategory);
    if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));
    const response = await apiClient.get<SalesQuestionnaire[]>(`${this.baseUrl}/questionnaires?${params.toString()}`);
    return response.data;
  }

  async findQuestionnaireById(id: string): Promise<SalesQuestionnaire> {
    const response = await apiClient.get<SalesQuestionnaire>(`${this.baseUrl}/questionnaires/${id}`);
    return response.data;
  }

  async createQuestionnaire(data: Partial<SalesQuestionnaire>): Promise<SalesQuestionnaire> {
    const response = await apiClient.post<SalesQuestionnaire>(`${this.baseUrl}/questionnaires`, data);
    return response.data;
  }

  async updateQuestionnaire(id: string, data: Partial<SalesQuestionnaire>): Promise<SalesQuestionnaire> {
    const response = await apiClient.patch<SalesQuestionnaire>(`${this.baseUrl}/questionnaires/${id}`, data);
    return response.data;
  }

  async submitQuestionnaireResponse(data: Partial<QuestionnaireResponse>): Promise<QuestionnaireResponse> {
    const response = await apiClient.post<QuestionnaireResponse>(`${this.baseUrl}/questionnaires/responses`, data);
    return response.data;
  }

  // Metrics
  async getRecommendationMetrics(filters?: {
    recommendationType?: 'cross_sell' | 'up_sell';
    fromDate?: Date;
    toDate?: Date;
  }): Promise<RecommendationMetrics> {
    const params = new URLSearchParams();
    if (filters?.recommendationType) params.append('recommendationType', filters.recommendationType);
    if (filters?.fromDate) params.append('fromDate', filters.fromDate.toISOString());
    if (filters?.toDate) params.append('toDate', filters.toDate.toISOString());
    const response = await apiClient.get<RecommendationMetrics>(`${this.baseUrl}/metrics?${params.toString()}`);
    return response.data;
  }
}

export const cpqGuidedSellingService = new CPQGuidedSellingService();
