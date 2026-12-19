import { apiClient } from './api/client';

// ==================== TypeScript Interfaces ====================

export type SourcingRuleType =
  | 'preferred_vendor'
  | 'single_source'
  | 'multiple_source'
  | 'competitive_bidding'
  | 'framework_agreement'
  | 'spot_purchase'
  | 'emergency';

export type SourcingTrigger =
  | 'amount_threshold'
  | 'item_category'
  | 'vendor_category'
  | 'department'
  | 'criticality'
  | 'lead_time';

export type SourcingRuleStatus = 'active' | 'inactive' | 'pending_approval' | 'expired';

export interface EvaluationCriterion {
  criterion: string;
  weightage: number;
}

export interface SourcingRule {
  id: string;
  companyId: string;
  ruleCode: string;
  ruleName: string;
  description?: string;
  ruleType: SourcingRuleType;
  status: SourcingRuleStatus;
  priority: number;
  triggerType: SourcingTrigger;
  triggerConditions: {
    minAmount?: number;
    maxAmount?: number;
    itemCategories?: string[];
    itemCodes?: string[];
    vendorCategories?: string[];
    vendorIds?: string[];
    departments?: string[];
    criticalityLevels?: string[];
    minLeadTime?: number;
    maxLeadTime?: number;
  };
  actions: {
    minVendors?: number;
    maxVendors?: number;
    preferredVendorIds?: string[];
    excludedVendorIds?: string[];
    requireApproval?: boolean;
    approvalLevels?: number;
    allowNegotiation?: boolean;
    requireTechnicalEvaluation?: boolean;
    requireCommercialEvaluation?: boolean;
    minQuotationsRequired?: number;
    evaluationCriteria?: EvaluationCriterion[];
    autoAwardThreshold?: number;
    requireJustificationAbove?: number;
  };
  vendorCriteria?: {
    minRating?: number;
    maxActiveContracts?: number;
    requiredCertifications?: string[];
    requiredCapabilities?: string[];
    geographicRestrictions?: string[];
    minExperience?: number;
    financialStability?: string;
  };
  timeConstraints?: {
    minRfqDuration?: number;
    maxRfqDuration?: number;
    defaultRfqDuration?: number;
    reminderBeforeDays?: number;
    autoCloseAfterDays?: number;
  };
  complianceRequirements?: {
    requireDocumentation?: boolean;
    requiredDocuments?: string[];
    requireAuditTrail?: boolean;
    requireApprovalJustification?: boolean;
    maxSingleSourceAmount?: number;
    competitiveBiddingThreshold?: number;
  };
  effectiveFrom: string;
  effectiveTo?: string;
  createdBy?: string;
  updatedBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSourcingRuleDto {
  companyId: string;
  ruleCode: string;
  ruleName: string;
  description?: string;
  ruleType: SourcingRuleType;
  priority?: number;
  triggerType: SourcingTrigger;
  triggerConditions: SourcingRule['triggerConditions'];
  actions: SourcingRule['actions'];
  vendorCriteria?: SourcingRule['vendorCriteria'];
  timeConstraints?: SourcingRule['timeConstraints'];
  complianceRequirements?: SourcingRule['complianceRequirements'];
  effectiveFrom: string;
  effectiveTo?: string;
  createdBy: string;
}

export interface SourcingContext {
  companyId: string;
  amount: number;
  itemCategories?: string[];
  itemCodes?: string[];
  vendorCategory?: string;
  department?: string;
  criticality?: string;
  requiredLeadTime?: number;
}

export interface SourcingRecommendation {
  rule: SourcingRule;
  ruleType: SourcingRuleType;
  minVendors: number;
  maxVendors: number;
  preferredVendors: string[];
  excludedVendors: string[];
  requireApproval: boolean;
  approvalLevels: number;
  minQuotationsRequired: number;
  evaluationCriteria: EvaluationCriterion[];
  timeConstraints: {
    minDuration: number;
    maxDuration: number;
    defaultDuration: number;
  };
  complianceNotes: string[];
}

export interface ValidationResult {
  isValid: boolean;
  violations: string[];
  warnings: string[];
}

// ==================== Service Class ====================

class SourcingIntegrationService {
  private baseUrl = '/procurement/sourcing';

  async createRule(dto: CreateSourcingRuleDto): Promise<SourcingRule> {
    const response = await apiClient.post<SourcingRule>(`${this.baseUrl}/rules`, dto);
    return response.data;
  }

  async getRules(companyId: string, status?: SourcingRuleStatus): Promise<SourcingRule[]> {
    const params = new URLSearchParams({ companyId });
    if (status) params.append('status', status);

    const response = await apiClient.get<SourcingRule[]>(
      `${this.baseUrl}/rules?${params.toString()}`
    );
    return response.data;
  }

