'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { ProductionPlanningWiring } from '@/services/production/production-planning-wiring.service';
import {
  ArrowLeft,
  Zap,
  TrendingUp,
  TrendingDown,
  Clock,
  Banknote,
  Play,
  BarChart3,
  CheckCircle2,
} from 'lucide-react';
import { compactMoney, currencySign } from '@/lib/currency';

interface OptimizationScenario {
  id: string;
  scenarioName: string;
  objective: string;
  algorithm: string;
  status: 'ready' | 'running' | 'completed';
  currentMetrics: Metrics;
  optimizedMetrics: Metrics;
  improvements: Improvements;
  parameters: OptimizationParameter[]; currency?: string;
}

interface Metrics {
  totalDuration: number;
  totalSetupTime: number;
  setupTime?: number;
  totalCost: number;
  resourceUtilization: number;
  onTimeDelivery: number;
}

interface Improvements {
  durationReduction: number;
  setupTimeReduction: number;
  costSavings: number;
  utilizationIncrease: number;
  deliveryImprovement: number;
}

interface OptimizationParameter {
  name: string;
  value: number;
  unit: string;
}

export default function ScheduleOptimizationPage() {
  const router = useRouter();
  const [selectedScenario, setSelectedScenario] = useState<string>('1');

  const [scenarios, setScenarios] = useState<OptimizationScenario[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = (await ProductionOrphanService.getProductionSchedules()) as any[];
        const toMetrics = (m: any): Metrics => {
          const totalSetupTime = Number(m?.totalSetupTime ?? m?.setupTime ?? 0);
          return {
            totalDuration: Number(m?.totalDuration ?? 0),
            totalSetupTime,
            setupTime: Number(m?.setupTime ?? totalSetupTime),
            totalCost: Number(m?.totalCost ?? 0),
            resourceUtilization: Number(m?.resourceUtilization ?? 0),
            onTimeDelivery: Number(m?.onTimeDelivery ?? 0),
          };
        };
        // Each production schedule is a scenario; metrics come from its items.
        const fromItems = (r: any): Metrics => {
          const items: any[] = Array.isArray(r?.scheduleItems) ? r.scheduleItems : [];
          const total = items.reduce((sum, i) => sum + Number(i?.duration ?? 0), 0);
          return toMetrics({
            totalDuration: total,
            resourceUtilization: Number(r?.utilizationPercentage ?? 0),
            ...(r?.currentMetrics ?? {}),
          });
        };
        const mapped: OptimizationScenario[] = (raw || []).map((r: any, idx: number) => ({
          id: String(r?.id ?? idx + 1),
          scenarioName: String(r?.scenarioName ?? r?.name ?? r?.scheduleNumber ?? ''),
          objective: String(r?.objective ?? 'Minimise average completion time'),
          algorithm: String(r?.algorithm ?? 'Shortest processing time per resource'),
          status: (r?.isOptimized ? 'completed' : r?.status === 'published' ? 'completed' : 'ready') as OptimizationScenario['status'],
          currentMetrics: fromItems(r),
          optimizedMetrics: r?.optimizedMetrics ? toMetrics(r.optimizedMetrics) : fromItems(r),
          improvements: {
            durationReduction: Number(r?.improvements?.durationReduction ?? r?.optimizationScore ?? 0),
            setupTimeReduction: Number(r?.improvements?.setupTimeReduction ?? 0),
            costSavings: Number(r?.improvements?.costSavings ?? 0),
            utilizationIncrease: Number(r?.improvements?.utilizationIncrease ?? 0),
            deliveryImprovement: Number(r?.improvements?.deliveryImprovement ?? 0),
          },
          parameters: (Array.isArray(r?.parameters) ? r.parameters : []).map((p: any) => ({
            name: String(p?.name ?? ''),
            value: Number(p?.value ?? 0),
            unit: String(p?.unit ?? ''),
          })) as OptimizationParameter[], currency: r?.currency,
        }));
        if (!cancelled) setScenarios(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load');
          setScenarios([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const selected = scenarios.find(s => s.id === selectedScenario) || scenarios[0];

  // Run: re-sequence the selected schedule on the backend.
  const runOptimization = async () => {
    if (!selected) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await ProductionPlanningWiring.optimizeProductionSchedule(selected.id);
      setNotice(`${selected.scenarioName} re-sequenced; average completion time improved by ${Number(res?.optimizationScore ?? 0)}%.`);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Optimization failed');
    } finally {
      setBusy(false);
    }
  };

  // Apply: publish the optimized schedule to the shop floor.
  const applyOptimization = async () => {
    if (!selected) return;
    setBusy(true);
    setNotice(null);
    try {
      await ProductionOrphanService.publishProductionSchedule(selected.id);
      setNotice(`${selected.scenarioName} published.`);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Publishing failed');
    } finally {
      setBusy(false);
    }
  };

  const getImprovementColor = (value: number) => {
    return value > 0 ? 'text-green-600' : value < 0 ? 'text-red-600' : 'text-gray-600';
  };

  const getImprovementIcon = (value: number) => {
    return value > 0 ? TrendingUp : value < 0 ? TrendingDown : Clock;
  };

  return (
    <div className="p-3">
      {isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700"><div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />Loading…</div>)}
      {loadError && !isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button onClick={() => router.back()} className="flex items-center gap-2 text-gray-600 hover:text-gray-900">
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
          <div className="h-6 w-px bg-gray-300" />
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Schedule Optimization</h1>
            <p className="text-sm text-gray-600">Production schedule optimization</p>
          </div>
        </div>
        <Button onClick={runOptimization} disabled={busy || !selected}>
          <Play />
          Run Optimization
        </Button>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="text-blue-500 hover:text-blue-800">Dismiss</button>
        </div>
      )}

      {/* Scenario Selection */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-2">
        {scenarios.map((scenario) => (
          <button
            key={scenario.id}
            onClick={() => setSelectedScenario(scenario.id)}
            className={`p-4 rounded-lg border-2 text-left ${
              selectedScenario === scenario.id
                ? 'border-blue-500 bg-blue-50'
                : 'border-gray-200 bg-white hover:border-gray-300'
            }`}
          >
            <div className="flex items-center gap-2 mb-2">
              {scenario.status === 'completed' ? (
                <CheckCircle2 className="h-4 w-4 text-green-600" />
              ) : scenario.status === 'running' ? (
                <div className="h-4 w-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <Clock className="h-4 w-4 text-gray-400" />
              )}
              <span className="text-xs font-medium text-gray-700">{scenario.status}</span>
            </div>
            <h3 className="font-semibold text-sm text-gray-900 mb-1">{scenario.scenarioName}</h3>
            <p className="text-xs text-gray-600">{scenario.algorithm}</p>
          </button>
        ))}
      </div>

      {/* Selected Scenario Details */}
      {selected && (
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="flex items-center gap-3 mb-2">
          <Zap className="h-4 w-4 text-purple-600" />
          <div>
            <h2 className="text-base font-semibold text-gray-900">{selected.scenarioName}</h2>
            <p className="text-sm text-gray-600">{selected.objective}</p>
          </div>
        </div>

        {/* Comparison Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
          {/* Current State */}
          <div>
            <h3 className="text-sm font-medium text-gray-700 mb-2">Current Schedule</h3>
            <div className="space-y-2">
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded">
                <span className="text-sm text-gray-700">Total Duration</span>
                <span className="font-semibold text-gray-900">{selected.currentMetrics.totalDuration} days</span>
              </div>
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded">
                <span className="text-sm text-gray-700">Setup Time</span>
                <span className="font-semibold text-gray-900">{selected.currentMetrics.setupTime}h</span>
              </div>
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded">
                <span className="text-sm text-gray-700">Total Cost</span>
                <span className="font-semibold text-gray-900">{compactMoney(Number(selected.currentMetrics.totalCost) || 0, selected.currency)}</span>
              </div>
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded">
                <span className="text-sm text-gray-700">Utilization</span>
                <span className="font-semibold text-gray-900">{Number(selected.currentMetrics.resourceUtilization ?? 0).toFixed(1)}%</span>
              </div>
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded">
                <span className="text-sm text-gray-700">On-Time Delivery</span>
                <span className="font-semibold text-gray-900">{Number(selected.currentMetrics.onTimeDelivery ?? 0).toFixed(1)}%</span>
              </div>
            </div>
          </div>

          {/* Optimized State */}
          <div>
            <h3 className="text-sm font-medium text-gray-700 mb-2">Optimized Schedule</h3>
            <div className="space-y-2">
              <div className="flex items-center justify-between p-3 bg-blue-50 rounded">
                <span className="text-sm text-gray-700">Total Duration</span>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-blue-900">{selected.optimizedMetrics.totalDuration} days</span>
                  {React.createElement(getImprovementIcon(selected.improvements.durationReduction), {
                    className: `h-4 w-4 ${getImprovementColor(selected.improvements.durationReduction)}`
                  })}
                  <span className={`text-xs font-medium ${getImprovementColor(selected.improvements.durationReduction)}`}>
                    {selected.improvements.durationReduction > 0 ? '-' : '+'}{Math.abs(selected.improvements.durationReduction).toFixed(1)}%
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between p-3 bg-blue-50 rounded">
                <span className="text-sm text-gray-700">Setup Time</span>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-blue-900">{selected.optimizedMetrics.setupTime}h</span>
                  {React.createElement(getImprovementIcon(selected.improvements.setupTimeReduction), {
                    className: `h-4 w-4 ${getImprovementColor(selected.improvements.setupTimeReduction)}`
                  })}
                  <span className={`text-xs font-medium ${getImprovementColor(selected.improvements.setupTimeReduction)}`}>
                    {selected.improvements.setupTimeReduction > 0 ? '-' : '+'}{Math.abs(selected.improvements.setupTimeReduction).toFixed(1)}%
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between p-3 bg-blue-50 rounded">
                <span className="text-sm text-gray-700">Total Cost</span>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-blue-900">{compactMoney(Number(selected.optimizedMetrics.totalCost) || 0, selected.currency)}</span>
                  <Banknote className={`h-4 w-4 ${getImprovementColor(selected.improvements.costSavings)}`} />
                  <span className={`text-xs font-medium ${getImprovementColor(selected.improvements.costSavings)}`}>
                    {selected.improvements.costSavings > 0 ? '-' : ''}{currencySign(selected.currency)}{Math.abs((Number(selected.improvements.costSavings) || 0) / 1000).toFixed(0)}K
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between p-3 bg-blue-50 rounded">
                <span className="text-sm text-gray-700">Utilization</span>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-blue-900">{Number(selected.optimizedMetrics.resourceUtilization ?? 0).toFixed(1)}%</span>
                  {React.createElement(getImprovementIcon(selected.improvements.utilizationIncrease), {
                    className: `h-4 w-4 ${getImprovementColor(selected.improvements.utilizationIncrease)}`
                  })}
                  <span className={`text-xs font-medium ${getImprovementColor(selected.improvements.utilizationIncrease)}`}>
                    {selected.improvements.utilizationIncrease > 0 ? '+' : ''}{Number(selected.improvements.utilizationIncrease ?? 0).toFixed(1)}%
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between p-3 bg-blue-50 rounded">
                <span className="text-sm text-gray-700">On-Time Delivery</span>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-blue-900">{Number(selected.optimizedMetrics.onTimeDelivery ?? 0).toFixed(1)}%</span>
                  {React.createElement(getImprovementIcon(selected.improvements.deliveryImprovement), {
                    className: `h-4 w-4 ${getImprovementColor(selected.improvements.deliveryImprovement)}`
                  })}
                  <span className={`text-xs font-medium ${getImprovementColor(selected.improvements.deliveryImprovement)}`}>
                    {selected.improvements.deliveryImprovement > 0 ? '+' : ''}{Number(selected.improvements.deliveryImprovement ?? 0).toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Parameters */}
        <div className="border-t pt-3">
          <h3 className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
            Optimization Parameters
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {(selected.parameters ?? []).map((param, idx) => (
              <div key={idx} className="p-3 bg-purple-50 rounded">
                <div className="text-xs text-purple-700 mb-1">{param.name}</div>
                <div className="text-base font-semibold text-purple-900">{param.value}{param.unit}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      )}

      {/* Action Buttons */}
      <div className="flex items-center justify-end gap-3">
        <Button
          variant="outline"
          onClick={() => selected && router.push(`/production/scheduling/view/${selected.id}`)}
          disabled={!selected}
        >
          <BarChart3 />
          View Details
        </Button>
        <Button onClick={applyOptimization} disabled={busy || !selected}>
          <CheckCircle2 />
          Apply Optimization
        </Button>
      </div>
    </div>
  );
}
