'use client';

import React, { useState, useMemo } from 'react';
import { exportToCsv } from '@/lib/export';
import { lookup } from '@/lib/lookup';

// Types
export type KPICategory = 'carbon' | 'energy' | 'water' | 'waste' | 'social' | 'governance';
export type KPIStatus = 'on_track' | 'at_risk' | 'behind' | 'exceeded';
export type Period = 'monthly' | 'quarterly' | 'yearly';

export interface SustainabilityKPI {
  id: string;
  name: string;
  category: KPICategory;
  current: number;
  target: number;
  unit: string;
  status: KPIStatus;
  trend: number; // percentage change
  description: string;
}

export interface ESGScore {
  environmental: number;
  social: number;
  governance: number;
  overall: number;
}

export interface PeriodData {
  period: string;
  score: number;
  target: number;
}

export interface SustainabilityInitiative {
  id: string;
  name: string;
  category: 'environmental' | 'social' | 'governance';
  status: 'planned' | 'in_progress' | 'completed';
  impact?: string;
}

export interface SustainabilityCertification {
  name: string;
  issuer?: string;
  status: 'active' | 'pending' | 'expired';
  validUntil?: Date | null;
}

export interface SustainabilityScorecardProps {
  /** Initiatives of the latest ESG score; "View Actions" lists them per KPI pillar. */
  initiatives?: SustainabilityInitiative[];
  certifications?: SustainabilityCertification[];
  reportTitle?: string;
  executiveSummary?: string;
  kpis?: SustainabilityKPI[];
  esgScore?: ESGScore;
  historicalData?: PeriodData[];
  selectedPeriod?: Period;
  onPeriodChange?: (period: Period) => void;
  onKPIClick?: (kpi: SustainabilityKPI) => void;
  className?: string;
}

// Configuration
const categoryConfig: Record<KPICategory, { name: string; icon: string; color: string }> = {
  carbon: { name: 'Carbon Emissions', icon: '🌍', color: 'green' },
  energy: { name: 'Energy', icon: '⚡', color: 'yellow' },
  water: { name: 'Water', icon: '💧', color: 'cyan' },
  waste: { name: 'Waste', icon: '♻️', color: 'purple' },
  social: { name: 'Social', icon: '👥', color: 'blue' },
  governance: { name: 'Governance', icon: '⚖️', color: 'indigo' },
};

const statusConfig: Record<KPIStatus, { name: string; color: string; bgColor: string }> = {
  exceeded: { name: 'Exceeded', color: 'text-green-400', bgColor: 'bg-green-600' },
  on_track: { name: 'On Track', color: 'text-blue-400', bgColor: 'bg-blue-600' },
  at_risk: { name: 'At Risk', color: 'text-yellow-400', bgColor: 'bg-yellow-600' },
  behind: { name: 'Behind', color: 'text-red-400', bgColor: 'bg-red-600' },
};

const EMPTY_SCORE: ESGScore = { environmental: 0, social: 0, governance: 0, overall: 0 };

const pillarOf = (category: KPICategory): SustainabilityInitiative['category'] =>
  category === 'social' ? 'social' : category === 'governance' ? 'governance' : 'environmental';

