'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState } from 'react';

// Types
export type DisruptionType = 'supplier_failure' | 'demand_surge' | 'logistics_delay' | 'natural_disaster' | 'equipment_breakdown' | 'labor_shortage' | 'raw_material_shortage' | 'cyber_attack';
export type ImpactSeverity = 'catastrophic' | 'major' | 'moderate' | 'minor';
export type ScenarioStatus = 'draft' | 'analyzing' | 'completed' | 'approved' | 'archived';

export interface ScenarioParameter {
  id: string;
  name: string;
  type: 'percentage' | 'days' | 'count' | 'currency';
  value: number;
  min: number;
  max: number;
  unit: string;
}

export interface ImpactResult {
  category: string;
  metric: string;
  baselineValue: number;
  impactedValue: number;
  change: number;
  changePercent: number;
  severity: ImpactSeverity;
}

export interface MitigationAction {
  id: string;
  action: string;
  effectiveness: number; // percentage
  cost: number;
  timeToImplement: number; // days
  priority: 'critical' | 'high' | 'medium' | 'low';
}

export interface Scenario {
  id: string;
  name: string;
  description: string;
  disruptionType: DisruptionType;
  status: ScenarioStatus;
  probability: number; // percentage
  parameters: ScenarioParameter[];
  impacts: ImpactResult[];
  mitigations: MitigationAction[];
  createdAt: Date;
  lastAnalyzed: Date | null;
  overallImpact: ImpactSeverity;
  estimatedLoss: number | null;
  recoveryTime: number | null; // days
  /** Revenue exposed per day of disruption; prices the loss when analysed. */
  exposurePerDay?: number | null;
}

interface ScenarioPlanningToolProps {
  className?: string;
  /** Scenarios from /production/resilience/scenario-planning. */
  data?: Scenario[];
  /** Saves a new scenario; with analyze=true it is analysed right after. */
  onSaveScenario?: (scenario: Scenario, analyze: boolean) => Promise<void>;
  onAnalyze?: (scenario: Scenario) => Promise<void>;
  onAddMitigation?: (scenario: Scenario, mitigation: Omit<MitigationAction, 'id'>) => Promise<void>;
  onApprove?: (scenario: Scenario) => Promise<void>;
  onArchive?: (scenario: Scenario) => Promise<void>;
}

