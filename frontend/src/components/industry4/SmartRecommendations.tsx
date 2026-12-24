'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import {
  Lightbulb,
  Calendar,
  Wrench,
  Banknote,
  Clock,
  CheckCircle,
  XCircle,
  Sparkles,
  Zap,
  ShoppingCart,
  Target,
  ArrowRight,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  Filter,
} from 'lucide-react';
import { currencySign } from '@/lib/currency';

// ============================================================================
// Types
// ============================================================================

export type RecommendationType = 'reorder' | 'scheduling' | 'maintenance' | 'efficiency' | 'quality' | 'cost';
export type RecommendationImpact = 'high' | 'medium' | 'low';
export type RecommendationStatus = 'pending' | 'accepted' | 'rejected' | 'implemented';

export interface Recommendation {
  id: string;
  type: RecommendationType;
  title: string;
  description: string;
  rationale: string;
  impact: RecommendationImpact;
  status: RecommendationStatus;
  estimatedSavings?: number;
  estimatedROI?: number;
  timeToImplement: string;
  confidence: number;
  affectedItems: string[];
  actions: {
    label: string;
    primary?: boolean;
  }[];
  generatedAt: Date;
  expiresAt?: Date; currency?: string;
}

export interface SmartRecommendationsProps {
  onRecommendationAction?: (recommendationId: string, action: string) => void;
  onFeedback?: (recommendationId: string, helpful: boolean) => void;
  /** Real recommendations (e.g. ai-insights of type recommendation). When given, no samples are shown. */
  data?: Recommendation[];
  /** Reloads recommendations from the source. */
  onRefresh?: () => void;
}

// ============================================================================
// Configuration
// ============================================================================

const typeConfig: Record<RecommendationType, {
  icon: React.ElementType;
  color: string;
  bgColor: string;
  label: string;
}> = {
  reorder: {
    icon: ShoppingCart,
    color: 'text-blue-600',
    bgColor: 'bg-blue-100',
    label: 'Reorder Point',
  },
  scheduling: {
    icon: Calendar,
    color: 'text-purple-600',
    bgColor: 'bg-purple-100',
    label: 'Scheduling',
  },
  maintenance: {
    icon: Wrench,
    color: 'text-orange-600',
    bgColor: 'bg-orange-100',
    label: 'Maintenance',
  },
  efficiency: {
    icon: Zap,
    color: 'text-yellow-600',
    bgColor: 'bg-yellow-100',
    label: 'Efficiency',
  },
  quality: {
    icon: Target,
    color: 'text-green-600',
    bgColor: 'bg-green-100',
    label: 'Quality',
  },
  cost: {
    icon: Banknote,
    color: 'text-emerald-600',
    bgColor: 'bg-emerald-100',
    label: 'Cost Reduction',
  },
};

const impactConfig: Record<RecommendationImpact, {
  color: string;
  bgColor: string;
  label: string;
}> = {
  high: { color: 'text-red-600', bgColor: 'bg-red-100', label: 'High Impact' },
  medium: { color: 'text-yellow-600', bgColor: 'bg-yellow-100', label: 'Medium Impact' },
  low: { color: 'text-green-600', bgColor: 'bg-green-100', label: 'Low Impact' },
};

const statusConfig: Record<RecommendationStatus, {
  color: string;
  bgColor: string;
  label: string;
  icon: React.ElementType;
}> = {
  pending: { color: 'text-gray-600', bgColor: 'bg-gray-100', label: 'Pending', icon: Clock },
  accepted: { color: 'text-blue-600', bgColor: 'bg-blue-100', label: 'Accepted', icon: CheckCircle },
  rejected: { color: 'text-red-600', bgColor: 'bg-red-100', label: 'Rejected', icon: XCircle },
  implemented: { color: 'text-green-600', bgColor: 'bg-green-100', label: 'Implemented', icon: CheckCircle },
};

// ============================================================================
// Recommendation Card Component
// ============================================================================

