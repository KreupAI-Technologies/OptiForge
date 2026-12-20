import { apiClient } from './api/client';

// ==================== TypeScript Interfaces ====================

export type WinLossStatus = 'Won' | 'Lost' | 'Pending' | 'No Bid' | 'Withdrawn';
export type RiskLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export interface OutcomeInput {
  status: Exclude<WinLossStatus, 'Pending'>;
  reason?: string;
  competitorName?: string;
  competitorPrice?: number;
  actualAmount?: number;
  decisionDate?: string;
}

export interface WinLossRecord {
  id: string;
  companyId: string;
  estimateId: string;
  estimateNumber: string;
  projectName: string;
  customerId?: string;
  customerName?: string;
  status: WinLossStatus;
  currency: string;
  estimatedAmount: number;
  actualAmount?: number;
  competitorPrice?: number;
  competitorName?: string;
  priceVariancePercentage?: number;
  submissionDate: string;
  decisionDate?: string;
  winLossReason?: string;
  createdBy?: string;
  estimatorId?: string;
  estimatorName?: string;
  createdAt: string;
}

export interface WinLossAnalysis {
  totalEstimates: number;
  won: number;
  lost: number;
  pending: number;
  winRate: number;
  totalEstimatedValue: number;
  totalWonValue: number;
  averageWinAmount: number;
  averageLossAmount: number;
  byReason: { reason: string; count: number }[];
  byCustomer: { customerName: string; won: number; lost: number; winRate: number }[];
  byEstimator: { estimatorName: string; won: number; lost: number; winRate: number }[];
  trend: { month: string; won: number; lost: number; winRate: number }[];
}

export interface AccuracyAnalysis {
  averageAccuracy: number;
  averageMaterialVariance: number;
  averageLaborVariance: number;
  averageOverheadVariance: number;
  averageTotalVariance: number;
  byCategory: { category: string; averageVariance: number; count: number }[];
  byEstimator: { estimatorName: string; averageAccuracy: number; count: number }[];
  trend: { month: string; averageAccuracy: number; count: number }[];
}

export interface RiskAnalysis {
  id: string;
  companyId: string;
  estimateId: string;
  estimateNumber: string;
  projectName: string;
  overallRiskLevel: RiskLevel;
  overallRiskScore: number;
  risks: {
    riskId: string;
    category: 'Technical' | 'Financial' | 'Schedule' | 'Resource' | 'External' | 'Other';
    description: string;
    probability: 'Low' | 'Medium' | 'High';
    impact: 'Low' | 'Medium' | 'High';
    riskScore: number;
    mitigationStrategy: string;
    mitigationCost: number;
    residualRisk: 'Low' | 'Medium' | 'High';
    owner: string;
    status: 'Identified' | 'Mitigated' | 'Accepted' | 'Closed';
  }[];
  totalMitigationCost: number;
  recommendedContingency: number;
  recommendedContingencyPercentage: number;
  whatIfScenarios?: {
    scenarioId: string;
    scenarioName: string;
    description: string;
    assumptions: { variable: string; value: number }[];
    resultingTotal: number;
    varianceFromBase: number;
    variancePercentage: number;
  }[];
  createdAt: string;
}

export interface EstimatorPerformance {
  id: string;
  companyId: string;
  estimatorId: string;
  estimatorName: string;
  year: number;
  month: number;
  totalEstimates: number;
  wonEstimates: number;
  lostEstimates: number;
  winRate: number;
  totalEstimatedValue: number;
  totalWonValue: number;
  averageAccuracy: number;
  averageMargin: number;
  averageTurnaroundDays: number;
}

export interface CategoryPerformance {
  category: string;
  totalEstimates: number;
  winRate: number;
  avgValue: number;
  accuracy: number;
}

export interface HistoricalBenchmark {
  id: string;
  companyId: string;
  category: string;
  subCategory?: string;
  metricName: string;
  unit: string;
  currency: string;
  averageValue: number;
  minValue: number;
  maxValue: number;
  medianValue: number;
  standardDeviation?: number;
  sampleSize: number;
  periodStart: string;
  periodEnd: string;
}

// ==================== Service Class ====================

class EstimationAnalyticsService {
  private baseUrl = '/estimation/analytics';