const fmtMoney = (v: number | null | undefined) => {
  if (v == null) return '—';
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (Math.abs(v) >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return v.toFixed(0);
};

const EMPTY_MITIGATION: Omit<MitigationAction, 'id'> = { action: '', effectiveness: 50, cost: 0, timeToImplement: 7, priority: 'medium' };

// Disruption templates
const disruptionTemplates: Record<DisruptionType, { name: string; description: string; icon: string; defaultParameters: Omit<ScenarioParameter, 'id'>[] }> = {
  supplier_failure: {
    name: 'Supplier Failure',
    description: 'Complete or partial failure of a key supplier',
    icon: '',
    defaultParameters: [
      { name: 'Affected Suppliers', type: 'count', value: 1, min: 1, max: 10, unit: 'suppliers' },
      { name: 'Supply Reduction', type: 'percentage', value: 100, min: 10, max: 100, unit: '%' },
      { name: 'Duration', type: 'days', value: 30, min: 7, max: 180, unit: 'days' }
    ]
  },
  demand_surge: {
    name: 'Demand Surge',
    description: 'Unexpected increase in customer demand',
    icon: '',
    defaultParameters: [
      { name: 'Demand Increase', type: 'percentage', value: 50, min: 10, max: 200, unit: '%' },
      { name: 'Affected Products', type: 'count', value: 5, min: 1, max: 20, unit: 'products' },
      { name: 'Duration', type: 'days', value: 60, min: 14, max: 365, unit: 'days' }
    ]
  },
  logistics_delay: {
    name: 'Logistics Delay',
    description: 'Transportation and shipping disruptions',
    icon: '',
    defaultParameters: [
      { name: 'Delay Duration', type: 'days', value: 14, min: 1, max: 90, unit: 'days' },
      { name: 'Affected Routes', type: 'percentage', value: 30, min: 10, max: 100, unit: '%' },
      { name: 'Cost Increase', type: 'percentage', value: 25, min: 5, max: 100, unit: '%' }
    ]
  },
  natural_disaster: {
    name: 'Natural Disaster',
    description: 'Earthquake, flood, hurricane affecting operations',
    icon: '',
    defaultParameters: [
      { name: 'Facility Damage', type: 'percentage', value: 40, min: 10, max: 100, unit: '%' },
      { name: 'Recovery Time', type: 'days', value: 45, min: 14, max: 365, unit: 'days' },
      { name: 'Insurance Coverage', type: 'percentage', value: 70, min: 0, max: 100, unit: '%' }
    ]
  },
  equipment_breakdown: {
    name: 'Equipment Breakdown',
    description: 'Critical machinery failure or malfunction',
    icon: '⚙️',
    defaultParameters: [
      { name: 'Affected Machines', type: 'count', value: 2, min: 1, max: 10, unit: 'machines' },
      { name: 'Capacity Loss', type: 'percentage', value: 35, min: 10, max: 100, unit: '%' },
      { name: 'Repair Time', type: 'days', value: 7, min: 1, max: 60, unit: 'days' }
    ]
  },
  labor_shortage: {
    name: 'Labor Shortage',
    description: 'Workforce unavailability or skill gaps',
    icon: '',
    defaultParameters: [
      { name: 'Staff Reduction', type: 'percentage', value: 25, min: 5, max: 80, unit: '%' },
      { name: 'Affected Areas', type: 'count', value: 3, min: 1, max: 10, unit: 'departments' },
      { name: 'Duration', type: 'days', value: 30, min: 7, max: 180, unit: 'days' }
    ]
  },
  raw_material_shortage: {
    name: 'Raw Material Shortage',
    description: 'Scarcity of critical raw materials',
    icon: '',
    defaultParameters: [
      { name: 'Material Availability', type: 'percentage', value: 40, min: 0, max: 100, unit: '%' },
      { name: 'Price Increase', type: 'percentage', value: 50, min: 10, max: 300, unit: '%' },
      { name: 'Duration', type: 'days', value: 90, min: 30, max: 365, unit: 'days' }
    ]
  },
  cyber_attack: {
    name: 'Cyber Attack',
    description: 'Ransomware or system breach affecting operations',
    icon: '',
    defaultParameters: [
      { name: 'Systems Affected', type: 'percentage', value: 60, min: 10, max: 100, unit: '%' },
      { name: 'Downtime', type: 'days', value: 5, min: 1, max: 30, unit: 'days' },
      { name: 'Data Recovery', type: 'percentage', value: 85, min: 0, max: 100, unit: '%' }
    ]
  }
};

// Mock scenarios
const ScenarioPlanningTool: React.FC<ScenarioPlanningToolProps> = ({
  className = '',
  data,
  onSaveScenario,
  onAnalyze,
  onAddMitigation,
  onApprove,
  onArchive,
}) => {
  const [activeView, setActiveView] = useState<'scenarios' | 'create' | 'analyze'>('scenarios');
  const scenarios = data ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedScenario = scenarios.find(sc => sc.id === selectedId) ?? null;
  const setSelectedScenario = (sc: Scenario | null) => setSelectedId(sc?.id ?? null);
  const [newScenario, setNewScenario] = useState<Partial<Scenario> | null>(null);
  const [mitigationDraft, setMitigationDraft] = useState<Omit<MitigationAction, 'id'> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveNew = async (analyze: boolean) => {
    if (!newScenario || !onSaveScenario) return;
    if (!newScenario.name?.trim()) {
      setError('Give the scenario a name first.');
      return;
    }
    const ok = await run(() => onSaveScenario(newScenario as Scenario, analyze));
    if (ok) {
      setNewScenario(null);
      setActiveView('scenarios');
    }
  };

  const getSeverityColor = (severity: ImpactSeverity): string => {
    switch (severity) {
      case 'catastrophic': return '#7f1d1d';
      case 'major': return 'var(--chart-6)';
      case 'moderate': return 'var(--chart-2)';
      case 'minor': return 'var(--chart-4)';
    }
  };

  const getStatusColor = (status: ScenarioStatus): string => {
    switch (status) {
      case 'draft': return 'var(--chart-5)';
      case 'analyzing': return 'var(--chart-1)';
      case 'completed': return 'var(--chart-4)';
      case 'approved': return '#15803d';
      case 'archived': return 'var(--chart-5)';
    }
  };

  const getPriorityColor = (priority: MitigationAction['priority']): string => {
    switch (priority) {
      case 'critical': return 'var(--chart-6)';
      case 'high': return 'var(--chart-2)';
      case 'medium': return 'var(--chart-1)';
      case 'low': return 'var(--chart-4)';
    }
  };

  const handleCreateScenario = (type: DisruptionType) => {
    const template = disruptionTemplates[type];
    setNewScenario({
      id: `sc${Date.now()}`,
      name: '',
      description: '',
      disruptionType: type,
      status: 'draft',
      probability: 50,
      parameters: (template.defaultParameters ?? []).map((p, idx) => ({ ...p, id: `p${idx}` })),
      impacts: [],
      mitigations: [],
      createdAt: new Date(),
      lastAnalyzed: null,
      overallImpact: 'minor',
      estimatedLoss: null,
      recoveryTime: null,
      exposurePerDay: null
    });
    setActiveView('create');
  };

  const renderScenariosList = () => (
    <div className="space-y-2">
      {/* Disruption Type Cards */}
      <div>
        <h3 className="text-sm font-semibold text-gray-700 mb-2">Create New Scenario</h3>
        <div className="grid grid-cols-4 gap-2">
          {(Object.entries(disruptionTemplates) as [DisruptionType, typeof disruptionTemplates[DisruptionType]][]).map(([type, template]) => (
            <button
              key={type}
              onClick={() => handleCreateScenario(type)}
              className="bg-white border border-gray-200 rounded-lg p-3 text-left hover:border-blue-500"
            >
              <div className="text-xl mb-2">{template.icon}</div>
              <div className="font-medium text-sm text-gray-800">{template.name}</div>
              <div className="text-xs text-gray-500 mt-1">{template.description}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Existing Scenarios */}
      <div>
        <h3 className="text-sm font-semibold text-gray-700 mb-2">Saved Scenarios</h3>
        <div className="space-y-2">
          {scenarios.length === 0 && (
            <p className="text-sm text-gray-400 bg-white border border-dashed border-gray-300 rounded-lg p-3 text-center">
              No scenarios saved yet. Pick a disruption type above to create one.
            </p>
          )}
          {scenarios.map(scenario => (
            <div
              key={scenario.id}
              className="bg-white border border-gray-200 rounded-lg p-3 cursor-pointer"
              onClick={() => {
                setSelectedScenario(scenario);
                setActiveView('analyze');
              }}
            >
              <div className="flex justify-between items-start">
                <div className="flex items-start gap-3">
                  <div className="text-xl">{disruptionTemplates[scenario.disruptionType].icon}</div>
                  <div>
                    <h4 className="font-semibold text-gray-800">{scenario.name}</h4>
                    <p className="text-sm text-gray-600 mt-1">{scenario.description}</p>
                    <div className="flex gap-2 mt-2">
                      <span className="px-2 py-0.5 bg-gray-100 text-gray-600 text-xs rounded">
                        {disruptionTemplates[scenario.disruptionType].name}
                      </span>
                      <span className="px-2 py-0.5 bg-blue-50 text-blue-700 text-xs rounded">
                        {scenario.probability}% probability
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <span
                    className="px-2 py-1 rounded text-xs font-medium text-white"
                    style={{ backgroundColor: getStatusColor(scenario.status) }}
                  >
                    {(scenario.status ?? '').charAt(0).toUpperCase() + (scenario.status ?? '').slice(1)}
                  </span>
                  {(scenario.status === 'completed' || scenario.status === 'approved') && (
                    <span
                      className="px-2 py-1 rounded text-xs font-medium text-white"
                      style={{ backgroundColor: getSeverityColor(scenario.overallImpact) }}
                    >
                      {(scenario.overallImpact ?? '').toUpperCase()} Impact
                    </span>
                  )}
                </div>
              </div>

              {(scenario.status === 'completed' || scenario.status === 'approved') && (
                <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t">
                  <div className="text-center">
                    <div className="text-base font-semibold text-red-600">
                      {fmtMoney(scenario.estimatedLoss)}
                    </div>
                    <div className="text-xs text-gray-500">Estimated Loss</div>
                  </div>
                  <div className="text-center">
                    <div className="text-base font-semibold text-amber-600">
                      {scenario.recoveryTime != null ? `${scenario.recoveryTime} days` : '—'}
                    </div>
                    <div className="text-xs text-gray-500">Recovery Time</div>
                  </div>
                  <div className="text-center">
                    <div className="text-base font-semibold text-blue-600">
                      {(scenario.mitigations ?? []).length}
                    </div>
                    <div className="text-xs text-gray-500">Mitigations</div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const renderCreateScenario = () => {
    if (!newScenario) return null;
    const template = disruptionTemplates[newScenario.disruptionType!];

    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 mb-2">
          <button
            onClick={() => {
              setNewScenario(null);
              setActiveView('scenarios');
            }}
            className="text-gray-500 hover:text-gray-700"
          >
            ← Back
          </button>
          <div className="text-xl">{template.icon}</div>
          <div>
            <h3 className="font-semibold text-gray-800">{template.name} Scenario</h3>
            <p className="text-sm text-gray-600">{template.description}</p>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Scenario Name</label>
            <input
              type="text"
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              placeholder="Enter scenario name..."
              value={newScenario.name || ''}
              onChange={(e) => setNewScenario({ ...newScenario, name: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea
              className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
              rows={2}
              placeholder="Describe the scenario..."
              value={newScenario.description || ''}
              onChange={(e) => setNewScenario({ ...newScenario, description: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Probability of Occurrence: {newScenario.probability}%
            </label>
            <input
              type="range"
              className="w-full"
              min={1}
              max={100}
              value={newScenario.probability || 50}
              onChange={(e) => setNewScenario({ ...newScenario, probability: parseInt(e.target.value) })}
            />
            <div className="flex justify-between text-xs text-gray-500">
              <span>Unlikely (1%)</span>
              <span>Very Likely (100%)</span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3">Scenario Parameters</label>
            <div className="space-y-2">
              {newScenario.parameters?.map((param, idx) => (
                <div key={param.id} className="bg-gray-50 rounded-lg p-3">
                  <div className="flex justify-between items-center mb-2">
                    <span className="font-medium text-sm text-gray-700">{param.name}</span>
                    <span className="text-sm font-semibold text-blue-600">
                      {param.value} {param.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    className="w-full"
                    min={param.min}
                    max={param.max}
                    value={param.value}
                    onChange={(e) => {
                      const newParams = [...(newScenario.parameters || [])];
                      newParams[idx] = { ...param, value: parseInt(e.target.value) };
                      setNewScenario({ ...newScenario, parameters: newParams });
                    }}
                  />
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>{param.min} {param.unit}</span>
                    <span>{param.max} {param.unit}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Revenue exposed per day (optional)</label>
            <input
              type="number"
              min={0}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              placeholder="Used to price the loss: revenue x days x impact"
              value={newScenario.exposurePerDay ?? ''}
              onChange={(e) => setNewScenario({ ...newScenario, exposurePerDay: e.target.value === '' ? null : Number(e.target.value) })}
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex justify-end gap-3 pt-3 border-t">
            <Button
              variant="outline"
              onClick={() => {
                setNewScenario(null);
                setActiveView('scenarios');
              }}
            >
              Cancel
            </Button>
            <Button
              variant="outline"
              onClick={() => saveNew(false)}
              disabled={busy || !onSaveScenario}
            >
              Save as Draft
            </Button>
            <Button
              onClick={() => saveNew(true)}
              disabled={busy || !onSaveScenario}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              Run Analysis
            </Button>
          </div>
        </div>
      </div>
    );
  };

  const renderAnalyzeScenario = () => {
    if (!selectedScenario) return null;
    const template = disruptionTemplates[selectedScenario.disruptionType];

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setSelectedScenario(null);
                setActiveView('scenarios');
              }}
              className="text-gray-500 hover:text-gray-700"
            >
              ← Back
            </button>
            <div className="text-xl">{template.icon}</div>
            <div>
              <h3 className="font-semibold text-gray-800">{selectedScenario.name}</h3>
              <p className="text-sm text-gray-600">{selectedScenario.description}</p>
            </div>
          </div>
          <div className="flex gap-2 items-center">
            {(selectedScenario.status === 'draft' || selectedScenario.status === 'completed') && onAnalyze && (
              <Button
                size="sm"
                onClick={() => run(() => onAnalyze(selectedScenario))}
                disabled={busy}
              >
                {selectedScenario.status === 'draft' ? 'Run Analysis' : 'Re-run Analysis'}
              </Button>
            )}
            {selectedScenario.status === 'completed' && onApprove && (
              <Button
                size="sm"
                onClick={() => run(() => onApprove(selectedScenario))}
                disabled={busy}
              >
                Approve
              </Button>
            )}
            {selectedScenario.status !== 'archived' && onArchive && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => run(() => onArchive(selectedScenario))}
                disabled={busy}
              >
                Archive
              </Button>
            )}
            <span
              className="px-3 py-1 rounded text-sm font-medium text-white"
              style={{ backgroundColor: getStatusColor(selectedScenario.status) }}
            >
              {(selectedScenario.status ?? '').charAt(0).toUpperCase() + (selectedScenario.status ?? '').slice(1)}
            </span>
            <span
              className="px-3 py-1 rounded text-sm font-medium text-white"
              style={{ backgroundColor: getSeverityColor(selectedScenario.overallImpact) }}
            >
              {(selectedScenario.overallImpact ?? '').toUpperCase()}
            </span>
          </div>
        </div>

        {/* Parameters Summary */}
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <h4 className="text-sm font-semibold text-gray-700 mb-2">Scenario Parameters</h4>
          <div className="grid grid-cols-3 gap-2">
            {(selectedScenario.parameters ?? []).map(param => (
              <div key={param.id} className="bg-gray-50 rounded-lg p-3 text-center">
                <div className="text-xl font-semibold text-gray-800">{param.value}</div>
                <div className="text-xs text-gray-500">{param.name}</div>
                <div className="text-xs text-gray-400">{param.unit}</div>
              </div>
            ))}
            <div className="rounded-lg text-center px-3 py-2 bg-white border border-gray-200">
              <div className="text-xl font-semibold text-gray-900">{selectedScenario.probability}%</div>
              <div className="text-xs text-gray-600">Probability</div>
            </div>
          </div>
        </div>

        {/* Impact Analysis */}
        {(selectedScenario.impacts ?? []).length > 0 && (
          <div className="bg-white border border-gray-200 rounded-lg p-3">
            <h4 className="text-sm font-semibold text-gray-700 mb-2">Impact Analysis</h4>
            <div className="overflow-x-auto">
              <DataGrid emptyText={null}>
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Metric</th>
                    <th className="text-right">Baseline</th>
                    <th className="text-right">Impacted</th>
                    <th className="text-right">Change</th>
                    <th className="text-center">Severity</th>
                  </tr>
                </thead>
                <tbody>
                  {(selectedScenario.impacts ?? []).map((impact, idx) => (
                    <tr key={idx} className="border-t">
                      <td className="font-medium">{impact.category}</td>
                      <td>{impact.metric}</td>
                      <td className="text-right">{(impact.baselineValue ?? 0).toLocaleString()}</td>
                      <td className="text-right font-medium">{(impact.impactedValue ?? 0).toLocaleString()}</td>
                      <td className="text-right">
                        <span className={impact.change > 0 ? 'text-red-600' : 'text-red-600'}>
                          {impact.change > 0 ? '+' : ''}{Number(impact.changePercent ?? 0).toFixed(0)}%
                        </span>
                      </td>
                      <td className="text-center">
                        <span
                          className="px-2 py-0.5 rounded text-xs font-medium text-white"
                          style={{ backgroundColor: getSeverityColor(impact.severity) }}
                        >
                          {(impact.severity ?? '').toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t">
              <div className="rounded-lg text-center px-3 py-2 bg-white border border-gray-200">
                <div className="text-xl font-semibold text-gray-900">
                  {fmtMoney(selectedScenario.estimatedLoss)}
                </div>
                <div className="text-sm text-gray-600">
                  Estimated Financial Impact{selectedScenario.estimatedLoss == null ? ' (add revenue exposed per day to price it)' : ''}
                </div>
              </div>
              <div className="rounded-lg text-center px-3 py-2 bg-white border border-gray-200">
                <div className="text-xl font-semibold text-gray-900">
                  {selectedScenario.recoveryTime != null ? `${selectedScenario.recoveryTime} days` : '—'}
                </div>
                <div className="text-sm text-gray-600">Estimated Recovery Time</div>
              </div>
            </div>
          </div>
        )}

        {error && activeView === 'analyze' && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
        )}

        {/* Mitigation Actions */}
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <div className="flex justify-between items-center mb-2">
            <h4 className="text-sm font-semibold text-gray-700">Mitigation Actions</h4>
            {onAddMitigation && !mitigationDraft && selectedScenario.status !== 'archived' && (
              <Button
                size="sm"
                onClick={() => setMitigationDraft({ ...EMPTY_MITIGATION })}
              >
                + Add Mitigation
              </Button>
            )}
          </div>
          {mitigationDraft && onAddMitigation && (
            <div className="border border-blue-200 bg-blue-50 rounded-lg p-3 mb-3 grid grid-cols-6 gap-2 items-end">
              <label className="col-span-6 text-xs text-gray-600">
                Action
                <input
                  className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                  value={mitigationDraft.action}
                  onChange={(e) => setMitigationDraft({ ...mitigationDraft, action: e.target.value })}
                  placeholder="e.g. Qualify a second supplier for castings"
                />
              </label>
              <label className="col-span-1 text-xs text-gray-600">
                Effectiveness %
                <input type="number" min={0} max={100} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                  value={mitigationDraft.effectiveness}
                  onChange={(e) => setMitigationDraft({ ...mitigationDraft, effectiveness: Number(e.target.value) })} />
              </label>
              <label className="col-span-2 text-xs text-gray-600">
                Est. cost
                <input type="number" min={0} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                  value={mitigationDraft.cost}
                  onChange={(e) => setMitigationDraft({ ...mitigationDraft, cost: Number(e.target.value) })} />
              </label>
              <label className="col-span-1 text-xs text-gray-600">
                Days
                <input type="number" min={0} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                  value={mitigationDraft.timeToImplement}
                  onChange={(e) => setMitigationDraft({ ...mitigationDraft, timeToImplement: Number(e.target.value) })} />
              </label>
              <label className="col-span-2 text-xs text-gray-600">
                Priority
                <select className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                  value={mitigationDraft.priority}
                  onChange={(e) => setMitigationDraft({ ...mitigationDraft, priority: e.target.value as MitigationAction['priority'] })}>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </label>
              <div className="col-span-6 flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setMitigationDraft(null)}>Cancel</Button>
                <Button
                  size="sm"
                  onClick={async () => {
                    const draft = mitigationDraft;
                    if (!draft.action.trim()) { setError('Describe the mitigation action.'); return; }
                    if (await run(() => onAddMitigation(selectedScenario, draft))) setMitigationDraft(null);
                  }}
                  disabled={busy}
                >
                  Save Mitigation
                </Button>
              </div>
            </div>
          )}
          {(selectedScenario.mitigations ?? []).length === 0 && !mitigationDraft && (
            <p className="text-sm text-gray-400">No mitigation actions recorded.</p>
          )}
            <div className="space-y-2">
              {(selectedScenario.mitigations ?? []).map(mitigation => (
                <div
                  key={mitigation.id}
                  className="border border-gray-200 rounded-lg p-3"
                >
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="px-2 py-0.5 rounded text-xs font-medium text-white"
                        style={{ backgroundColor: getPriorityColor(mitigation.priority) }}
                      >
                        {(mitigation.priority ?? '').toUpperCase()}
                      </span>
                      <span className="font-medium text-gray-800">{mitigation.action}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-3">
                    <div className="text-center bg-green-50 rounded p-2">
                      <div className="text-base font-semibold text-green-600">{mitigation.effectiveness}%</div>
                      <div className="text-xs text-green-700">Effectiveness</div>
                    </div>
                    <div className="text-center bg-blue-50 rounded p-2">
                      <div className="text-base font-semibold text-blue-600">{fmtMoney(mitigation.cost)}</div>
                      <div className="text-xs text-blue-700">Est. Cost</div>
                    </div>
                    <div className="text-center bg-amber-50 rounded p-2">
                      <div className="text-base font-semibold text-amber-600">{mitigation.timeToImplement}d</div>
                      <div className="text-xs text-amber-700">Implementation</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
      </div>
    );
  };

  return (
    <div className={`bg-gray-50 rounded-lg p-3 ${className}`}>
      <div className="flex justify-between items-center mb-2">
        <div>
          <h2 className="text-base font-semibold text-gray-800">Scenario Planning Tool</h2>
          <p className="text-sm text-gray-600">Interactive what-if analysis for disruption scenarios</p>
        </div>
        {activeView === 'scenarios' && (
          <div className="text-sm text-gray-500">
            {scenarios.length} scenarios • {scenarios.filter(s => s.status === 'completed' || s.status === 'approved').length} analyzed
          </div>
        )}
      </div>

      {activeView === 'scenarios' && renderScenariosList()}
      {activeView === 'create' && renderCreateScenario()}
      {activeView === 'analyze' && renderAnalyzeScenario()}
    </div>
  );
};

export default ScenarioPlanningTool;
