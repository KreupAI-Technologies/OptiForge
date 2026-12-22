'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Brain,
  AlertTriangle,
  LineChart,
  Lightbulb,
  Search,
  Sparkles,
  Settings,
  Download,
  RefreshCw,
  TrendingUp,
  Target,
  Activity,
  Zap,
} from 'lucide-react';
import { AIInsightsPanel, MLPrediction } from '@/components/industry4/AIInsightsPanel';
import { AnomalyDetection, Anomaly } from '@/components/industry4/AnomalyDetection';
import { PredictiveQualityCharts, QualityMetric } from '@/components/industry4/PredictiveQualityCharts';
import { SmartRecommendations, Recommendation } from '@/components/industry4/SmartRecommendations';
import { NaturalLanguageQuery } from '@/components/industry4/NaturalLanguageQuery';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { ProductionAdvancedService as api } from '@/services/production/production-advanced.service';
import { exportToCsv } from '@/lib/export';
import { NoticeBar, avg, useActionRunner, useApiList } from '@/components/production/advanced/shared';
import { toAnomalies, toInsights, toRecommendations } from '@/components/production/advanced/industry4-mappers';
import { qualityForecastView } from '@/components/industry4/quality-forecast-insights';
import { answerProductionQuery } from '@/components/production/advanced/production-query';

// ============================================================================
// Types
// ============================================================================

type ViewMode = 'overview' | 'ai-insights' | 'anomalies' | 'quality' | 'recommendations' | 'ask-ai';

// ============================================================================
// Quick Stats Component
// ============================================================================