  // Win/Loss: the customer's decision on an approved estimate
  async getOutcome(estimateId: string): Promise<WinLossRecord | null> {
    const response = await apiClient.get<WinLossRecord | null>(`${this.baseUrl}/outcomes/${estimateId}`);
    return response.data || null;
  }

  async recordOutcome(estimateId: string, input: OutcomeInput): Promise<WinLossRecord> {
    const response = await apiClient.post<WinLossRecord>(`${this.baseUrl}/outcomes/${estimateId}`, input);
    return response.data;
  }

  async getWinLossAnalysis(
    companyId: string,
    fromDate: string,
    toDate: string
  ): Promise<WinLossAnalysis> {
    const response = await apiClient.get<WinLossAnalysis>(
      `${this.baseUrl}/win-loss/analysis?fromDate=${fromDate}&toDate=${toDate}`
    );
    return response.data;
  }

  // Accuracy Analysis
  async getAccuracyAnalysis(
    companyId: string,
    fromDate: string,
    toDate: string
  ): Promise<AccuracyAnalysis> {
    const response = await apiClient.get<AccuracyAnalysis>(
      `${this.baseUrl}/accuracy/analysis?fromDate=${fromDate}&toDate=${toDate}`
    );
    return response.data;
  }

  // Risk Analysis
  async createRiskAnalysis(
    companyId: string,
    data: Partial<RiskAnalysis>
  ): Promise<RiskAnalysis> {
    const response = await apiClient.post<RiskAnalysis>(`${this.baseUrl}/risk`, data);
    return response.data;
  }

  async findRiskAnalysisByEstimate(
    companyId: string,
    estimateId: string
  ): Promise<RiskAnalysis | null> {
    const response = await apiClient.get<RiskAnalysis>(
      `${this.baseUrl}/risk/by-estimate/${estimateId}`
    );
    return response.data;
  }

  async updateRiskAnalysis(
    companyId: string,
    id: string,
    data: Partial<RiskAnalysis>
  ): Promise<RiskAnalysis> {
    const response = await apiClient.patch<RiskAnalysis>(`${this.baseUrl}/risk/${id}`, data);
    return response.data;
  }

  // Estimator Performance
  async getEstimatorPerformance(
    companyId: string,
    estimatorId: string,
    year: number
  ): Promise<EstimatorPerformance[]> {
    const response = await apiClient.get<EstimatorPerformance[]>(
      `${this.baseUrl}/performance/estimator/${estimatorId}?year=${year}`
    );
    return response.data;
  }

  async getAllEstimatorsPerformance(
    companyId: string,
    year: number,
    month: number
  ): Promise<EstimatorPerformance[]> {
    const response = await apiClient.get<EstimatorPerformance[]>(
      `${this.baseUrl}/performance/all?year=${year}&month=${month}`
    );
    return response.data;
  }

  // Category Performance — real aggregation of estimates by category.
  // No mock fallback: on error, surface an empty list so the page shows its
  // empty-state rather than fabricated rows.
  async getCategoryPerformance(): Promise<CategoryPerformance[]> {
    try {
      const response = await apiClient.get<CategoryPerformance[]>(
        `${this.baseUrl}/category-performance`
      );
      return Array.isArray(response.data) ? response.data : [];
    } catch (error) {
      console.error('API Error fetching category performance:', error);
      return [];
    }
  }

  // Historical Benchmarks
  async findBenchmarks(
    companyId: string,
    filters?: { category?: string; subCategory?: string }
  ): Promise<HistoricalBenchmark[]> {
    const params = new URLSearchParams();
    if (filters?.category) params.append('category', filters.category);
    if (filters?.subCategory) params.append('subCategory', filters.subCategory);

    const response = await apiClient.get<HistoricalBenchmark[]>(
      `${this.baseUrl}/benchmarks/all?${params.toString()}`
    );
    return response.data;
  }

  async createBenchmark(
    companyId: string,
    data: Partial<HistoricalBenchmark>
  ): Promise<HistoricalBenchmark> {
    const response = await apiClient.post<HistoricalBenchmark>(
      `${this.baseUrl}/benchmarks`,
      data
    );
    return response.data;
  }
}

export const estimationAnalyticsService = new EstimationAnalyticsService();