function RecommendationCard({
  recommendation,
  onAction,
  onFeedback,
}: {
  recommendation: Recommendation;
  onAction?: (action: string) => void;
  onFeedback?: (helpful: boolean) => void;
}) {
  const type = typeConfig[recommendation.type];
  const impact = impactConfig[recommendation.impact];
  const status = statusConfig[recommendation.status];
  const TypeIcon = type.icon;
  const StatusIcon = status.icon;

  const isExpired = recommendation.expiresAt && new Date() > recommendation.expiresAt;

  return (
    <div
      className={`bg-white dark:bg-gray-800 rounded-lg border-2 ${recommendation.impact === 'high' ? 'border-red-200' :
          recommendation.impact === 'medium' ? 'border-yellow-200' : 'border-gray-200 dark:border-gray-700'}  ${isExpired ? 'opacity-50' : ''}
      `}
    >
      {/* Header */}
      <div className="p-3 border-b border-gray-100 dark:border-gray-700">
        <div className="flex items-start gap-3">
          <div className="flex-shrink-0 text-gray-400">
            <TypeIcon className="h-4 w-4" />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className={`px-1.5 py-0.5 text-xs font-medium rounded ${type.bgColor} ${type.color}`}>
                {type.label}
              </span>
              <span className={`px-1.5 py-0.5 text-xs font-medium rounded ${impact.bgColor} ${impact.color}`}>
                {impact.label}
              </span>
              <span className={`px-1.5 py-0.5 text-xs font-medium rounded ${status.bgColor} ${status.color} flex items-center gap-1`}>
                <StatusIcon className="w-3 h-3" />
                {status.label}
              </span>
            </div>
            <h3 className="font-semibold text-gray-900 dark:text-white">{recommendation.title}</h3>
          </div>

          {/* Confidence */}
          <div className="text-right">
            <div className="flex items-center gap-1 text-xs text-gray-500">
              <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
              <span>{recommendation.confidence}% confident</span>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-3">
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">{recommendation.description}</p>

        {/* Rationale */}
        <div className="mb-2 p-3 bg-indigo-50 dark:bg-indigo-900/20 rounded-lg">
          <div className="flex items-center gap-2 mb-1">
            <Lightbulb className="w-4 h-4 text-indigo-600" />
            <span className="text-sm font-medium text-indigo-600">AI Rationale</span>
          </div>
          <p className="text-sm text-gray-700 dark:text-gray-300">{recommendation.rationale}</p>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-3 gap-2 mb-2">
          {recommendation.estimatedSavings && (
            <div className="p-2 bg-green-50 dark:bg-green-900/20 rounded-lg text-center">
              <p className="text-base font-semibold text-green-600">{currencySign(recommendation.currency)}{(recommendation.estimatedSavings ?? 0).toLocaleString()}</p>
              <p className="text-xs text-gray-500">Est. Savings</p>
            </div>
          )}
          {recommendation.estimatedROI && (
            <div className="p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg text-center">
              <p className="text-base font-semibold text-blue-600">{recommendation.estimatedROI}%</p>
              <p className="text-xs text-gray-500">Est. ROI</p>
            </div>
          )}
          <div className="p-2 bg-purple-50 dark:bg-purple-900/20 rounded-lg text-center">
            <p className="text-base font-semibold text-purple-600">{recommendation.timeToImplement}</p>
            <p className="text-xs text-gray-500">To Implement</p>
          </div>
        </div>

        {/* Affected Items */}
        {(recommendation.affectedItems ?? []).length > 0 && (
          <div className="mb-2">
            <p className="text-xs text-gray-500 mb-2">Affected Items:</p>
            <div className="flex flex-wrap gap-1">
              {(recommendation.affectedItems ?? []).map((item, index) => (
                <span
                  key={index}
                  className="px-2 py-1 text-xs bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Actions */}
        {recommendation.status === 'pending' && (
          <div className="flex gap-2">
            {(recommendation.actions ?? []).map((action, index) => (
              <button
                key={index}
                onClick={() => onAction?.(action.label)}
                className={`flex-1 py-2 px-4 rounded-lg font-medium text-sm transition-colors flex items-center justify-center gap-2 ${action.primary
                    ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300'
                  }
                `}
              >
                {action.label}
                {action.primary && <ArrowRight className="w-4 h-4" />}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-3 py-2 bg-gray-50 dark:bg-gray-700/50 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between">
        <span className="text-xs text-gray-500">
          Generated {recommendation.generatedAt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
          {recommendation.expiresAt && !isExpired && (
            <> | Expires {recommendation.expiresAt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</>
          )}
          {isExpired && <span className="text-red-500"> | Expired</span>}
        </span>

        {/* Feedback */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500">Helpful?</span>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onFeedback?.(true)}
            title="Yes, helpful"
          >
            <ThumbsUp className="hover:text-green-600" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onFeedback?.(false)}
            title="Not helpful"
          >
            <ThumbsDown className="hover:text-red-600" />
          </Button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Summary Stats Component
// ============================================================================

function SummaryStats({ recommendations }: { recommendations: Recommendation[] }) {
  const pending = recommendations.filter(r => r.status === 'pending').length;
  const totalSavings = recommendations
    .filter(r => r.status === 'implemented')
    .reduce((sum, r) => sum + (r.estimatedSavings || 0), 0);
  const avgConfidence = Math.round(
    recommendations.reduce((sum, r) => sum + (Number(r.confidence) || 0), 0) / (recommendations.length || 1)
  );

  return (
    <div className="grid grid-cols-4 gap-2 mb-2">
      <div className="dark:bg-indigo-900/20 rounded-lg px-3 py-2 bg-white border border-gray-200">
        <p className="text-xl font-semibold text-gray-900">{recommendations.length}</p>
        <p className="text-sm text-gray-600">Total Suggestions</p>
      </div>
      <div className="dark:bg-yellow-900/20 rounded-lg px-3 py-2 bg-white border border-gray-200">
        <p className="text-xl font-semibold text-gray-900">{pending}</p>
        <p className="text-sm text-gray-600">Awaiting Action</p>
      </div>
      <div className="dark:bg-green-900/20 rounded-lg px-3 py-2 bg-white border border-gray-200">
        <p className="text-xl font-semibold text-gray-900">{currencySign()}{totalSavings.toLocaleString()}</p>
        <p className="text-sm text-gray-600">Realized Savings</p>
      </div>
      <div className="dark:bg-purple-900/20 rounded-lg px-3 py-2 bg-white border border-gray-200">
        <p className="text-xl font-semibold text-gray-900">{avgConfidence}%</p>
        <p className="text-sm text-gray-600">Avg Confidence</p>
      </div>
    </div>
  );
}

// ============================================================================
// Smart Recommendations Component
// ============================================================================

export function SmartRecommendations({
  onRecommendationAction,
  onFeedback,
  data,
  onRefresh,
}: SmartRecommendationsProps) {
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [filter, setFilter] = useState<RecommendationType | 'all'>('all');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setRecommendations(data ?? []);
    setIsLoading(false);
  }, [data]);

  // Filter recommendations
  const filteredRecommendations = recommendations.filter(r =>
    filter === 'all' ? true : r.type === filter
  );

  // Handle action
  const handleAction = (recommendationId: string, action: string) => {
    if (action === 'Dismiss') {
      setRecommendations(prev =>
        prev.map(r => r.id === recommendationId ? { ...r, status: 'rejected' as RecommendationStatus } : r)
      );
    } else if (action.includes('Apply') || action.includes('Optimize') || action.includes('Schedule')) {
      setRecommendations(prev =>
        prev.map(r => r.id === recommendationId ? { ...r, status: 'accepted' as RecommendationStatus } : r)
      );
    }
    onRecommendationAction?.(recommendationId, action);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="w-5 h-5 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
      {/* Header */}
      <div className="px-3 py-2 bg-white border-b border-gray-200 text-gray-900">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold">Smart Recommendations</h2>
              <p className="text-sm text-gray-600">Optimization suggestions</p>
            </div>
          </div>

          <Button variant="ghost" size="icon" onClick={onRefresh} disabled={!onRefresh} aria-label="Refresh recommendations">
            <RefreshCw />
          </Button>
        </div>
      </div>

      <div className="p-3">
        {/* Summary Stats */}
        <SummaryStats recommendations={recommendations} />

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <Filter className="w-4 h-4 text-gray-400" />
          <button
            onClick={() => setFilter('all')}
            className={`px-1.5 py-0.5 rounded text-xs font-medium transition-colors ${
              filter === 'all'
                ? 'bg-gray-800 text-white'
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            All
          </button>
          {(Object.keys(typeConfig) as RecommendationType[]).map(type => {
            const config = typeConfig[type];
            return (
              <button
                key={type}
                onClick={() => setFilter(type)}
                className={`px-1.5 py-0.5 rounded text-xs font-medium transition-colors ${
                  filter === type
                    ? `${config.bgColor} ${config.color}`
                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                }`}
              >
                {config.label}
              </button>
            );
          })}
        </div>

        {/* Recommendations List */}
        <div className="space-y-2 max-h-[600px] overflow-y-auto">
          {filteredRecommendations.map(recommendation => (
            <RecommendationCard
              key={recommendation.id}
              recommendation={recommendation}
              onAction={(action) => handleAction(recommendation.id, action)}
              onFeedback={(helpful) => onFeedback?.(recommendation.id, helpful)}
            />
          ))}

          {filteredRecommendations.length === 0 && (
            <div className="text-center py-6 text-gray-500">
              <Lightbulb className="w-5 h-5 mb-3 text-gray-300" />
              <p>No recommendations for this category</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default SmartRecommendations;