function QuickStats({ insights, anomalies, oee, recommendations }: { insights: MLPrediction[]; anomalies: Anomaly[]; oee: number | null; recommendations: Recommendation[] }) {
  const active = anomalies.filter((a) => !a.autoResolved);
  const stats = [
    { label: 'AI Insights', value: String(insights.length), trend: `${insights.filter((i) => i.priority === 'high').length} high priority`, color: 'text-indigo-600', icon: Brain },
    { label: 'Active Anomalies', value: String(active.length), trend: `${active.filter((a) => a.severity === 'critical').length} critical`, color: 'text-red-600', icon: AlertTriangle },
    { label: 'Average OEE', value: oee == null ? '—' : `${oee.toFixed(1)}%`, trend: 'from OEE records', color: 'text-green-600', icon: Target },
    { label: 'Recommendations', value: String(recommendations.length), trend: `${recommendations.filter((r) => r.status === 'pending').length} pending`, color: 'text-amber-600', icon: Lightbulb },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
      {stats.map((stat, index) => {
        const Icon = stat.icon;
        return (
          <Card key={index}>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">{stat.label}</p>
                  <p className={`text-2xl font-bold ${stat.color}`}>{stat.value}</p>
                  <p className="text-xs text-gray-400 mt-1">{stat.trend}</p>
                </div>
                <div className={`p-3 rounded-lg bg-gray-100 dark:bg-gray-700`}>
                  <Icon className={`w-6 h-6 ${stat.color}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

// ============================================================================
// View Selector Component
// ============================================================================

function ViewSelector({
  currentView,
  onViewChange,
}: {
  currentView: ViewMode;
  onViewChange: (view: ViewMode) => void;
}) {
  const views: { id: ViewMode; label: string; icon: React.ElementType }[] = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'ai-insights', label: 'AI Insights', icon: Brain },
    { id: 'anomalies', label: 'Anomalies', icon: AlertTriangle },
    { id: 'quality', label: 'Quality Forecast', icon: LineChart },
    { id: 'recommendations', label: 'Recommendations', icon: Lightbulb },
    { id: 'ask-ai', label: 'Ask AI', icon: Search },
  ];

  return (
    <div className="flex flex-wrap gap-2">
      {views.map(view => {
        const Icon = view.icon;
        const isActive = currentView === view.id;
        return (
          <button
            key={view.id}
            onClick={() => onViewChange(view.id)}
            className={`
              flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-colors
              ${isActive
                ? 'bg-indigo-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600'
              }
            `}
          >
            <Icon className="w-4 h-4" />
            {view.label}
          </button>
        );
      })}
    </div>
  );
}

// ============================================================================
// Main Smart Analytics Page
// ============================================================================

export default function SmartAnalyticsPage() {
  const router = useRouter();
  const [currentView, setCurrentView] = useState<ViewMode>('overview');

  // Live OEE records (primary data list) — fetched from the NestJS domain backend.
  const [oeeRecords, setOeeRecords] = useState<any[]>([]);
  const [oeeLoading, setOeeLoading] = useState<boolean>(true);
  const [oeeError, setOeeError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setOeeLoading(true);
      setOeeError(null);
      try {
        const raw = await ProductionOrphanService.getOeeRecords();
        if (!cancelled) setOeeRecords(Array.isArray(raw) ? raw : []);
      } catch (err) {
        if (!cancelled) {
          setOeeError(err instanceof Error ? err.message : 'Failed to load OEE records');
          setOeeRecords([]);
        }
      } finally {
        if (!cancelled) setOeeLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const aiInsights = useApiList(() => api.getAiInsights());
  const anomalyRecords = useApiList(() => api.getAnomalies());
  const insights = useMemo(() => toInsights(aiInsights.items), [aiInsights.items]);
  const recommendations = useMemo(() => toRecommendations(aiInsights.items), [aiInsights.items]);
  const anomalies = useMemo(() => toAnomalies(anomalyRecords.items), [anomalyRecords.items]);
  const qualityForecasts = useApiList(() => api.getQualityForecasts());
  const quality = useMemo(() => qualityForecastView(qualityForecasts.items), [qualityForecasts.items]);
  const qualitySource = quality.forecast
    ? `${quality.forecast.number} ${quality.forecast.title} · ${quality.forecast.start} to ${quality.forecast.end} (${quality.forecast.status})`
    : 'Quality forecasts';
  const [detail, setDetail] = useState<{ title: string; text: string } | null>(null);
  const { notice, setNotice, run } = useActionRunner(async () => {
    await Promise.all([aiInsights.reload(), anomalyRecords.reload()]);
  });

  // Event handlers
  const handleInsightClick = (insight: MLPrediction) => {
    const raw = (aiInsights.items ?? []).find((r: any) => r.id === insight.id);
    if (raw?.status === 'new') {
      run(insight.id, () => api.acknowledgeInsight(insight.id), `Insight "${insight.title}" acknowledged.`);
    }
  };

  const handleInsightAction = (insightId: string, action: string) =>
    run(insightId, () => api.actOnInsight(insightId, action), `Recorded action: ${action}.`);

  const handleAnomalyClick = (anomaly: Anomaly) => {
    setDetail({ title: anomaly.source, text: `${anomaly.description} Value ${anomaly.value} vs expected ${anomaly.expectedValue} (${Number(anomaly.deviationPercent ?? 0).toFixed(1)}%).` });
  };

  const handleAnomalyAcknowledge = (anomalyId: string) =>
    run(anomalyId, () => api.investigateAnomaly(anomalyId), 'Anomaly moved to investigation.');

  const handleQualityMetricClick = (metric: QualityMetric) => {
    setDetail({ title: metric.name, text: `Current ${metric.currentValue}${metric.unit}, predicted ${metric.predictedValue}${metric.unit}, target ${metric.target}${metric.unit}.` });
  };

  const handleRecommendationAction = (recommendationId: string, action: string) =>
    /reject|dismiss|ignore/i.test(action)
      ? run(recommendationId, () => api.dismissInsight(recommendationId), 'Recommendation dismissed.')
      : run(recommendationId, () => api.actOnInsight(recommendationId, action), `Recorded action: ${action}.`);

  const handleRecommendationFeedback = (recommendationId: string, helpful: boolean) =>
    run(recommendationId, () => api.insightFeedback(recommendationId, helpful), 'Thanks, feedback saved.');

  const handleExport = () =>
    exportToCsv('ai-insights', (aiInsights.items ?? []).map((r: any) => ({
      number: r.insightNumber,
      type: r.insightType,
      category: r.category,
      priority: r.priority,
      status: r.status,
      confidence: r.confidenceScore,
      title: r.title,
      generatedAt: r.generatedAt,
    })));

  const oeeAvg = avg(oeeRecords.map((r: any) => r.oee));

  const renderContent = () => {
    switch (currentView) {
      case 'ai-insights':
        return (
          <AIInsightsPanel
            data={insights}
            onRefresh={aiInsights.reload}
            onInsightClick={handleInsightClick}
            onActionClick={handleInsightAction}
            refreshInterval={30000}
          />
        );

      case 'anomalies':
        return (
          <AnomalyDetection
            data={anomalies}
            onAnomalyClick={handleAnomalyClick}
            onAcknowledge={handleAnomalyAcknowledge}
          />
        );

      case 'quality':
        return (
          <PredictiveQualityCharts
            metrics={quality.metrics}
            sourceLabel={qualitySource}
            loading={qualityForecasts.loading}
            onMetricClick={handleQualityMetricClick}
          />
        );

      case 'recommendations':
        return (
          <SmartRecommendations
            data={recommendations}
            onRefresh={aiInsights.reload}
            onRecommendationAction={handleRecommendationAction}
            onFeedback={handleRecommendationFeedback}
          />
        );

      case 'ask-ai':
        return (
          <NaturalLanguageQuery
            answer={answerProductionQuery}
            placeholder="Ask anything about your production data..."
          />
        );

      default:
        // Overview - show all components in a compact layout
        return (
          <div className="space-y-3">
            {/* Live OEE Records — primary data list from the backend */}
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                    Live OEE Records
                  </h2>
                  {!oeeLoading && !oeeError && (
                    <span className="text-xs text-gray-400">
                      {oeeRecords.length} record{oeeRecords.length === 1 ? '' : 's'}
                    </span>
                  )}
                </div>

                {oeeLoading && (
                  <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Loading OEE records…
                  </div>
                )}

                {oeeError && !oeeLoading && (
                  <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                    <AlertTriangle className="w-4 h-4" />
                    {oeeError}
                  </div>
                )}

                {!oeeLoading && !oeeError && oeeRecords.length === 0 && (
                  <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
                    No OEE records
                  </div>
                )}

                {!oeeLoading && !oeeError && oeeRecords.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-200 dark:border-gray-700 text-left text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
                          <th className="px-3 py-2 font-medium">Work Center / Line</th>
                          <th className="px-3 py-2 font-medium">OEE</th>
                          <th className="px-3 py-2 font-medium">Availability</th>
                          <th className="px-3 py-2 font-medium">Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {oeeRecords.map((r: any, i: number) => (
                          <tr
                            key={r?.id ?? i}
                            className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50"
                          >
                            <td className="px-3 py-2 text-gray-900 dark:text-gray-100">
                              {r?.workCenterName ?? r?.productionLineName ?? r?.id ?? '—'}
                            </td>
                            <td className="px-3 py-2 text-gray-700 dark:text-gray-300">
                              {r?.oee ?? '—'}
                            </td>
                            <td className="px-3 py-2 text-gray-700 dark:text-gray-300">
                              {r?.availability ?? '—'}
                            </td>
                            <td className="px-3 py-2 text-gray-700 dark:text-gray-300">
                              {r?.recordDate ?? '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Natural Language Query - Featured */}
            <NaturalLanguageQuery
              answer={answerProductionQuery}
              placeholder="Ask AI: Show me defect trends, OEE analysis, maintenance needs..."
            />

            {/* AI Insights and Anomalies */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
              <AIInsightsPanel
                data={insights}
                onRefresh={aiInsights.reload}
                onInsightClick={handleInsightClick}
                onActionClick={handleInsightAction}
                refreshInterval={60000}
              />
              <AnomalyDetection
            data={anomalies}
                onAnomalyClick={handleAnomalyClick}
                onAcknowledge={handleAnomalyAcknowledge}
              />
            </div>

            {/* Quality Charts */}
            <PredictiveQualityCharts
            metrics={quality.metrics}
            sourceLabel={qualitySource}
            loading={qualityForecasts.loading}
            onMetricClick={handleQualityMetricClick}
          />

            {/* Recommendations */}
            <SmartRecommendations
            data={recommendations}
            onRefresh={aiInsights.reload}
              onRecommendationAction={handleRecommendationAction}
              onFeedback={handleRecommendationFeedback}
            />
          </div>
        );
    }
  };

  return (
    <div className="w-full py-2 space-y-3 max-w-full px-4">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-violet-600 to-indigo-600 rounded-lg flex items-center justify-center">
              <Sparkles className="w-6 h-6 text-white" />
            </div>
            Smart Analytics & AI
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 ml-13">
            Machine learning predictions, anomaly detection, and intelligent recommendations
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="w-4 h-4 mr-2" />
            Export
          </Button>

          <Button variant="outline" size="sm" onClick={() => router.push('/production/analytics')} aria-label="Production analytics">
            <Settings className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Quick Stats */}
      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      <QuickStats insights={insights} anomalies={anomalies} oee={oeeAvg} recommendations={recommendations} />

      {detail && (
        <Card>
          <CardContent className="pt-4 flex items-start justify-between gap-2">
            <div>
              <p className="font-semibold text-gray-900 dark:text-white">{detail.title}</p>
              <p className="text-sm text-gray-600 dark:text-gray-300">{detail.text}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setDetail(null)}>Close</Button>
          </CardContent>
        </Card>
      )}

      {/* View Selector */}
      <div className="flex items-center justify-between">
        <ViewSelector currentView={currentView} onViewChange={setCurrentView} />

        <Button variant="outline" size="sm" onClick={() => { aiInsights.reload(); anomalyRecords.reload(); }}>
          <RefreshCw className="w-4 h-4 mr-2" /> Refresh
        </Button>
      </div>

      {/* Main Content */}
      <div className="min-h-[600px]">
        {renderContent()}
      </div>
    </div>
  );
}
