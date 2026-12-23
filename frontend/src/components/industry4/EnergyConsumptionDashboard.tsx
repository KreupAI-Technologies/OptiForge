'use client';

import React, { useMemo } from 'react';
import { sustainabilityService } from '@/services/sustainability.service';
import { energyView, EnergyRecord } from './sustainability-insights';
import { BarList, Change, fmt, Panel, RecordForm, Stat, Trend, num } from './sustainability-ui';
import { today, useRecords } from './useRecords';

const TYPES = ['electricity', 'natural_gas', 'diesel', 'solar', 'wind', 'other_renewable', 'other'];

export interface EnergyConsumptionDashboardProps {
  className?: string;
}

/** Energy use from recorded readings (production/sustainability/energy-consumption). */
export function EnergyConsumptionDashboard({ className = '' }: EnergyConsumptionDashboardProps) {
  const { rows, loading, error, reload } = useRecords<EnergyRecord>(() => sustainabilityService.getEnergyConsumptions() as any);
  const v = useMemo(() => energyView(rows, today()), [rows]);

  const form = (
    <RecordForm
      title="Record energy reading"
      fields={[
        { key: 'recordDate', label: 'Date', type: 'date', required: true },
        { key: 'energyType', label: 'Type', type: 'select', options: TYPES },
        { key: 'consumptionAmount', label: 'Consumption', type: 'number', required: true },
        { key: 'consumptionUnit', label: 'Unit', type: 'select', options: ['kWh', 'MWh', 'm3', 'L', 'kg'] },
        { key: 'cost', label: 'Cost', type: 'number' },
        { key: 'peakDemand', label: 'Peak demand (kW)', type: 'number' },
        { key: 'zoneName', label: 'Zone / meter', type: 'text' },
      ]}
      onSubmit={async (f) => {
        await sustainabilityService.createEnergyConsumption({
          recordDate: f.recordDate, energyType: f.energyType, consumptionAmount: num(f.consumptionAmount), consumptionUnit: f.consumptionUnit,
          cost: num(f.cost), peakDemand: num(f.peakDemand), zoneName: f.zoneName || undefined,
        } as any);
        await reload();
      }}
    />
  );

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Energy consumption</h2>
          <p className="text-sm text-gray-600">{loading ? 'Loading…' : `${v.records} readings recorded. Figures cover the last 30 days in kWh.`}</p>
        </div>
        {form}
      </div>
      {error && <p className="rounded bg-red-50 p-2 text-sm text-red-300">{error}</p>}
      {!loading && !error && v.records === 0 ? (
        <Panel title="No readings yet"><p className="text-sm text-gray-600">Record meter readings (or import them through the API) to see consumption, cost and renewable share.</p></Panel>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
            <Stat title="Electricity & renewables (30 d)" value={`${fmt(v.kwh30)} kWh`} hint={<Change value={v.kwhChange} />} />
            <Stat title="Energy cost (30 d)" value={fmt(v.cost30, 2)} hint={v.costPerKwh === null ? 'no kWh cost' : `${v.costPerKwh} per kWh`} />
            <Stat title="Renewable share" value={v.renewableShare === null ? '—' : `${v.renewableShare}%`} tone="text-green-700" hint="solar, wind, other renewable" />
            <Stat title="Peak demand (30 d)" value={v.peakDemand === null ? '—' : `${fmt(v.peakDemand)} kW`} tone="text-yellow-700" />
            <Stat title="CO2e reported (30 d)" value={v.co2e30 ? fmt(v.co2e30) : '—'} hint="from reading efficiency data" />
          </div>
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
            <Panel title="Last 12 months (kWh)">
              <Trend data={v.trend} bars={[{ key: 'kwh', name: 'Total kWh', color: 'var(--chart-2)' }, { key: 'renewable', name: 'Renewable kWh', color: 'var(--chart-4)' }]} />
            </Panel>
            <Panel title="By zone (30 d, kWh)">
              <BarList rows={(v.zones ?? []).map((z) => ({ name: z.name, value: z.value, share: z.share, note: z.peak ? <span className="text-xs text-gray-500">peak {fmt(z.peak)} kW</span> : null }))} unit="kWh" />
            </Panel>
            <Panel title="By energy type (30 d)">
              <BarList rows={v.byType} />
            </Panel>
            <Panel title="Average hourly profile (30 d)">
              {(v.hourly ?? []).length === 0 ? (
                <p className="text-sm text-gray-500">No hourly breakdown recorded with the readings.</p>
              ) : (
                <div className="flex h-40 items-end gap-0.5">
                  {(v.hourly ?? []).map((h) => (
                    <div key={h.hour} className="flex-1 rounded-t bg-amber-500" style={{ height: `${(h.kwh / Math.max(...v.hourly.map((x) => x.kwh), 1)) * 100}%` }} title={`${h.hour}:00 · ${h.kwh} kWh`} />
                  ))}
                </div>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