  async getActiveRules(companyId: string): Promise<SourcingRule[]> {
    const response = await apiClient.get<SourcingRule[]>(
      `${this.baseUrl}/rules/active?companyId=${companyId}`
    );
    return response.data;
  }

  async getRuleById(id: string): Promise<SourcingRule> {
    const response = await apiClient.get<SourcingRule>(`${this.baseUrl}/rules/${id}`);
    return response.data;
  }

  async updateRule(id: string, dto: Partial<CreateSourcingRuleDto>): Promise<SourcingRule> {
    const response = await apiClient.put<SourcingRule>(`${this.baseUrl}/rules/${id}`, dto);
    return response.data;
  }

  async activateRule(id: string, approvedBy: string): Promise<SourcingRule> {
    const response = await apiClient.post<SourcingRule>(`${this.baseUrl}/rules/${id}/activate`, {
      approvedBy,
    });
    return response.data;
  }

  async deactivateRule(id: string): Promise<SourcingRule> {
    const response = await apiClient.post<SourcingRule>(
      `${this.baseUrl}/rules/${id}/deactivate`,
      {}
    );
    return response.data;
  }

  async deleteRule(id: string): Promise<void> {
    await apiClient.delete(`${this.baseUrl}/rules/${id}`);
  }

  async getSourcingRecommendation(
    context: SourcingContext
  ): Promise<SourcingRecommendation | null> {
    const response = await apiClient.post<SourcingRecommendation | { message: string }>(
      `${this.baseUrl}/recommendation`,
      context
    );
    if ('message' in response.data) return null;
    return response.data;
  }

  async validateSourcingDecision(
    companyId: string,
    amount: number,
    vendorCount: number,
    ruleId?: string
  ): Promise<ValidationResult> {
    const response = await apiClient.post<ValidationResult>(`${this.baseUrl}/validate`, {
      companyId,
      amount,
      vendorCount,
      ruleId,
    });
    return response.data;
  }

  private ruleMatchesContext(rule: SourcingRule, context: SourcingContext): boolean {
    const { triggerConditions } = rule;

    if (rule.triggerType === 'amount_threshold') {
      if (triggerConditions.minAmount && context.amount < triggerConditions.minAmount) {
        return false;
      }
      if (triggerConditions.maxAmount && context.amount > triggerConditions.maxAmount) {
        return false;
      }
    }

    if (rule.triggerType === 'item_category') {
      if (triggerConditions.itemCategories?.length && context.itemCategories?.length) {
        const hasMatch = context.itemCategories.some((cat) =>
          triggerConditions.itemCategories!.includes(cat)
        );
        if (!hasMatch) return false;
      }
    }

    if (rule.triggerType === 'department') {
      if (triggerConditions.departments?.length && context.department) {
        if (!triggerConditions.departments.includes(context.department)) {
          return false;
        }
      }
    }

    if (rule.triggerType === 'criticality') {
      if (triggerConditions.criticalityLevels?.length && context.criticality) {
        if (!triggerConditions.criticalityLevels.includes(context.criticality)) {
          return false;
        }
      }
    }

    return true;
  }

  private buildRecommendation(rule: SourcingRule): SourcingRecommendation {
    const complianceNotes: string[] = [];

    if (rule.complianceRequirements?.requireDocumentation) {
      complianceNotes.push('Documentation required for this purchase');
    }
    if (rule.complianceRequirements?.requireApprovalJustification) {
      complianceNotes.push('Approval justification required');
    }
    if (rule.actions.requireTechnicalEvaluation) {
      complianceNotes.push('Technical evaluation required');
    }
    if (rule.actions.requireCommercialEvaluation) {
      complianceNotes.push('Commercial evaluation required');
    }

    return {
      rule,
      ruleType: rule.ruleType,
      minVendors: rule.actions.minVendors || 1,
      maxVendors: rule.actions.maxVendors || 10,
      preferredVendors: rule.actions.preferredVendorIds || [],
      excludedVendors: rule.actions.excludedVendorIds || [],
      requireApproval: rule.actions.requireApproval || false,
      approvalLevels: rule.actions.approvalLevels || 1,
      minQuotationsRequired: rule.actions.minQuotationsRequired || 1,
      evaluationCriteria: rule.actions.evaluationCriteria || [
        { criterion: 'Price', weightage: 40 },
        { criterion: 'Quality', weightage: 30 },
        { criterion: 'Delivery', weightage: 20 },
        { criterion: 'Service', weightage: 10 },
      ],
      timeConstraints: {
        minDuration: rule.timeConstraints?.minRfqDuration || 3,
        maxDuration: rule.timeConstraints?.maxRfqDuration || 30,
        defaultDuration: rule.timeConstraints?.defaultRfqDuration || 7,
      },
      complianceNotes,
    };
  }
}

export const sourcingIntegrationService = new SourcingIntegrationService();
