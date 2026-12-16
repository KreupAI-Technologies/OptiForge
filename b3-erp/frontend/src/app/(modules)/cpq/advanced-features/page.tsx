'use client';

import { useState, useEffect } from 'react';
import {
  Sparkles,
  DollarSign,
  GitBranch,
  Wand2,
  Shield,
  FileText,
  PenTool,
  BarChart3,
  ArrowRight,
  CheckCircle,
  TrendingUp,
} from 'lucide-react';
import { cpqAnalyticsService, CPQDashboardSummary } from '@/services/cpq/cpq-analytics.service';
import { cpqPricingService, PricingRule as ApiPricingRule } from '@/services/cpq/cpq-pricing.service';
import {
  cpqAdvancedService,
  CPQPricingVersion as ApiPricingVersion,
  CPQApprovalMatrixRule as ApiApprovalRule,
  CPQMarginGuardrail as ApiMarginGuardrail,
  CPQDocumentTemplate as ApiDocumentTemplate,
  CPQGeneratedDocument as ApiGeneratedDocument,
} from '@/services/cpq/cpq-advanced.service';
import { PricingRulesEngine, PricingRule } from '@/components/cpq/PricingRulesEngine';
import { CreateRuleModal, EditRuleModal, TestRuleModal } from '@/components/cpq/PricingRuleModals';
import { PricingVersionControl, PricingVersion } from '@/components/cpq/PricingVersionControl';
import { CreateVersionModal, ViewVersionModal, CompareVersionsModal } from '@/components/cpq/PricingVersionModals';
import { ApprovalMatrix, ApprovalThreshold } from '@/components/cpq/ApprovalMatrix';
import { CreateThresholdModal, EditThresholdModal, ViewRequestModal } from '@/components/cpq/ApprovalModals';
import { DocumentGenerator, DocumentTemplate, GeneratedDocument } from '@/components/cpq/DocumentGenerator';
import { CreateTemplateModal, GenerateDocumentModal, ViewDocumentModal, PreviewTemplateModal } from '@/components/cpq/DocumentModals';
import Link from 'next/link';
import { MarginAnalysis, QuoteMarginAnalysis, MarginGuardrail } from '@/components/cpq/MarginAnalysis';
import { GuardrailModal, ViewQuoteDetailModal } from '@/components/cpq/MarginAnalysisModals';
import { exportToCsv } from '@/lib/export';

// Live APIs: pricing-rules (/cpq/pricing/rules), version-control
// (/cpq/advanced/pricing-versions, activate/archive), approval matrix
// (/cpq/advanced/approval-matrix), margin-guardrails
// (/cpq/advanced/margin-guardrails) and the document generator
// (/cpq/advanced/documents*). Guided selling and e-signature link to the pages
// that own them; approval requests are decided in the CPQ approval inbox.

// ---- Pricing-rule mapping between the backend PricingRule entity and the
// PricingRulesEngine component model ----

const ruleTypeToApi = (t: PricingRule['type']): ApiPricingRule['ruleType'] => {
  switch (t) {
    case 'discount':
      return 'markdown';
    case 'markup':
      return 'markup';
    case 'price_override':
      return 'fixed_price';
    case 'volume':
      return 'tiered';
    default:
      return 'formula';
  }
};

const apiToRuleType = (t: ApiPricingRule['ruleType']): PricingRule['type'] => {
  switch (t) {
    case 'markdown':
      return 'discount';
    case 'markup':
      return 'markup';
    case 'fixed_price':
      return 'price_override';
    case 'tiered':
      return 'volume';
    default:
      return 'bundle';
  }
};

const apiRuleToComponent = (r: ApiPricingRule): PricingRule => ({
  id: r.id,
  name: r.name,
  description: r.description ?? r.formula ?? undefined,
  type: apiToRuleType(r.ruleType),
  priority: Number(r.priority) || 1,
  status: r.isActive ? 'active' : 'inactive',
  conditions: (r.conditions ?? []).map((c, i) => ({
    id: `c${i}`,
    field: c.field,
    operator: (['equals', 'greater_than', 'less_than', 'between', 'in', 'contains'].includes(c.operator)
      ? c.operator
      : 'equals') as PricingRule['conditions'][number]['operator'],
    value: c.value,
  })),
  actions: [
    {
      type:
        r.ruleType === 'fixed_price'
          ? 'set_price'
          : r.valueType === 'fixed'
            ? 'add_amount'
            : r.ruleType === 'formula'
              ? 'multiply'
              : 'add_discount',
      value: Number(r.value) || 0,
      applyTo: 'total',
    },
  ],
  validFrom: r.effectiveFrom ?? undefined,
  validTo: r.effectiveUntil ?? undefined,
  createdBy: '',
  createdAt: r.createdAt ?? '',
  lastModified: r.updatedAt ?? '',
});

const componentRuleToApiPayload = (r: Partial<PricingRule>): Partial<ApiPricingRule> => {
  const action = r.actions?.[0];
  return {
    name: r.name ?? '',
    description: r.description ?? null,
    ruleType: ruleTypeToApi(r.type ?? 'discount'),
    applyTo: 'global',
    priority: r.priority ?? 1,
    conditions: (r.conditions ?? []).map((c) => ({ field: c.field, operator: c.operator, value: c.value })),
    valueType: action?.type === 'add_amount' || action?.type === 'set_price' ? 'fixed' : 'percentage',
    value: Number(action?.value) || 0,
    effectiveFrom: r.validFrom || null,
    effectiveUntil: r.validTo || null,
    isActive: r.status === 'active',
  };
};

