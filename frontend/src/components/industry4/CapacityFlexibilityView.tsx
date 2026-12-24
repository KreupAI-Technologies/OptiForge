'use client';

import { DataGrid } from '@/components/data-grid';
import React, { useMemo, useState } from 'react';
import {
  capacityBottlenecks,
  capacitySummary,
  flexibilityOptions,
  forecastSeries,
  surgeIndicators,
  toCapacityResources,
  type CapacityRecordLike,
  type CapacityStatus,
  type OptionAvailability,
  type SurgeLevel,
} from './capacity-insights';
import { companyCurrency } from '@/lib/currency';

export type {
  CapacityStatus,
  SurgeLevel,
  ResourceType,
  CapacityResource,
  DemandForecast,
  SurgeIndicator,
  FlexibilityOption,
} from './capacity-insights';

export interface CapacityFlexibilityViewProps {
  /** Records from production/resilience/capacity-flexibility. */
  records: CapacityRecordLike[];
  loading?: boolean;
  error?: string | null;
  currency?: string;
  className?: string;
}

type View = 'overview' | 'resources' | 'forecast' | 'options';

const STATUS_COLOR: Record<CapacityStatus, string> = {
  underutilized: 'var(--chart-1)',
  optimal: 'var(--chart-4)',
  strained: 'var(--chart-2)',
  overloaded: 'var(--chart-6)',
};
const SURGE_COLOR: Record<SurgeLevel, string> = { moderate: 'var(--chart-2)', high: 'var(--chart-2)', critical: 'var(--chart-6)' };
const AVAILABILITY_COLOR: Record<OptionAvailability, string> = {
  available: 'var(--chart-4)',
  limited: 'var(--chart-2)',
  unavailable: 'var(--chart-6)',
};
const TYPE_ICON: Record<string, string> = {
  machine: '',
  labor: '',
  facility: '',
  storage: '',
  logistics: '',
};

const label = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
const fmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 1 });