export function SustainabilityScorecard({
  kpis: initialKPIs,
  esgScore: initialESGScore,
  historicalData: initialHistoricalData,
  selectedPeriod = 'quarterly',
  onPeriodChange,
  onKPIClick,
  initiatives = [],
  certifications = [],
  reportTitle,
  executiveSummary,
  className = '',
}: SustainabilityScorecardProps) {
  const [actionsFor, setActionsFor] = useState<string | null>(null);
  const [view, setView] = useState<'overview' | 'kpis' | 'trends' | 'report'>('overview');
  const [period, setPeriod] = useState<Period>(selectedPeriod);
  const [selectedCategory, setSelectedCategory] = useState<KPICategory | 'all'>('all');

  const kpis = useMemo(() => initialKPIs ?? [], [initialKPIs]);
  const esgScore = initialESGScore ?? EMPTY_SCORE;
  const historicalData = useMemo(() => initialHistoricalData ?? [], [initialHistoricalData]);
  const scoreChange = historicalData.length >= 2
    ? historicalData[historicalData.length - 1].score - historicalData[historicalData.length - 2].score
    : null;

  const exportReport = () => {
    exportToCsv('sustainability-scorecard', kpis.map(k => ({
      KPI: k.name,
      Category: lookup(categoryConfig, k.category).name,
      Current: k.current,
      Target: k.target,
      Unit: k.unit,
      Status: lookup(statusConfig, k.status).name,
      'Trend %': k.trend,
    })));
  };

  const filteredKPIs = useMemo(() => {
    if (selectedCategory === 'all') return kpis;
    return kpis.filter(k => k.category === selectedCategory);
  }, [kpis, selectedCategory]);

  const kpisByStatus = useMemo(() => ({
    exceeded: kpis.filter(k => k.status === 'exceeded').length,
    on_track: kpis.filter(k => k.status === 'on_track').length,
    at_risk: kpis.filter(k => k.status === 'at_risk').length,
    behind: kpis.filter(k => k.status === 'behind').length,
  }), [kpis]);

  const handlePeriodChange = (newPeriod: Period) => {
    setPeriod(newPeriod);
    onPeriodChange?.(newPeriod);
  };

  const getColorClass = (color: string) => {
    const colors: Record<string, { bg: string; text: string; border: string }> = {
      green: { bg: 'bg-green-600', text: 'text-green-400', border: 'border-green-600' },
      yellow: { bg: 'bg-yellow-600', text: 'text-yellow-400', border: 'border-yellow-600' },
      cyan: { bg: 'bg-cyan-600', text: 'text-cyan-400', border: 'border-cyan-600' },
      purple: { bg: 'bg-purple-600', text: 'text-purple-400', border: 'border-purple-600' },
      blue: { bg: 'bg-blue-600', text: 'text-blue-400', border: 'border-blue-600' },
      indigo: { bg: 'bg-indigo-600', text: 'text-indigo-400', border: 'border-indigo-600' },
    };
    return colors[color] || colors.green;
  };

  const renderOverview = () => (
    <div className="space-y-3">
      {/* ESG Score Overview */}
      <div className="grid grid-cols-4 gap-2">
        <div className="col-span-1 bg-gradient-to-br from-green-900/50 to-green-800/30 border border-green-600 rounded-xl p-3 text-center">
          <div className="relative w-32 h-32 mb-2">
            <svg viewBox="0 0 100 100" className="w-full h-full transform -rotate-90">
              <circle cx="50" cy="50" r="40" fill="none" stroke="#374151" strokeWidth="10" />
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke="#22c55e"
                strokeWidth="10"
                strokeDasharray={`${esgScore.overall * 2.51} 251`}
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-4xl font-bold text-white">{esgScore.overall}</span>
              <span className="text-sm text-gray-400">/100</span>
            </div>
          </div>
          <p className="text-xl font-bold text-white">Overall ESG Score</p>
          {scoreChange !== null && (
            <p className={`text-sm ${scoreChange >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {scoreChange > 0 ? '+' : ''}{scoreChange} points vs previous {period === 'yearly' ? 'year' : period === 'quarterly' ? 'quarter' : 'month'}
            </p>
          )}
        </div>

        <div className="col-span-3 bg-gray-800 rounded-xl p-3">
          <h3 className="text-lg font-semibold text-white mb-2">ESG Pillar Scores</h3>
          <div className="space-y-2">
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🌱</span>
                  <span className="text-white font-medium">Environmental</span>
                </div>
                <span className="text-green-400 font-bold">{esgScore.environmental}/100</span>
              </div>
              <div className="h-4 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-green-600 to-green-400 rounded-full"
                  style={{ width: `${esgScore.environmental}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-xl">👥</span>
                  <span className="text-white font-medium">Social</span>
                </div>
                <span className="text-blue-400 font-bold">{esgScore.social}/100</span>
              </div>
              <div className="h-4 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-600 to-blue-400 rounded-full"
                  style={{ width: `${esgScore.social}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-xl">⚖️</span>
                  <span className="text-white font-medium">Governance</span>
                </div>
                <span className="text-indigo-400 font-bold">{esgScore.governance}/100</span>
              </div>
              <div className="h-4 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-indigo-600 to-indigo-400 rounded-full"
                  style={{ width: `${esgScore.governance}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Status Summary */}
      <div className="grid grid-cols-4 gap-2">
        {Object.entries(statusConfig).map(([status, config]) => (
          <div key={status} className={`bg-gray-800 rounded-lg p-3 border-l-4 ${(config.bgColor ?? '').replace('bg-', 'border-')}`}>
            <div className="flex items-center justify-between">
              <span className={`text-3xl font-bold ${config.color}`}>
                {kpisByStatus[status as KPIStatus]}
              </span>
              <span className={`px-2 py-1 rounded text-xs font-medium ${config.bgColor} text-white`}>
                {config.name}
              </span>
            </div>
            <p className="text-gray-400 text-sm mt-1">KPIs {(config.name ?? '').toLowerCase()}</p>
          </div>
        ))}
      </div>

      {/* Score Trend Chart */}
      <div className="bg-gray-800 rounded-lg p-3">
        <h3 className="text-lg font-semibold text-white mb-2">ESG Score Trend</h3>
        <div className="h-48 flex items-end gap-2 px-4">
          {historicalData.map((data, i) => {
            const scoreHeight = (data.score / 100) * 100;
            const targetHeight = (data.target / 100) * 100;
            const isAboveTarget = data.score >= data.target;

            return (
              <div key={i} className="flex-1 flex flex-col items-center gap-2">
                <div className="w-full flex items-end justify-center gap-1 h-40 relative">
                  <div
                    className={`w-8 rounded-t ${isAboveTarget ? 'bg-green-600' : 'bg-yellow-600'}`}
                    style={{ height: `${scoreHeight}%` }}
                  />
                  <div
                    className="absolute w-full h-0.5 bg-white/30"
                    style={{ bottom: `${targetHeight}%` }}
                  />
                </div>
                <span className="text-xs text-gray-400">{data.period}</span>
                <span className="text-sm text-white font-medium">{data.score}</span>
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-center gap-3 mt-4 pt-4 border-t border-gray-700">
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-green-600 rounded" />
            <span className="text-sm text-gray-400">Above Target</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-yellow-600 rounded" />
            <span className="text-sm text-gray-400">Below Target</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-0.5 bg-white/30" />
            <span className="text-sm text-gray-400">Target Line</span>
          </div>
        </div>
      </div>
    </div>
  );

  const renderKPIs = () => (
    <div className="space-y-2">
      {/* Category Filter */}
      <div className="flex gap-2 flex-wrap">
        <button
          onClick={() => setSelectedCategory('all')}
          className={`px-4 py-2 rounded-lg font-medium transition-colors ${
            selectedCategory === 'all' ? 'bg-green-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'
          }`}
        >
          All
        </button>
        {Object.entries(categoryConfig).map(([cat, config]) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat as KPICategory)}
            className={`px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2 ${
              selectedCategory === cat ? 'bg-green-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'
            }`}
          >
            <span>{config.icon}</span>
            {config.name}
          </button>
        ))}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-2">
        {filteredKPIs.map(kpi => {
          const catConfig = lookup(categoryConfig, kpi.category);
          const statConfig = lookup(statusConfig, kpi.status);
          const colors = getColorClass(catConfig.color);
          const progress = (kpi.current / kpi.target) * 100;

          return (
            <div
              key={kpi.id}
              className={`bg-gray-800 rounded-lg p-3 cursor-pointer hover:bg-gray-750 transition-colors border-l-4 ${colors.border}`}
              onClick={() => onKPIClick?.(kpi)}
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xl">{catConfig.icon}</span>
                  <div>
                    <p className="text-white font-medium">{kpi.name}</p>
                    <p className="text-xs text-gray-400">{kpi.description}</p>
                  </div>
                </div>
                <span className={`px-2 py-1 rounded text-xs font-medium ${statConfig.bgColor} text-white`}>
                  {statConfig.name}
                </span>
              </div>

              <div className="flex items-end justify-between mb-2">
                <div>
                  <p className="text-3xl font-bold text-white">{kpi.current}</p>
                  <p className="text-sm text-gray-400">{kpi.unit}</p>
                </div>
                <div className="text-right">
                  <p className={`text-lg font-medium ${kpi.trend < 0 ? 'text-green-400' : 'text-red-400'}`}>
                    {kpi.trend > 0 ? '+' : ''}{kpi.trend}%
                  </p>
                  <p className="text-xs text-gray-400">vs last period</p>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-gray-400">Progress to target</span>
                  <span className="text-white">{kpi.target} {kpi.unit}</span>
                </div>
                <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      progress >= 100 ? 'bg-green-600' : progress >= 80 ? 'bg-blue-600' : progress >= 60 ? 'bg-yellow-600' : 'bg-red-600'
                    }`}
                    style={{ width: `${Math.min(progress, 100)}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderTrends = () => (
    <div className="space-y-3">
      {/* Category Comparison */}
      <div className="bg-gray-800 rounded-lg p-3">
        <h3 className="text-lg font-semibold text-white mb-2">Performance by Category</h3>
        <div className="space-y-2">
          {Object.entries(categoryConfig).map(([cat, config]) => {
            const categoryKPIs = kpis.filter(k => k.category === cat);
            const onTrack = categoryKPIs.filter(k => k.status === 'on_track' || k.status === 'exceeded').length;
            const percentage = (onTrack / categoryKPIs.length) * 100;
            const colors = getColorClass(config.color);

            return (
              <div key={cat}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{config.icon}</span>
                    <span className="text-white font-medium">{config.name}</span>
                  </div>
                  <span className={`font-medium ${colors.text}`}>{onTrack}/{categoryKPIs.length} on track</span>
                </div>
                <div className="h-3 bg-gray-700 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${colors.bg}`} style={{ width: `${percentage}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Improvement Opportunities */}
      <div className="bg-gray-800 rounded-lg p-3">
        <h3 className="text-lg font-semibold text-white mb-2">Improvement Opportunities</h3>
        <div className="space-y-3">
          {kpis.filter(k => k.status === 'at_risk' || k.status === 'behind').map(kpi => {
            const catConfig = lookup(categoryConfig, kpi.category);
            const gap = kpi.target - kpi.current;

            return (
              <div key={kpi.id} className="p-4 bg-yellow-900/20 border border-yellow-700 rounded-lg">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{catConfig.icon}</span>
                    <div>
                      <p className="text-white font-medium">{kpi.name}</p>
                      <p className="text-sm text-yellow-400">
                        Gap: {Math.abs(gap).toFixed(1)} {kpi.unit} to target
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setActionsFor(actionsFor === kpi.id ? null : kpi.id)}
                    className="px-4 py-2 bg-yellow-600 hover:bg-yellow-700 text-white rounded-lg text-sm"
                  >
                    {actionsFor === kpi.id ? 'Hide Actions' : 'View Actions'}
                  </button>
                </div>
                {actionsFor === kpi.id && (() => {
                  const related = initiatives.filter(i => i.category === pillarOf(kpi.category));
                  return (
                    <ul className="mt-3 space-y-1 text-sm">
                      {related.length === 0 && (
                        <li className="text-gray-400">No {pillarOf(kpi.category)} initiatives recorded on the ESG score.</li>
                      )}
                      {related.map(i => (
                        <li key={i.id} className="flex justify-between text-gray-300">
                          <span>{i.name}{i.impact ? ` — ${i.impact}` : ''}</span>
                          <span className="text-xs text-yellow-300">{(i.status ?? '').replace('_', ' ')}</span>
                        </li>
                      ))}
                    </ul>
                  );
                })()}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  const renderReport = () => (
    <div className="space-y-3">
      {/* Report Summary */}
      <div className="bg-gray-800 rounded-lg p-3">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-lg font-semibold text-white">Sustainability Report</h3>
            <p className="text-gray-400">{reportTitle ?? 'No ESG score recorded yet'}</p>
          </div>
          <button
            onClick={exportReport}
            disabled={kpis.length === 0}
            className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg flex items-center gap-2 disabled:opacity-50"
          >
            <span>📥</span> Export CSV
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 mb-3">
          <div className="bg-gray-700 rounded-lg p-3 text-center">
            <p className="text-3xl font-bold text-green-400">{esgScore.overall}</p>
            <p className="text-gray-400">ESG Score</p>
          </div>
          <div className="bg-gray-700 rounded-lg p-3 text-center">
            <p className="text-3xl font-bold text-white">{kpis.length}</p>
            <p className="text-gray-400">KPIs Tracked</p>
          </div>
          <div className="bg-gray-700 rounded-lg p-3 text-center">
            <p className="text-3xl font-bold text-blue-400">
              {kpis.length ? Math.round((kpisByStatus.exceeded + kpisByStatus.on_track) / kpis.length * 100) : 0}%
            </p>
            <p className="text-gray-400">Target Achievement</p>
          </div>
        </div>

        <div className="border-t border-gray-700 pt-6">
          <h4 className="text-white font-medium mb-2">Key Highlights</h4>
          {executiveSummary && <p className="text-gray-300 mb-3 whitespace-pre-wrap">{executiveSummary}</p>}
          <ul className="space-y-3">
            {kpis.length === 0 && <li className="text-gray-400">No KPIs recorded.</li>}
            {kpis.map(k => {
              const ok = k.status === 'exceeded' || k.status === 'on_track';
              return (
                <li key={k.id} className="flex items-start gap-3">
                  <span className={`${ok ? 'text-green-400' : 'text-yellow-400'} mt-1`}>{ok ? '✓' : '⚠'}</span>
                  <p className="text-gray-300">
                    {k.name}: {k.current} {k.unit} against a target of {k.target} {k.unit} ({lookup(statusConfig, k.status).name.toLowerCase()})
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* Certifications */}
      <div className="bg-gray-800 rounded-lg p-3">
        <h3 className="text-lg font-semibold text-white mb-2">Certifications & Standards</h3>
        <div className="grid grid-cols-4 gap-2">
          {certifications.length === 0 && <p className="text-gray-400 col-span-4">No certifications recorded.</p>}
          {certifications.map(cert => ({
            name: cert.name,
            status: cert.status === 'active' ? 'certified' : cert.status === 'pending' ? 'in_progress' : 'expired',
            expiry: cert.validUntil ? cert.validUntil.toISOString().slice(0, 7) : null,
          })).map(cert => (
            <div key={cert.name} className="bg-gray-700 rounded-lg p-3 text-center">
              <span className="text-3xl mb-2 block">
                {cert.status === 'certified' ? '🏆' : '⏳'}
              </span>
              <p className="text-white font-medium">{cert.name}</p>
              <p className={`text-sm ${cert.status === 'certified' ? 'text-green-400' : 'text-yellow-400'}`}>
                {cert.status === 'certified' ? 'Certified' : cert.status === 'expired' ? 'Expired' : 'In Progress'}
              </p>
              {cert.expiry && (
                <p className="text-xs text-gray-400 mt-1">Expires: {cert.expiry}</p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className={`bg-gray-900 rounded-xl p-3 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-green-600 rounded-lg flex items-center justify-center">
            <span className="text-2xl">📊</span>
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">Sustainability Scorecard</h2>
            <p className="text-gray-400">ESG performance and KPI tracking</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Period Selector */}
          <select
            value={period}
            onChange={e => handlePeriodChange(e.target.value as Period)}
            className="bg-gray-800 text-white rounded-lg px-4 py-2 border border-gray-700 focus:border-green-500 outline-none"
          >
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
            <option value="yearly">Yearly</option>
          </select>

          {/* View Tabs */}
          <div className="flex bg-gray-800 rounded-lg p-1">
            {[
              { id: 'overview', label: 'Overview', icon: '📊' },
              { id: 'kpis', label: 'KPIs', icon: '🎯' },
              { id: 'trends', label: 'Trends', icon: '📈' },
              { id: 'report', label: 'Report', icon: '📋' },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setView(tab.id as typeof view)}
                className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                  view === tab.id
                    ? 'bg-green-600 text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {tab.icon} {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Content */}
      {view === 'overview' && renderOverview()}
      {view === 'kpis' && renderKPIs()}
      {view === 'trends' && renderTrends()}
      {view === 'report' && renderReport()}
    </div>
  );
}

export default SustainabilityScorecard;