// ---- Pricing Version Control mappers (live /cpq/advanced/pricing-versions) ----
const apiVersionToComponent = (v: ApiPricingVersion): PricingVersion => ({
  id: v.id,
  version: v.version,
  name: v.name,
  description: v.description,
  status: v.status,
  changeType: v.changeType,
  createdBy: v.createdBy || '',
  createdAt: v.createdAt,
  activatedAt: v.activatedAt,
  lastModified: v.updatedAt,
  scheduledFor: v.scheduledFor,
  changes: v.changes ?? [],
  totalItems: Number(v.totalItems) || 0,
  avgPriceChange: Number(v.avgPriceChange) || 0,
  approvedBy: v.approvedBy,
  approvedAt: v.approvedAt,
  notes: v.notes,
});

const componentVersionToApiPayload = (
  v: Partial<PricingVersion>,
): Partial<ApiPricingVersion> => ({
  version: v.version ?? '',
  name: v.name ?? '',
  description: v.description,
  status: v.status ?? 'draft',
  changeType: v.changeType ?? 'price_increase',
  changes: v.changes ?? [],
  totalItems: v.totalItems ?? 0,
  avgPriceChange: v.avgPriceChange ?? 0,
  notes: v.notes,
  scheduledFor: v.scheduledFor,
});

// ---- Approval Matrix mappers (live /cpq/advanced/approval-matrix) ----
const apiRuleToThreshold = (r: ApiApprovalRule): ApprovalThreshold => ({
  id: r.id,
  name: r.name,
  description: r.description || '',
  condition: (r.condition as ApprovalThreshold['condition']) ?? {
    type: 'deal_value',
    operator: 'greater_than',
    value: 0,
  },
  requiredApprovers: (r.requiredApprovers ?? []) as ApprovalThreshold['requiredApprovers'],
  priority: r.priority,
  autoEscalateAfterHours: r.autoEscalateAfterHours,
});

const thresholdToApiPayload = (
  t: Partial<ApprovalThreshold>,
): Partial<ApiApprovalRule> => ({
  name: t.name ?? '',
  description: t.description,
  condition: t.condition,
  requiredApprovers: t.requiredApprovers,
  priority: t.priority ?? 'medium',
  autoEscalateAfterHours: t.autoEscalateAfterHours,
});

// ---- Margin Guardrail mappers (live /cpq/advanced/margin-guardrails) ----
const apiGuardrailToComponent = (g: ApiMarginGuardrail): MarginGuardrail => ({
  id: g.id,
  name: g.name,
  type: g.guardrailType,
  threshold: Number(g.threshold) || 0,
  enabled: g.enabled,
  action: g.action,
  notifyRoles: g.notifyRoles ?? [],
  description: g.description,
});

const componentGuardrailToApiPayload = (
  g: Partial<MarginGuardrail>,
): Partial<ApiMarginGuardrail> => ({
  name: g.name ?? '',
  guardrailType: g.type ?? 'min_margin',
  threshold: Number(g.threshold) || 0,
  enabled: g.enabled ?? true,
  action: g.action ?? 'warn',
  notifyRoles: g.notifyRoles ?? [],
  description: g.description,
});

// ---- Document Generator mappers (live /cpq/advanced/documents*) ----
const apiTemplateToComponent = (t: ApiDocumentTemplate): DocumentTemplate => ({
  id: t.id,
  name: t.name,
  description: t.description || '',
  type: (t.documentType as DocumentTemplate['type']) || 'quote',
  status: t.isActive === false ? 'archived' : 'active',
  fields: [],
  content: t.content ?? '',
  sections: (t.sections ?? []).map((sec, i) => ({
    id: `section-${i}`,
    title: sec.title,
    content: sec.body,
    order: i,
    editable: true,
  })),
  createdBy: '',
  createdAt: t.createdAt,
  lastModified: t.updatedAt,
  usageCount: 0,
  version: '',
});

const apiDocumentToComponent = (d: ApiGeneratedDocument): GeneratedDocument => ({
  id: d.id,
  templateId: d.templateId || '',
  templateName: d.templateName || '',
  documentType: (d.documentType as GeneratedDocument['documentType']) || 'quote',
  title: d.title || 'Untitled Document',
  customer: {
    name: d.customerName || '',
    email: (d.variables?.customerEmail as string) || '',
    company: (d.variables?.customerCompany as string) || '',
  },
  data: (d.variables as { [key: string]: unknown }) ?? {},
  status: (d.status as GeneratedDocument['status']) || 'draft',
  createdBy: d.generatedBy || '',
  createdAt: d.createdAt,
  expiresAt: d.expiresAt,
});