const CapacityFlexibilityView: React.FC<CapacityFlexibilityViewProps> = ({
  records,
  loading = false,
  error = null,
  currency = companyCurrency(),
  className = '',
}) => {
  const [activeView, setActiveView] = useState<View>('overview');
  const [selectedType, setSelectedType] = useState<string>('all');

  const resources = useMemo(() => toCapacityResources(records), [records]);
  const summary = useMemo(() => capacitySummary(resources), [resources]);
  const forecast = useMemo(() => forecastSeries(records), [records]);
  const surges = useMemo(() => surgeIndicators(records), [records]);
  const options = useMemo(() => flexibilityOptions(records), [records]);
  const bottlenecks = useMemo(() => capacityBottlenecks(records), [records]);
  const types = useMemo(() => [...new Set(resources.map((r) => String(r.type)))], [resources]);
  const money = (n: number) =>
    new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(n);

  const filtered = resources.filter((r) => selectedType === 'all' || r.type === selectedType);

  const renderOverview = () => (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <div className="rounded-lg border border-gray-200 bg-white p-3">
          <div className="mb-1 text-sm text-gray-600">Utilisation</div>
          <div className="text-xl font-semibold" style={{ color: STATUS_COLOR[summary.utilization > 100 ? 'overloaded' : summary.utilization > 90 ? 'strained' : 'optimal'] }}>
            {fmt(summary.utilization)}%
          </div>
          <div className="mt-1 text-xs text-gray-500">Demand ÷ capacity, {summary.resources} resources</div>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-3">
          <div className="mb-1 text-sm text-gray-600">Flexibility index</div>
          <div className="text-xl font-semibold text-gray-900">{summary.avgFlexibility ?? '—'}</div>
          <div className="mt-1 text-xs text-gray-500">Average of recorded indexes</div>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-3">
          <div className="mb-1 text-sm text-gray-600">Forecast shortfalls</div>
          <div className="text-xl font-semibold text-amber-600">{surges.length}</div>
          <div className="mt-1 text-xs text-gray-500">Periods where forecast demand exceeds capacity</div>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-3">
          <div className="mb-1 text-sm text-gray-600">Resources at risk</div>
          <div className="text-xl font-semibold text-red-600">{summary.atRisk}</div>
          <div className="mt-1 text-xs text-gray-500">Strained or overloaded</div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        <div className="rounded-lg border border-gray-200 bg-white p-3">
          <h3 className="mb-2 text-sm font-semibold text-gray-700">Capacity status</h3>
          <div className="space-y-2">
            {(['optimal', 'strained', 'overloaded', 'underutilized'] as CapacityStatus[]).map((status) => {
              const count = summary.statusCounts[status];
              const pct = summary.resources ? (count / summary.resources) * 100 : 0;
              return (
                <div key={status}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: STATUS_COLOR[status] }} />
                      {label(status)}
                    </span>
                    <span className="font-medium">
                      {count} ({pct.toFixed(0)}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: STATUS_COLOR[status] }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-3">
          <h3 className="mb-2 text-sm font-semibold text-gray-700">Forecast shortfalls</h3>
          {surges.length === 0 ? (
            <p className="text-sm text-gray-500">No recorded forecast exceeds current capacity.</p>
          ) : (
            <div className="space-y-2">
              {surges.slice(0, 5).map((s) => (
                <div key={s.id} className="rounded-lg border bg-gray-50 p-2" style={{ borderColor: SURGE_COLOR[s.surgeLevel] }}>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-800">{s.resourceName}</span>
                    <span className="rounded px-2 py-0.5 text-xs font-medium text-white" style={{ backgroundColor: SURGE_COLOR[s.surgeLevel] }}>
                      {(s.surgeLevel ?? '').toUpperCase()}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-gray-600">
                    {s.period}: short by {fmt(s.gap)} ({s.gapPercent}% of capacity), {s.confidence}% confidence
                  </div>
                  <div className="mt-1 text-xs text-gray-500">
                    {s.action}
                    {s.estimatedCost != null ? ` · ${money(s.estimatedCost)}` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-3">
        <h3 className="mb-2 text-sm font-semibold text-gray-700">Recorded bottlenecks</h3>
        {bottlenecks.length === 0 ? (
          <p className="text-sm text-gray-500">No bottlenecks recorded on the latest capacity records.</p>
        ) : (
          <DataGrid emptyText={null}>
            <thead>
              <tr className="text-gray-500">
                <th>Resource</th>
                <th>Process</th>
                <th>Severity</th>
                <th>Impact</th>
                <th>Resolution</th>
              </tr>
            </thead>
            <tbody>
              {bottlenecks.map((b) => (
                <tr key={b.id} className="last:border-0">
                  <td className="font-medium text-gray-800">{b.resourceName}</td>
                  <td>{b.process}</td>
                  <td className="capitalize" style={{ color: b.severity === 'severe' ? 'var(--chart-6)' : b.severity === 'moderate' ? 'var(--chart-2)' : 'var(--chart-5)' }}>
                    {b.severity}
                  </td>
                  <td className="text-gray-600">{b.impact}</td>
                  <td className="text-gray-600">{b.resolution}</td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        )}
      </div>
    </div>
  );

  const renderResources = () => (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {['all', ...types].map((t) => (
          <button
            key={t}
            onClick={() => setSelectedType(t)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${selectedType === t ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-100'}`}
          >
            {t === 'all' ? 'All' : `${TYPE_ICON[t] ?? '•'} ${label(t)}`}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {filtered.map((r) => {
          const scale = Math.max(r.maxCapacity, r.currentDemand, r.baseCapacity, 1);
          return (
            <div key={r.id} className="rounded-lg border border-gray-200 bg-white p-3">
              <div className="mb-2 flex items-start justify-between">
                <div>
                  <div className="font-semibold text-gray-800">
                    {TYPE_ICON[String(r.type)] ?? '•'} {r.name}
                  </div>
                  <div className="text-xs text-gray-500">
                    {label(String(r.type))}
                    {r.recordDate ? ` · recorded ${r.recordDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}` : ''}
                  </div>
                </div>
                <span className="rounded px-2 py-0.5 text-xs font-medium text-white" style={{ backgroundColor: STATUS_COLOR[r.status] }}>
                  {label(r.status)}
                </span>
              </div>
              <div className="relative mb-2 h-4 overflow-hidden rounded bg-gray-100" title="Demand against current and surge capacity">
                <div className="absolute inset-y-0 left-0 bg-gray-300" style={{ width: `${(r.maxCapacity / scale) * 100}%` }} />
                <div className="absolute inset-y-0 left-0 bg-blue-200" style={{ width: `${(r.currentCapacity / scale) * 100}%` }} />
                <div className="absolute inset-y-1 left-0 rounded" style={{ width: `${(r.currentDemand / scale) * 100}%`, backgroundColor: STATUS_COLOR[r.status] }} />
              </div>
              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div>
                  <div className="font-semibold text-gray-800">{fmt(r.baseCapacity)}</div>
                  <div className="text-gray-500">Base</div>
                </div>
                <div>
                  <div className="font-semibold text-gray-800">{fmt(r.currentCapacity)}</div>
                  <div className="text-gray-500">Current</div>
                </div>
                <div>
                  <div className="font-semibold text-gray-800">{fmt(r.currentDemand)}</div>
                  <div className="text-gray-500">Demand</div>
                </div>
                <div>
                  <div className="font-semibold" style={{ color: STATUS_COLOR[r.status] }}>{fmt(r.utilizationRate)}%</div>
                  <div className="text-gray-500">Utilisation</div>
                </div>
              </div>
              <div className="mt-2 text-xs text-gray-600">
                Surge capacity {fmt(r.surgeAvailable)} · flexibility {r.flexibilityScore ?? '—'}
                {r.nextForecast ? ` · ${r.nextForecast.period}: demand ${fmt(r.nextForecast.demand)}` : ''}
              </div>
              {(r.constraints ?? []).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {(r.constraints ?? []).map((c) => (
                    <span key={c} className="rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-700">
                      {c}
                    </span>
                  ))}
                </div>
              )}
              {r.notes && <p className="mt-2 text-xs text-gray-500">{r.notes}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderForecast = () => {
    if (forecast.length === 0) {
      return <p className="rounded-lg bg-white p-3 text-sm text-gray-500">No demand forecasts are recorded on the capacity records.</p>;
    }
    const scale = Math.max(1, ...forecast.map((f) => Math.max(f.demand, f.surgeCapacity)));
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-3">
        <h3 className="mb-2 text-sm font-semibold text-gray-700">Forecast demand against capacity</h3>
        <div className="space-y-2">
          {forecast.map((f) => (
            <div key={f.period}>
              <div className="mb-1 flex justify-between text-xs text-gray-600">
                <span className="font-medium text-gray-800">{f.period}</span>
                <span>
                  demand {fmt(f.demand)} · capacity {fmt(f.capacity)} · with surge {fmt(f.surgeCapacity)}
                  {f.gap > 0 ? ` · shortfall ${fmt(f.gap)}` : ''} · {f.resources} resource{f.resources === 1 ? '' : 's'}
                </span>
              </div>
              <div className="relative h-4 overflow-hidden rounded bg-gray-100">
                <div className="absolute inset-y-0 left-0 bg-gray-300" style={{ width: `${(f.surgeCapacity / scale) * 100}%` }} />
                <div className="absolute inset-y-0 left-0 bg-blue-200" style={{ width: `${(f.capacity / scale) * 100}%` }} />
                <div
                  className="absolute inset-y-1 left-0 rounded"
                  style={{ width: `${(f.demand / scale) * 100}%`, backgroundColor: f.demand > f.surgeCapacity ? 'var(--chart-6)' : f.demand > f.capacity ? 'var(--chart-2)' : 'var(--chart-4)' }}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex gap-3 text-xs text-gray-500">
          <span>■ <span className="text-blue-400">capacity</span></span>
          <span>■ <span className="text-gray-400">surge capacity</span></span>
          <span>▬ demand</span>
        </div>
      </div>
    );
  };

  const renderOptions = () =>
    options.length === 0 ? (
      <p className="rounded-lg bg-white p-3 text-sm text-gray-500">No flexibility options are recorded on the capacity records.</p>
    ) : (
      <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
        {options.map((o) => (
          <div key={o.id} className="rounded-lg border border-gray-200 bg-white p-3">
            <div className="mb-2 flex items-start justify-between">
              <div>
                <div className="font-semibold text-gray-800">{label(String(o.type))}</div>
                <div className="text-xs text-gray-500">{o.resourceName}</div>
              </div>
              <span className="rounded px-2 py-0.5 text-xs font-medium text-white" style={{ backgroundColor: AVAILABILITY_COLOR[o.availability] }}>
                {label(o.availability)}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div>
                <div className="text-base font-semibold text-green-600">+{fmt(o.additionalCapacity)}</div>
                <div className="text-gray-500">Capacity</div>
              </div>
              <div>
                <div className="text-base font-semibold text-gray-800">{o.leadTime}d</div>
                <div className="text-gray-500">Lead time</div>
              </div>
              <div>
                <div className="text-base font-semibold text-gray-800">{money(o.cost)}</div>
                <div className="text-gray-500">{o.costPerUnit != null ? `${money(o.costPerUnit)}/unit` : 'Cost'}</div>
              </div>
            </div>
            {(o.constraints ?? []).length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1 border-t pt-2">
                {(o.constraints ?? []).map((c) => (
                  <span key={c} className="rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-700">
                    {c}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    );

  return (
    <div className={`rounded-lg bg-gray-50 p-3 ${className}`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-gray-800">Capacity Flexibility</h2>
          <p className="text-sm text-gray-600">
            Latest recorded capacity per resource
            {summary.lastRecorded ? `, last record ${summary.lastRecorded.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}` : ''}
          </p>
        </div>
        <div className="flex gap-2">
          {(['overview', 'resources', 'forecast', 'options'] as const).map((view) => (
            <button
              key={view}
              onClick={() => setActiveView(view)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                activeView === view ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-100'
              }`}
            >
              {label(view)}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="mb-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {loading && records.length === 0 ? (
        <p className="p-3 text-center text-sm text-gray-500">Loading capacity records…</p>
      ) : resources.length === 0 ? (
        <p className="p-3 text-center text-sm text-gray-500">
          No capacity records yet. Record resource capacity and demand under production resilience to see flexibility here.
        </p>
      ) : (
        <>
          {activeView === 'overview' && renderOverview()}
          {activeView === 'resources' && renderResources()}
          {activeView === 'forecast' && renderForecast()}
          {activeView === 'options' && renderOptions()}
        </>
      )}
    </div>
  );
};

export default CapacityFlexibilityView;
