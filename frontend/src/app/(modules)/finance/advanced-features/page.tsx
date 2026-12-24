'use client';

import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Globe,
  Shield,
  CheckCircle,
  Wallet,
  TrendingUp,
  Lock,
  Calculator,
  AlertCircle,
  type LucideIcon
} from 'lucide-react';
import { FinanceService } from '@/services/finance.service';
import {
  AuditTrailPanel,
  CashForecastPanel,
  CompliancePanel,
  ConsolidationPanel,
  ControlsPanel,
  GeneralLedgerPanel,
  TreasuryPanel,
} from '@/components/finance/advanced/FeaturePanels';

type FeatureId =
  | 'general-ledger'
  | 'consolidation'
  | 'audit-trail'
  | 'compliance'
  | 'treasury'
  | 'cash-forecast'
  | 'controls';

const PANELS: Record<FeatureId, React.ComponentType> = {
  'general-ledger': GeneralLedgerPanel,
  consolidation: ConsolidationPanel,
  'audit-trail': AuditTrailPanel,
  compliance: CompliancePanel,
  treasury: TreasuryPanel,
  'cash-forecast': CashForecastPanel,
  controls: ControlsPanel,
};

/** The key of a tab as the feature table stores it (general_ledger, cash_forecasting). */
const SWITCH_KEYS: Record<FeatureId, string> = {
  'general-ledger': 'general_ledger',
  consolidation: 'consolidation',
  'audit-trail': 'audit_trail',
  compliance: 'compliance',
  treasury: 'treasury',
  'cash-forecast': 'cash_forecasting',
  controls: 'controls',
};

/** Features switched off for the company are hidden; one without a switch is shown. */
const isSwitchedOff = (toggles: any[], id: FeatureId) =>
  toggles.some((t) => [id, SWITCH_KEYS[id]].includes(t.featureKey) && t.isEnabled === false);

export default function FinanceAdvancedFeaturesPage() {
  const [activeTab, setActiveTab] = useState<FeatureId>('general-ledger');

  const [featureToggles, setFeatureToggles] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await FinanceService.getAdvancedFeatures();
        if (cancelled) return;
        setFeatureToggles(Array.isArray(raw) ? raw : []);
      } catch (err: any) {
        if (!cancelled) setLoadError(err?.message || 'Failed to load advanced features');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const allFeatures: Array<{
    id: FeatureId;
    name: string;
    icon: LucideIcon;
    color: string;
    bg: string;
  }> = [
    { id: 'general-ledger', name: 'General Ledger & Journals', icon: BookOpen, color: 'text-blue-600', bg: 'bg-blue-50' },
    { id: 'consolidation', name: 'Multi-Entity Consolidation', icon: Globe, color: 'text-indigo-600', bg: 'bg-indigo-50' },
    { id: 'audit-trail', name: 'Advanced Audit Trail', icon: Shield, color: 'text-purple-600', bg: 'bg-purple-50' },
    { id: 'compliance', name: 'Compliance Automation', icon: CheckCircle, color: 'text-green-600', bg: 'bg-green-50' },
    { id: 'treasury', name: 'Treasury Management', icon: Wallet, color: 'text-emerald-600', bg: 'bg-emerald-50' },
    { id: 'cash-forecast', name: 'Predictive Cash Forecasting', icon: TrendingUp, color: 'text-cyan-600', bg: 'bg-cyan-50' },
    { id: 'controls', name: 'Financial Controls', icon: Lock, color: 'text-red-600', bg: 'bg-red-50' }
  ];

  const features = allFeatures.filter((feature) => !isSwitchedOff(featureToggles, feature.id));

  const getFeatureDescription = (id: FeatureId) => {
    const descriptions: Record<FeatureId, string> = {
      'general-ledger': 'Trial balance and journal entries from the posted ledger.',
      'consolidation': 'Transactions between the group entities, and what is left to settle and eliminate.',
      'audit-trail': 'Who changed which finance document, when, and what changed.',
      'compliance': 'GST and TDS returns with their due dates and acknowledgements.',
      'treasury': 'Bank balances and investments.',
      'cash-forecast': 'Expected cash for the next 90 days, week by week, and saved scenarios.',
      'controls': 'Alert rules and approval workflows for finance.'
    };
    return descriptions[id];
  };

  const activeFeature = features.find((f) => f.id === activeTab) ?? features[0];
  const ActivePanel = activeFeature && PANELS[activeFeature.id];
  const HeaderIcon = activeFeature?.icon || Calculator;

  return (
    <div className="w-full h-screen overflow-hidden bg-white border border-gray-200">
      <div className="h-full flex flex-col px-2 py-2">
        {/* Header */}
        <div className="mb-2 flex-shrink-0">
          <h1 className="text-xl font-semibold text-gray-900 mb-1">Finance Advanced Features</h1>
          <p className="text-sm text-gray-600">
            Financial management tools for accounting, compliance, and treasury operations
          </p>
          {isLoading && (
            <div className="mt-2 bg-blue-50 border border-blue-200 rounded-lg p-2 text-sm text-blue-700">
              Loading…
            </div>
          )}
          {loadError && !isLoading && (
            <div className="mt-2 bg-red-50 border border-red-200 rounded-lg p-2 text-sm text-red-700 flex items-center">
              <AlertCircle className="h-4 w-4 mr-1" />
              {loadError}
            </div>
          )}
        </div>

        {/* Feature Tabs */}
        <div className="bg-white rounded-lg border border-gray-200 mb-2 overflow-hidden flex-shrink-0">
          <div className="border-b border-gray-200 p-2 bg-gray-50">
            <div className="flex gap-2 overflow-x-auto">
              {features.map((feature) => {
                const Icon = feature.icon;
                return (
                  <button
                    key={feature.id}
                    onClick={() => setActiveTab(feature.id)}
                    className={`flex items-center gap-2 px-4 py-3 rounded-lg font-medium text-sm whitespace-nowrap ${
                      activeFeature?.id === feature.id
                        ? `${feature.bg} ${feature.color} `
                        : 'text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {feature.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Feature Description */}
          <div className="p-3 bg-white border-b border-gray-200">
            <div className="flex items-start gap-3">
              <div className={`p-2 rounded-lg ${activeFeature?.bg}`}>
                <HeaderIcon className={`w-6 h-6 ${activeFeature?.color}`} />
              </div>
              <div>
                <h2 className="text-base font-semibold text-gray-900 mb-1">
                  {activeFeature?.name}
                </h2>
                <p className="text-sm text-gray-600">{activeFeature && getFeatureDescription(activeFeature.id)}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Feature Content */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 flex-1 overflow-auto">
          {!isLoading && ActivePanel && <ActivePanel key={activeFeature.id} />}
        </div>
      </div>
    </div>
  );
}