function LinkPanel({ intro, links }: { intro: string; links: { href: string; label: string; text: string }[] }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <p className="mb-3 text-sm text-gray-600">{intro}</p>
      <div className="grid gap-2 md:grid-cols-3">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="flex items-start justify-between gap-2 rounded-lg border border-gray-200 p-3 hover:border-blue-400 hover:bg-blue-50">
            <span>
              <span className="block font-medium text-gray-900">{l.label}</span>
              <span className="block text-xs text-gray-500">{l.text}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-gray-400" />
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function CPQAdvancedFeaturesPage() {
  const [activeTab, setActiveTab] = useState<string>('pricing-rules');

  // Live CPQ overview KPIs (defensive: service falls back to mock on API error)
  const [summary, setSummary] = useState<CPQDashboardSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setSummaryLoading(true);
    setSummaryError(null);
    cpqAnalyticsService
      .getDashboardSummary()
      .then((data) => {
        if (active) setSummary(data ?? null);
      })
      .catch((err) => {
        if (active) setSummaryError(err?.message || 'Failed to load CPQ overview');
      })
      .finally(() => {
        if (active) setSummaryLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Pricing Rules State (loaded from /cpq/pricing/rules)
  const [rules, setRules] = useState<PricingRule[]>([]);
  const [rulesLoading, setRulesLoading] = useState(true);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [rulesActionError, setRulesActionError] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isTestModalOpen, setIsTestModalOpen] = useState(false);
  const [selectedRule, setSelectedRule] = useState<PricingRule | null>(null);

  const loadRules = async () => {
    setRulesLoading(true);
    setRulesError(null);
    try {
      const apiRules = await cpqPricingService.findAllRules();
      setRules((apiRules ?? []).map(apiRuleToComponent));
    } catch (err) {
      setRulesError(err instanceof Error ? err.message : 'Failed to load pricing rules');
      setRules([]);
    } finally {
      setRulesLoading(false);
    }
  };

  useEffect(() => {
    loadRules();
  }, []);

  // Version Control State (loaded from /cpq/advanced/pricing-versions)
  const [versions, setVersions] = useState<PricingVersion[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(true);
  const [versionsError, setVersionsError] = useState<string | null>(null);
  const [currentVersion, setCurrentVersion] = useState<string>('');

  const loadVersions = async () => {
    setVersionsLoading(true);
    setVersionsError(null);
    try {
      const apiVersions = await cpqAdvancedService.findAllPricingVersions();
      const mapped = (apiVersions ?? []).map(apiVersionToComponent);
      setVersions(mapped);
      const active = mapped.find((v) => v.status === 'active');
      setCurrentVersion(active?.id ?? '');
    } catch (err) {
      setVersionsError(err instanceof Error ? err.message : 'Failed to load pricing versions');
      setVersions([]);
    } finally {
      setVersionsLoading(false);
    }
  };

  useEffect(() => {
    loadVersions();
  }, []);

  const [isCreateVersionModalOpen, setIsCreateVersionModalOpen] = useState(false);
  const [isViewVersionModalOpen, setIsViewVersionModalOpen] = useState(false);
  const [isCompareVersionsModalOpen, setIsCompareVersionsModalOpen] = useState(false);
  const [selectedVersion, setSelectedVersion] = useState<PricingVersion | null>(null);
  const [compareVersions, setCompareVersions] = useState<{ v1: PricingVersion | null; v2: PricingVersion | null }>({ v1: null, v2: null });

  // Approval Workflows State
  // Thresholds (the approval matrix) are loaded from /cpq/advanced/approval-matrix.
  // Approval requests themselves live in the CPQ approval inbox (/cpq/workflow/approvals).
  const [thresholds, setThresholds] = useState<ApprovalThreshold[]>([]);
  const [thresholdsLoading, setThresholdsLoading] = useState(true);
  const [thresholdsError, setThresholdsError] = useState<string | null>(null);

  const loadThresholds = async () => {
    setThresholdsLoading(true);
    setThresholdsError(null);
    try {
      const apiRules = await cpqAdvancedService.findAllApprovalRules();
      setThresholds((apiRules ?? []).map(apiRuleToThreshold));
    } catch (err) {
      setThresholdsError(err instanceof Error ? err.message : 'Failed to load approval matrix');
      setThresholds([]);
    } finally {
      setThresholdsLoading(false);
    }
  };

  useEffect(() => {
    loadThresholds();
  }, []);
  const [isCreateThresholdModalOpen, setIsCreateThresholdModalOpen] = useState(false);
  const [isEditThresholdModalOpen, setIsEditThresholdModalOpen] = useState(false);
  const [selectedThreshold, setSelectedThreshold] = useState<ApprovalThreshold | null>(null);

  // Document Generation State (loaded from /cpq/advanced/documents*)
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [documents, setDocuments] = useState<GeneratedDocument[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [documentsError, setDocumentsError] = useState<string | null>(null);
  const [documentsActionError, setDocumentsActionError] = useState<string | null>(null);
  const [isCreateTemplateModalOpen, setIsCreateTemplateModalOpen] = useState(false);
  const [isGenerateDocModalOpen, setIsGenerateDocModalOpen] = useState(false);
  const [isViewDocModalOpen, setIsViewDocModalOpen] = useState(false);
  const [isPreviewTemplateModalOpen, setIsPreviewTemplateModalOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<DocumentTemplate | null>(null);
  const [selectedDocument, setSelectedDocument] = useState<GeneratedDocument | null>(null);

  const loadDocuments = async () => {
    setDocumentsLoading(true);
    setDocumentsError(null);
    try {
      const [apiTemplates, apiDocuments] = await Promise.all([
        cpqAdvancedService.findAllDocumentTemplates(),
        cpqAdvancedService.findAllGeneratedDocuments(),
      ]);
      setTemplates((apiTemplates ?? []).map(apiTemplateToComponent));
      setDocuments((apiDocuments ?? []).map(apiDocumentToComponent));
    } catch (err) {
      setDocumentsError(err instanceof Error ? err.message : 'Failed to load documents');
      setTemplates([]);
      setDocuments([]);
    } finally {
      setDocumentsLoading(false);
    }
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  // Margin Analysis State
  const [quotes, setQuotes] = useState<QuoteMarginAnalysis[]>([]);
  // Guardrails are loaded from /cpq/advanced/margin-guardrails.
  const [guardrails, setGuardrails] = useState<MarginGuardrail[]>([]);
  const [guardrailsLoading, setGuardrailsLoading] = useState(true);
  const [guardrailsError, setGuardrailsError] = useState<string | null>(null);

  const loadGuardrails = async () => {
    setGuardrailsLoading(true);
    setGuardrailsError(null);
    try {
      const apiGuardrails = await cpqAdvancedService.findAllMarginGuardrails();
      setGuardrails((apiGuardrails ?? []).map(apiGuardrailToComponent));
    } catch (err) {
      setGuardrailsError(err instanceof Error ? err.message : 'Failed to load margin guardrails');
      setGuardrails([]);
    } finally {
      setGuardrailsLoading(false);
    }
  };

  useEffect(() => {
    loadGuardrails();
  }, []);
  const [isGuardrailModalOpen, setIsGuardrailModalOpen] = useState(false);
  const [isViewQuoteModalOpen, setIsViewQuoteModalOpen] = useState(false);
  const [selectedGuardrail, setSelectedGuardrail] = useState<MarginGuardrail | null>(null);
  const [selectedQuote, setSelectedQuote] = useState<QuoteMarginAnalysis | null>(null);
  const targetMargin = 30;

  // Pricing Rules Handlers
  const handleCreateRule = () => {
    setIsCreateModalOpen(true);
  };

  const handleSaveNewRule = async (newRule: Partial<PricingRule>) => {
    setRulesActionError(null);
    try {
      await cpqPricingService.createRule(componentRuleToApiPayload(newRule));
      setIsCreateModalOpen(false);
      await loadRules();
    } catch (err) {
      setRulesActionError(err instanceof Error ? err.message : 'Failed to create pricing rule');
    }
  };

  const handleEditRule = (ruleId: string) => {
    const rule = rules.find(r => r.id === ruleId);
    if (rule) {
      setSelectedRule(rule);
      setIsEditModalOpen(true);
    }
  };

  const handleSaveEditedRule = async (updatedRule: PricingRule) => {
    setRulesActionError(null);
    try {
      await cpqPricingService.updateRule(updatedRule.id, componentRuleToApiPayload(updatedRule));
      setIsEditModalOpen(false);
      setSelectedRule(null);
      await loadRules();
    } catch (err) {
      setRulesActionError(err instanceof Error ? err.message : 'Failed to update pricing rule');
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    const rule = rules.find(r => r.id === ruleId);
    if (!rule) return;
    if (!confirm(`Are you sure you want to delete the rule "${rule.name}"?`)) return;
    setRulesActionError(null);
    try {
      await cpqPricingService.deleteRule(ruleId);
      await loadRules();
    } catch (err) {
      setRulesActionError(err instanceof Error ? err.message : 'Failed to delete pricing rule');
    }
  };

  const handleDuplicateRule = async (ruleId: string) => {
    const rule = rules.find(r => r.id === ruleId);
    if (!rule) return;
    setRulesActionError(null);
    try {
      await cpqPricingService.createRule({
        ...componentRuleToApiPayload(rule),
        name: `${rule.name} (Copy)`,
        isActive: false,
      });
      await loadRules();
    } catch (err) {
      setRulesActionError(err instanceof Error ? err.message : 'Failed to duplicate pricing rule');
    }
  };

  const handleToggleStatus = async (ruleId: string) => {
    const rule = rules.find(r => r.id === ruleId);
    if (!rule) return;
    setRulesActionError(null);
    try {
      await cpqPricingService.updateRule(ruleId, { isActive: rule.status !== 'active' });
      await loadRules();
    } catch (err) {
      setRulesActionError(err instanceof Error ? err.message : 'Failed to update rule status');
    }
  };

  const handleTestRule = (ruleId: string) => {
    const rule = rules.find(r => r.id === ruleId);
    if (rule) {
      setSelectedRule(rule);
      setIsTestModalOpen(true);
    }
  };

  // Version Control Handlers
  const handleCreateVersion = () => {
    setIsCreateVersionModalOpen(true);
  };

  const handleSaveNewVersion = async (newVersion: Partial<PricingVersion>) => {
    setVersionsError(null);
    try {
      await cpqAdvancedService.createPricingVersion(componentVersionToApiPayload(newVersion));
      await loadVersions();
    } catch (err) {
      setVersionsError(err instanceof Error ? err.message : 'Failed to create pricing version');
    }
  };

  const handleActivateVersion = async (versionId: string) => {
    if (!confirm('Activate this version? The current active version will be superseded.')) return;
    setVersionsError(null);
    try {
      await cpqAdvancedService.activatePricingVersion(versionId);
      await loadVersions();
    } catch (err) {
      setVersionsError(err instanceof Error ? err.message : 'Failed to activate the version');
    }
  };

  const handleArchiveVersion = async (versionId: string) => {
    const version = versions.find(v => v.id === versionId);
    if (!version || !confirm(`Archive version "${version.version}"?`)) return;
    setVersionsError(null);
    try {
      await cpqAdvancedService.archivePricingVersion(versionId);
      await loadVersions();
    } catch (err) {
      setVersionsError(err instanceof Error ? err.message : 'Failed to archive the version');
    }
  };

  const handleViewVersion = (versionId: string) => {
    const version = versions.find(v => v.id === versionId);
    if (version) {
      setSelectedVersion(version);
      setIsViewVersionModalOpen(true);
    }
  };

  const handleCompareVersions = (versionId1: string, versionId2: string) => {
    const v1 = versions.find(v => v.id === versionId1);
    const v2 = versions.find(v => v.id === versionId2);
    if (v1 && v2) {
      setCompareVersions({ v1, v2 });
      setIsCompareVersionsModalOpen(true);
    }
  };

  const handleDuplicateVersion = async (versionId: string) => {
    const version = versions.find(v => v.id === versionId);
    if (!version) return;
    setVersionsError(null);
    try {
      await cpqAdvancedService.createPricingVersion(componentVersionToApiPayload({
        ...version,
        version: `${version.version}-copy`,
        name: `${version.name} (Copy)`,
        status: 'draft',
      }));
      await loadVersions();
    } catch (err) {
      setVersionsError(err instanceof Error ? err.message : 'Failed to duplicate the version');
    }
  };

  // Rolling back is re-activating an earlier version.
  const handleRollbackVersion = (versionId: string) => handleActivateVersion(versionId);

  const handleExportVersion = (versionId: string) => {
    const version = versions.find(v => v.id === versionId);
    if (version) {
      const exportData = JSON.stringify(version, null, 2);
      const blob = new Blob([exportData], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pricing-version-${version.version}.json`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  // Approval Workflows Handlers
  const handleCreateThreshold = () => {
    setIsCreateThresholdModalOpen(true);
  };

  const handleSaveNewThreshold = async (newThreshold: Partial<ApprovalThreshold>) => {
    setThresholdsError(null);
    try {
      await cpqAdvancedService.createApprovalRule(thresholdToApiPayload(newThreshold));
      await loadThresholds();
    } catch (err) {
      setThresholdsError(err instanceof Error ? err.message : 'Failed to create approval rule');
    }
  };

  const handleEditThreshold = (thresholdId: string) => {
    const threshold = thresholds.find(t => t.id === thresholdId);
    if (threshold) {
      setSelectedThreshold(threshold);
      setIsEditThresholdModalOpen(true);
    }
  };

  const handleSaveEditedThreshold = async (updatedThreshold: ApprovalThreshold) => {
    setThresholdsError(null);
    try {
      await cpqAdvancedService.updateApprovalRule(updatedThreshold.id, thresholdToApiPayload(updatedThreshold));
      await loadThresholds();
    } catch (err) {
      setThresholdsError(err instanceof Error ? err.message : 'Failed to save approval rule');
    }
  };

  const handleDeleteThreshold = async (thresholdId: string) => {
    const threshold = thresholds.find(t => t.id === thresholdId);
    if (!threshold || !confirm(`Delete threshold "${threshold.name}"?`)) return;
    setThresholdsError(null);
    try {
      await cpqAdvancedService.deleteApprovalRule(thresholdId);
      await loadThresholds();
    } catch (err) {
      setThresholdsError(err instanceof Error ? err.message : 'Failed to delete approval rule');
    }
  };

  // Document Generation Handlers
  const handleCreateTemplate = () => {
    setSelectedTemplate(null);
    setIsCreateTemplateModalOpen(true);
  };

  const templatePayload = (t: Partial<DocumentTemplate>) => ({
    name: t.name || '',
    description: t.description,
    documentType: t.type || 'quote',
    content: t.content,
    isActive: t.status !== 'archived',
    sections: (t.sections ?? []).map((sec) => ({ title: sec.title, body: sec.content })),
  });

  const runTemplateAction = async (action: () => Promise<unknown>, failure: string) => {
    setDocumentsActionError(null);
    try {
      await action();
      await loadDocuments();
    } catch (err) {
      setDocumentsActionError(err instanceof Error ? err.message : failure);
    }
  };

  const handleSaveNewTemplate = (newTemplate: Partial<DocumentTemplate>) =>
    selectedTemplate && isCreateTemplateModalOpen
      ? runTemplateAction(
          () => cpqAdvancedService.updateDocumentTemplate(selectedTemplate.id, templatePayload(newTemplate)),
          'Failed to save template',
        )
      : runTemplateAction(
          () => cpqAdvancedService.createDocumentTemplate(templatePayload(newTemplate)),
          'Failed to create template',
        );

  const handleEditTemplate = (templateId: string) => {
    const template = templates.find(t => t.id === templateId);
    if (template) {
      setSelectedTemplate(template);
      setIsCreateTemplateModalOpen(true);
    }
  };

  const handleDeleteTemplate = (templateId: string) => {
    const template = templates.find(t => t.id === templateId);
    if (template && confirm(`Delete template "${template.name}"?`)) {
      runTemplateAction(() => cpqAdvancedService.deleteDocumentTemplate(templateId), 'Failed to delete template');
    }
  };

  const handleDuplicateTemplate = (templateId: string) => {
    const template = templates.find(t => t.id === templateId);
    if (template) {
      runTemplateAction(
        () => cpqAdvancedService.createDocumentTemplate(templatePayload({ ...template, name: `${template.name} (Copy)` })),
        'Failed to duplicate template',
      );
    }
  };

  const handleGenerateDocument = (templateId: string) => {
    const template = templates.find(t => t.id === templateId);
    if (template) {
      setSelectedTemplate(template);
      setIsGenerateDocModalOpen(true);
    }
  };

  const handleSaveGeneratedDocument = async (data: any) => {
    setDocumentsActionError(null);
    try {
      await cpqAdvancedService.generateDocument({
        templateId: data.templateId,
        title: data.title,
        documentType: data.documentType,
        customerName: data.customer?.name,
        variables: {
          customerEmail: data.customer?.email,
          customerCompany: data.customer?.company,
          dealValue: data.dealValue,
          expiresInDays: data.expiresInDays,
          templateName: data.templateName,
        },
      });
      await loadDocuments();
    } catch (err) {
      setDocumentsActionError(err instanceof Error ? err.message : 'Failed to generate document');
    }
  };

  const handleViewDocument = (documentId: string) => {
    const doc = documents.find(d => d.id === documentId);
    if (doc) {
      setSelectedDocument(doc);
      setIsViewDocModalOpen(true);
    }
  };

  const handleDownloadDocument = async (documentId: string) => {
    setDocumentsActionError(null);
    try {
      await cpqAdvancedService.exportDocument(documentId, 'pdf');
    } catch (err) {
      setDocumentsActionError(err instanceof Error ? err.message : 'Failed to download document');
    }
  };

  const handleSendDocument = (documentId: string) => {
    if (confirm('Mark this document as sent to the customer?')) {
      runTemplateAction(() => cpqAdvancedService.markDocumentSent(documentId), 'Failed to update the document');
    }
  };

  const handlePreviewTemplate = (templateId: string) => {
    const template = templates.find(t => t.id === templateId);
    if (template) {
      setSelectedTemplate(template);
      setIsPreviewTemplateModalOpen(true);
    }
  };

  // Margin Analysis Handlers
  const handleCreateGuardrail = () => {
    setSelectedGuardrail(null);
    setIsGuardrailModalOpen(true);
  };

  const handleEditGuardrail = (guardrailId: string) => {
    const guardrail = guardrails.find(g => g.id === guardrailId);
    if (guardrail) {
      setSelectedGuardrail(guardrail);
      setIsGuardrailModalOpen(true);
    }
  };

  const handleSaveGuardrail = async (data: MarginGuardrail) => {
    setGuardrailsError(null);
    try {
      if (selectedGuardrail) {
        await cpqAdvancedService.updateMarginGuardrail(selectedGuardrail.id, componentGuardrailToApiPayload(data));
      } else {
        await cpqAdvancedService.createMarginGuardrail(componentGuardrailToApiPayload(data));
      }
      await loadGuardrails();
    } catch (err) {
      setGuardrailsError(err instanceof Error ? err.message : 'Failed to save margin guardrail');
    }
  };

  const handleToggleGuardrail = async (guardrailId: string) => {
    const guardrail = guardrails.find(g => g.id === guardrailId);
    if (!guardrail) return;
    setGuardrailsError(null);
    try {
      await cpqAdvancedService.updateMarginGuardrail(guardrailId, { enabled: !guardrail.enabled });
      await loadGuardrails();
    } catch (err) {
      setGuardrailsError(err instanceof Error ? err.message : 'Failed to update margin guardrail');
    }
  };

  const handleViewQuote = (quoteId: string) => {
    const quote = quotes.find(q => q.id === quoteId);
    if (quote) {
      setSelectedQuote(quote);
      setIsViewQuoteModalOpen(true);
    }
  };

  const handleExportAnalysis = () => {
    exportToCsv('margin-analysis', quotes);
  };

  const features = [
    {
      id: 'pricing-rules',
      name: 'Pricing Rules Engine',
      icon: DollarSign,
      color: 'text-blue-600',
      bg: 'bg-blue-50',
      description: 'Automated pricing logic with conditional rules',
    },
    {
      id: 'version-control',
      name: 'Version Control',
      icon: GitBranch,
      color: 'text-purple-600',
      bg: 'bg-purple-50',
      description: 'Track pricing changes and manage versions',
    },
    {
      id: 'guided-selling',
      name: 'Guided Selling',
      icon: Wand2,
      color: 'text-green-600',
      bg: 'bg-green-50',
      description: 'Step-by-step product configuration wizard',
    },
    {
      id: 'approvals',
      name: 'Approval Workflows',
      icon: Shield,
      color: 'text-orange-600',
      bg: 'bg-orange-50',
      description: 'Multi-level approval matrices and thresholds',
    },
    {
      id: 'documents',
      name: 'Document Generation',
      icon: FileText,
      color: 'text-indigo-600',
      bg: 'bg-indigo-50',
      description: 'Template-based document creation',
    },
    {
      id: 'e-signature',
      name: 'E-Signature',
      icon: PenTool,
      color: 'text-pink-600',
      bg: 'bg-pink-50',
      description: 'Digital signature workflows and tracking',
    },
    {
      id: 'margin-analysis',
      name: 'Margin Analysis',
      icon: BarChart3,
      color: 'text-cyan-600',
      bg: 'bg-cyan-50',
      description: 'Real-time margin analytics and guardrails',
    },
  ];

  const activeFeature = features.find((f) => f.id === activeTab);

  return (
    <div className="w-full h-full px-4 py-2">
      {/* Header */}
      <div className="mb-3">
        <div className="flex items-center space-x-3 mb-2">
          <Sparkles className="h-8 w-8 text-blue-600" />
          <h1 className="text-3xl font-bold text-gray-900">CPQ Advanced Features</h1>
        </div>
        <p className="text-gray-600">
          Enterprise-grade CPQ capabilities including pricing automation, approval workflows, document generation, and margin analytics
        </p>
      </div>

      {/* Live CPQ Overview KPIs */}
      <div className="mb-3">
        {summaryLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-20 bg-gray-100 rounded-lg border border-gray-200 animate-pulse" />
            ))}
          </div>
        ) : summaryError ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700">
            Unable to load live CPQ overview. {summaryError}
          </div>
        ) : summary ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-lg border border-gray-200 bg-white p-3">
              <div className="flex items-center gap-2 text-gray-500 text-xs font-medium">
                <FileText className="h-4 w-4" /> Total Quotes
              </div>
              <div className="mt-1 text-2xl font-bold text-gray-900">
                {(summary.quoteMetrics?.total ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-3">
              <div className="flex items-center gap-2 text-gray-500 text-xs font-medium">
                <DollarSign className="h-4 w-4" /> Pipeline Value
              </div>
              <div className="mt-1 text-2xl font-bold text-gray-900">
                ${(summary.valueMetrics?.totalPipelineValue ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-3">
              <div className="flex items-center gap-2 text-gray-500 text-xs font-medium">
                <TrendingUp className="h-4 w-4" /> Win Rate
              </div>
              <div className="mt-1 text-2xl font-bold text-gray-900">
                {(summary.performanceMetrics?.winRate ?? 0).toFixed(1)}%
              </div>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-3">
              <div className="flex items-center gap-2 text-gray-500 text-xs font-medium">
                <CheckCircle className="h-4 w-4" /> Avg Deal Size
              </div>
              <div className="mt-1 text-2xl font-bold text-gray-900">
                ${(summary.valueMetrics?.avgDealSize ?? 0).toLocaleString()}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Feature Navigation */}
      <div className="bg-white rounded-lg border border-gray-200 mb-3 overflow-hidden">
        <div className="grid grid-cols-7 divide-x divide-gray-200">
          {features.map((feature) => {
            const Icon = feature.icon;
            const isActive = feature.id === activeTab;

            return (
              <button
                key={feature.id}
                onClick={() => setActiveTab(feature.id)}
                className={`p-4 transition-all ${
                  isActive
                    ? `${feature.bg} border-b-4 border-current ${feature.color}`
                    : 'hover:bg-gray-50 text-gray-600'
                }`}
              >
                <div className="flex flex-col items-center space-y-2">
                  <div className={`p-3 rounded-lg ${isActive ? 'bg-white' : feature.bg}`}>
                    <Icon className={`h-6 w-6 ${isActive ? feature.color : 'text-gray-500'}`} />
                  </div>
                  <span className={`text-xs font-semibold text-center ${isActive ? feature.color : 'text-gray-700'}`}>
                    {feature.name}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feature Description */}
      {activeFeature && (
        <div className={`mb-3 ${activeFeature.bg} rounded-lg border border-gray-200 p-3`}>
          <div className="flex items-start space-x-3">
            <div className="p-2 bg-white rounded-lg">
              <activeFeature.icon className={`h-6 w-6 ${activeFeature.color}`} />
            </div>
            <div>
              <h2 className={`text-lg font-bold ${activeFeature.color} mb-1`}>{activeFeature.name}</h2>
              <p className="text-sm text-gray-700">{activeFeature.description}</p>
            </div>
          </div>
        </div>
      )}

      {/* Feature Content */}
      <div>
        {activeTab === 'pricing-rules' && (
          <>
            {rulesLoading && (
              <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
                Loading pricing rules…
              </div>
            )}
            {rulesError && !rulesLoading && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {rulesError}
              </div>
            )}
            {rulesActionError && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {rulesActionError}
              </div>
            )}
            <PricingRulesEngine
              rules={rules}
              onCreateRule={handleCreateRule}
              onEditRule={handleEditRule}
              onDeleteRule={handleDeleteRule}
              onDuplicateRule={handleDuplicateRule}
              onToggleStatus={handleToggleStatus}
              onTestRule={handleTestRule}
            />

            <CreateRuleModal
              isOpen={isCreateModalOpen}
              onClose={() => setIsCreateModalOpen(false)}
              onSave={handleSaveNewRule}
            />

            <EditRuleModal
              isOpen={isEditModalOpen}
              onClose={() => {
                setIsEditModalOpen(false);
                setSelectedRule(null);
              }}
              onSave={handleSaveEditedRule}
              rule={selectedRule}
            />

            <TestRuleModal
              isOpen={isTestModalOpen}
              onClose={() => {
                setIsTestModalOpen(false);
                setSelectedRule(null);
              }}
              rule={selectedRule}
            />
          </>
        )}

        {activeTab === 'version-control' && (
          <>
            {versionsLoading && (
              <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
                Loading pricing versions…
              </div>
            )}
            {versionsError && !versionsLoading && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {versionsError}
              </div>
            )}
            <PricingVersionControl
              versions={versions}
              currentVersion={currentVersion}
              onCreateVersion={handleCreateVersion}
              onActivateVersion={handleActivateVersion}
              onArchiveVersion={handleArchiveVersion}
              onViewVersion={handleViewVersion}
              onCompareVersions={handleCompareVersions}
              onDuplicateVersion={handleDuplicateVersion}
              onRollbackVersion={handleRollbackVersion}
              onExportVersion={handleExportVersion}
            />

            <CreateVersionModal
              isOpen={isCreateVersionModalOpen}
              onClose={() => setIsCreateVersionModalOpen(false)}
              onSave={handleSaveNewVersion}
            />

            <ViewVersionModal
              isOpen={isViewVersionModalOpen}
              onClose={() => {
                setIsViewVersionModalOpen(false);
                setSelectedVersion(null);
              }}
              version={selectedVersion}
            />

            <CompareVersionsModal
              isOpen={isCompareVersionsModalOpen}
              onClose={() => {
                setIsCompareVersionsModalOpen(false);
                setCompareVersions({ v1: null, v2: null });
              }}
              version1={compareVersions.v1}
              version2={compareVersions.v2}
            />
          </>
        )}

        {activeTab === 'guided-selling' && (
          <LinkPanel
            intro="Guided selling runs on the questionnaires, recommendation rules and the product configurator; the answers there drive real recommendations and draft quotes."
            links={[
              { href: '/cpq/guided-selling/questionnaire', label: 'Needs questionnaire', text: 'Run a questionnaire and score the answers' },
              { href: '/cpq/guided-selling/recommendations', label: 'Recommendation rules', text: 'What to recommend for which answers' },
              { href: '/cpq/products/configurator', label: 'Product configurator', text: 'Configure, price and turn into a quote' },
            ]}
          />
        )}

        {activeTab === 'approvals' && (
          <>
            {thresholdsLoading && (
              <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
                Loading approval matrix…
              </div>
            )}
            {thresholdsError && !thresholdsLoading && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {thresholdsError}
              </div>
            )}
            <ApprovalMatrix
              thresholds={thresholds}
              approvalRequests={[]}
              currentUserRole="director"
              onCreateThreshold={handleCreateThreshold}
              onEditThreshold={handleEditThreshold}
              onDeleteThreshold={handleDeleteThreshold}
            />
            <p className="mt-2 text-sm text-gray-600">
              Requests raised against these thresholds are decided in the{' '}
              <Link href="/cpq/workflow/approvals" className="text-blue-600 hover:underline">approval inbox</Link>.
            </p>

            <CreateThresholdModal
              isOpen={isCreateThresholdModalOpen}
              onClose={() => setIsCreateThresholdModalOpen(false)}
              onSave={handleSaveNewThreshold}
            />

            <EditThresholdModal
              isOpen={isEditThresholdModalOpen}
              onClose={() => {
                setIsEditThresholdModalOpen(false);
                setSelectedThreshold(null);
              }}
              onSave={handleSaveEditedThreshold}
              threshold={selectedThreshold}
            />

          </>
        )}

        {activeTab === 'documents' && (
          <>
            {documentsLoading && (
              <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
                Loading document templates and documents…
              </div>
            )}
            {documentsError && !documentsLoading && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {documentsError}
              </div>
            )}
            {documentsActionError && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {documentsActionError}
              </div>
            )}
            <DocumentGenerator
              templates={templates}
              documents={documents}
              onCreateTemplate={handleCreateTemplate}
              onEditTemplate={handleEditTemplate}
              onDeleteTemplate={handleDeleteTemplate}
              onDuplicateTemplate={handleDuplicateTemplate}
              onGenerateDocument={handleGenerateDocument}
              onViewDocument={handleViewDocument}
              onDownloadDocument={handleDownloadDocument}
              onSendDocument={handleSendDocument}
              onPreviewTemplate={handlePreviewTemplate}
            />

            <CreateTemplateModal
              isOpen={isCreateTemplateModalOpen}
              onClose={() => {
                setIsCreateTemplateModalOpen(false);
                setSelectedTemplate(null);
              }}
              onSave={handleSaveNewTemplate}
              initial={selectedTemplate}
            />

            <GenerateDocumentModal
              isOpen={isGenerateDocModalOpen}
              onClose={() => {
                setIsGenerateDocModalOpen(false);
                setSelectedTemplate(null);
              }}
              onGenerate={handleSaveGeneratedDocument}
              template={selectedTemplate}
            />

            <ViewDocumentModal
              isOpen={isViewDocModalOpen}
              onClose={() => {
                setIsViewDocModalOpen(false);
                setSelectedDocument(null);
              }}
              document={selectedDocument}
              onDownload={handleDownloadDocument}
              onSend={handleSendDocument}
            />

            <PreviewTemplateModal
              isOpen={isPreviewTemplateModalOpen}
              onClose={() => {
                setIsPreviewTemplateModalOpen(false);
                setSelectedTemplate(null);
              }}
              template={selectedTemplate}
            />
          </>
        )}

        {activeTab === 'e-signature' && (
          <LinkPanel
            intro="Signatures are captured on the proposal and the contract themselves, so the signed state, signer and audit trail stay with the record."
            links={[
              { href: '/cpq/proposals/signatures', label: 'Proposal signatures', text: 'Send, track and record proposal sign-off' },
              { href: '/cpq/contracts/execution', label: 'Contract execution', text: 'Countersign and execute contracts' },
              { href: '/cpq/workflow/approvals', label: 'Approval inbox', text: 'Pending approvals before signature' },
            ]}
          />
        )}

        {activeTab === 'margin-analysis' && (
          <>
            {guardrailsLoading && (
              <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
                Loading margin guardrails…
              </div>
            )}
            {guardrailsError && !guardrailsLoading && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {guardrailsError}
              </div>
            )}
            <MarginAnalysis
              quotes={quotes}
              guardrails={guardrails}
              targetMargin={targetMargin}
              onEditGuardrail={handleEditGuardrail}
              onToggleGuardrail={handleToggleGuardrail}
              onCreateGuardrail={handleCreateGuardrail}
              onViewQuote={handleViewQuote}
              onExportAnalysis={handleExportAnalysis}
            />

            <GuardrailModal
              isOpen={isGuardrailModalOpen}
              onClose={() => {
                setIsGuardrailModalOpen(false);
                setSelectedGuardrail(null);
              }}
              onSave={handleSaveGuardrail}
              guardrail={selectedGuardrail}
            />

            <ViewQuoteDetailModal
              isOpen={isViewQuoteModalOpen}
              onClose={() => {
                setIsViewQuoteModalOpen(false);
                setSelectedQuote(null);
              }}
              quote={selectedQuote}
              targetMargin={targetMargin}
            />

          </>
        )}
      </div>
    </div>
  );
}
