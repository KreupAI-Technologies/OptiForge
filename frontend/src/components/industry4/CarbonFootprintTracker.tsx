'use client';

import React, { useMemo } from 'react';
import { sustainabilityService } from '@/services/sustainability.service';
import { carbonView, CarbonRecord } from './sustainability-insights';
import { BarList, fmt, label, Panel, RecordForm, Stat, Trend, num } from './sustainability-ui';
import { today, useRecords } from './useRecords';

const SOURCES = ['electricity', 'fuel', 'transportation', 'manufacturing', 'waste', 'supply_chain', 'other'];

export interface CarbonFootprintTrackerProps {
  className?: string;
}

/** Scope 1-3 emissions, targets and offsets from recorded emissions (production/sustainability/carbon-footprint). */
export function CarbonFootprintTracker({ className = '' }: CarbonFootprintTrackerProps) {
  const { rows, loading, error, reload } = useRecords<CarbonRecord>(() => sustainabilityService.getCarbonFootprints() as any);
  const v = useMemo(() => carbonView(rows, today()), [rows]);

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Carbon footprint</h2>
          <p className="text-sm text-gray-600">{loading ? 'Loading…' : `${v.records} emission records. Figures cover the last 12 months in ${v.unit}.`}</p>
        </div>
        <RecordForm
          title="Record emissions"
          fields={[
            { key: 'recordDate', label: 'Date', type: 'date', required: true },
            { key: 'scope', label: 'Scope', type: 'select', options: ['scope1', 'scope2', 'scope3'] },
            { key: 'source', label: 'Source', type: 'select', options: SOURCES },
            { key: 'emissionAmount', label: 'Emissions', type: 'number', required: true },
            { key: 'emissionUnit', label: 'Unit', type: 'select', options: ['kgCO2e', 'tCO2e'] },
            { key: 'targetAmount', label: 'Target for the period', type: 'number' },
            { key: 'dataType', label: 'Data', type: 'select', options: ['actual', 'estimated', 'projected'] },
            { key: 'facilityName', label: 'Facility', type: 'text' },
          ]}
          onSubmit={async (f) => {
            await sustainabilityService.createCarbonFootprint({
              recordDate: f.recordDate, scope: f.scope, source: f.source, emissionAmount: num(f.emissionAmount), emissionUnit: f.emissionUnit,
              targetAmount: num(f.targetAmount), dataType: f.dataType, facilityName: f.facilityName || undefined, isVerified: false,
            } as any);
            await reload();
          }}
        />
      </div>
      {error && <p className="rounded bg-red-50 p-2 text-sm text-red-300">{error}</p>}
      {!loading && !error && v.records === 0 ? (
        <Panel title="No emissions recorded"><p className="text-sm text-gray-600">Record scope 1, 2 and 3 emissions to track the footprint against targets.</p></Panel>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
            <Stat title="Total (12 m)" value={fmt(v.total12, 1)} hint={v.unit} />
            <Stat title="Scope 1" value={fmt(v.scope1, 1)} tone="text-orange-700" hint="direct" />
            <Stat title="Scope 2" value={fmt(v.scope2, 1)} tone="text-yellow-700" hint="purchased energy" />
            <Stat title="Scope 3" value={fmt(v.scope3, 1)} tone="text-purple-700" hint="value chain" />
            <Stat title="Offsets / net" value={`${fmt(v.offsets12, 1)} / ${fmt(v.net12, 1)}`} tone="text-green-700" />
            <Stat title="Verified records" value={v.verifiedShare === null ? '—' : `${v.verifiedShare}%`} hint={v.estimatedShare ? `${v.estimatedShare}% estimated or projected` : undefined} />
          </div>
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
            <Panel title="Monthly emissions by scope">
              <Trend data={v.trend} bars={[
                { key: 'scope1', name: 'Scope 1', color: 'var(--chart-2)', stack: 's' },
                { key: 'scope2', name: 'Scope 2', color: 'var(--chart-2)', stack: 's' },
                { key: 'scope3', name: 'Scope 3', color: 'var(--chart-3)', stack: 's' },
              ]} />
            </Panel>
            <Panel title="Against targets (records with a target)">
              {(v.targets ?? []).length === 0 ? <p className="text-sm text-gray-500">No targets recorded with the emissions.</p> : (
                <div className="space-y-2 text-sm">
                  {(v.targets ?? []).map((t) => (
                    <div key={t.scope} className="flex justify-between">
                      <span className="text-gray-700">{label(t.scope)}</span>
                      <span className={t.vsTarget !== null && t.vsTarget > 0 ? 'text-red-700' : 'text-green-700'}>
                        {fmt(t.current, 1)} of {fmt(t.target, 1)} ({t.vsTarget !== null && t.vsTarget > 0 ? '+' : ''}{t.vsTarget}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
            <Panel title="By source (12 m)"><BarList rows={v.bySource} unit={v.unit} /></Panel>
            <Panel title="By product (12 m)"><BarList rows={v.products} unit={v.unit} empty="No product-level emissions recorded." /></Panel>
          </div>
        </>
      )}
    </div>
  );
}
