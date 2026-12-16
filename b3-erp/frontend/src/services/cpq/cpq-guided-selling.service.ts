import { apiClient, apiError } from './http';

const wrap = <T>(p: Promise<{ data: T }>, msg: string): Promise<T> =>
  p.then((r) => r.data).catch((e) => {
    throw apiError(e, msg);
  });

const G = '/cpq/guided-selling';

/** CRUD adapter for one guided-selling resource. */
function crud<T>(path: string, label: string) {
  return {
    list: () => wrap<T[]>(apiClient.get(`${G}/${path}`), `Could not load ${label}s`),
    create: (data: Partial<T>) => wrap<T>(apiClient.post(`${G}/${path}`, data), `Could not create the ${label}`),
    update: (id: string, data: Partial<T>) => wrap<T>(apiClient.patch(`${G}/${path}/${id}`, data), `Could not update the ${label}`),
    remove: (id: string) => wrap<void>(apiClient.delete(`${G}/${path}/${id}`), `Could not delete the ${label}`),
  };
}

export const guidedSellingCrud = {
  playbooks: crud<SalesPlaybook>('playbooks', 'playbook'),
  recommendationRules: crud<RecommendationRule>('recommendations', 'recommendation rule'),
  questionnaires: crud<SalesQuestionnaire>('questionnaires', 'questionnaire'),
  recordPlaybookUsage: (id: string) => wrap<void>(apiClient.post(`${G}/playbooks/${id}/usage`, {}), 'Could not record the playbook use'),
  productRecommendations: (productId: string) =>
    wrap<ProductRecommendation[]>(apiClient.get(`${G}/recommendations/products/${productId}`), 'Could not load recommendations'),
  submitResponse: (data: Partial<QuestionnaireResponse>) =>
    wrap<QuestionnaireResponse>(apiClient.post(`${G}/questionnaires/responses`, data), 'Could not save the answers'),
  responses: (questionnaireId: string) =>
    wrap<QuestionnaireResponse[]>(apiClient.get(`${G}/questionnaires/${questionnaireId}/responses`), 'Could not load responses'),
};

// ==================== TypeScript Interfaces ====================

// Types mirror backend entities/guided-selling.entity.ts.

export interface PlaybookStage {
  stageNumber: number;
  stageName: string;
  description: string;
  objectives: string[];
  activities?: { activity: string; description: string; isRequired: boolean; resources: string[] }[];
  exitCriteria: string[];
  suggestedContent: string[];
}

export interface SalesPlaybook {
  id: string;
  companyId: string;
  name: string;
  description?: string | null;
  industry?: string | null;
  customerSegment?: string | null;
  productCategory?: string | null;
  stages: PlaybookStage[] | null;
  usageCount: number;
  successRate?: number | null;
  isActive: boolean;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecommendedProduct {
  productId: string;
  productName: string;
  reason: string;
  priority: number;
  discountOffer?: number;
}

export interface RecommendationRule {
  id: string;
  companyId: string;
  name: string;
  description?: string | null;
  recommendationType: 'cross_sell' | 'up_sell' | 'frequently_bought' | 'similar_products' | 'custom';
  sourceProductId?: string | null;
  sourceProductCategory?: string | null;
  recommendedProducts: RecommendedProduct[];
  conditions?: { field: string; operator: string; value: unknown }[] | null;
  minConfidenceScore?: number | null;
  priority: number;
  isActive: boolean;
  impressionCount: number;
  clickCount: number;
  conversionCount: number;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface QuestionnaireQuestion {
  questionId: string;
  questionText: string;
  questionType: 'single_choice' | 'multiple_choice' | 'text' | 'number' | 'scale';
  options?: { value: string; label: string; productRecommendations?: string[]; score?: number }[];
  isRequired: boolean;
  order: number;
  helpText?: string;
}

export interface SalesQuestionnaire {
  id: string;
  companyId: string;
  name: string;
  description?: string | null;
  industry?: string | null;
  productCategory?: string | null;
  questions: QuestionnaireQuestion[];
  isActive: boolean;
  completionCount: number;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface QuestionnaireResponse {
  id: string;
  companyId: string;
  questionnaireId: string;
  customerId?: string | null;
  opportunityId?: string | null;
  quoteId?: string | null;
  responses: { questionId: string; questionText: string; answer: unknown }[];
  totalScore?: number | null;
  recommendedProducts?: { productId: string; productName: string; confidenceScore: number }[] | null;
  completedBy?: string | null;
  createdAt: string;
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
