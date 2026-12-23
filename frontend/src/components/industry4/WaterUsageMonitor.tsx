'use client';

import React, { useMemo } from 'react';
import { sustainabilityService } from '@/services/sustainability.service';
import { waterView, WaterRecord } from './sustainability-insights';
import { BarList, Change, fmt, label, Panel, RecordForm, Stat, Trend, num } from './sustainability-ui';
import { today, useRecords } from './useRecords';

const SOURCES = ['municipal', 'groundwater', 'rainwater', 'recycled', 'surface_water', 'other'];
const USES = ['process', 'cooling', 'cleaning', 'sanitary', 'landscape', 'other'];

export interface WaterUsageMonitorProps {
  className?: string;
}

/** Water use, recycling, discharge and leaks from recorded readings (production/sustainability/water-usage). */
export function WaterUsageMonitor({ className = '' }: WaterUsageMonitorProps) {
  const { rows, loading, error, reload } = useRecords<WaterRecord>(() => sustainabilityService.getWaterUsages() as any);
  const v = useMemo(() => waterView(rows, today()), [rows]);

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Water usage</h2>
          <p className="text-sm text-gray-600">{loading ? 'Loading…' : `${v.records} readings recorded. Figures cover the last 30 days in ${v.unit}.`}</p>
        </div>
        <RecordForm
          title="Record water reading"
          fields={[
            { key: 'recordDate', label: 'Date', type: 'date', required: true },
            { key: 'waterSource', label: 'Source', type: 'select', options: SOURCES },
            { key: 'useType', label: 'Use', type: 'select', options: USES },
            { key: 'consumptionAmount', label: 'Consumption', type: 'number', required: true },
            { key: 'consumptionUnit', label: 'Unit', type: 'select', options: ['m3', 'kL', 'L'] },
            { key: 'recycledAmount', label: 'Recycled', type: 'number' },
            { key: 'dischargeAmount', label: 'Discharged', type: 'number' },
            { key: 'cost', label: 'Cost', type: 'number' },
            { key: 'zoneName', label: 'Zone / meter', type: 'text' },
          ]}
          onSubmit={async (f) => {
            const use = num(f.consumptionAmount) ?? 0;
            const rec = num(f.recycledAmount);
            await sustainabilityService.createWaterUsage({
              recordDate: f.recordDate, waterSource: f.waterSource, useType: f.useType, consumptionAmount: use, consumptionUnit: f.consumptionUnit,
              recycledAmount: rec, recyclingRate: rec !== undefined && use > 0 ? Math.round((rec / use) * 10000) / 100 : undefined,
              dischargeAmount: num(f.dischargeAmount), cost: num(f.cost), zoneName: f.zoneName || undefined, isCompliant: true,
            } as any);
            await reload();
          }}
        />
      </div>
      {error && <p className="rounded bg-red-50 p-2 text-sm text-red-300">{error}</p>}
      {!loading && !error && v.records === 0 ? (
        <Panel title="No readings yet"><p className="text-sm text-gray-600">Record water meter readings to see use, recycling, cost and leaks.</p></Panel>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
            <Stat title="Water used (30 d)" value={`${fmt(v.use30, 1)} ${v.unit}`} hint={<Change value={v.useChange} />} />
            <Stat title="Recycled share" value={v.recycledShare === null ? '—' : `${v.recycledShare}%`} tone="text-cyan-700" />
            <Stat title="Cost (30 d)" value={fmt(v.cost30, 2)} hint={v.costPerUnit === null ? undefined : `${v.costPerUnit} per ${v.unit}`} />
            <Stat title="Open leaks" value={(v.leaks ?? []).length} tone={(v.leaks ?? []).length ? 'text-red-700' : 'text-gray-900'} />
            <Stat title="Non-compliant readings" value={v.nonCompliant} tone={v.nonCompliant ? 'text-red-700' : 'text-gray-900'} />
          </div>
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
            <Panel title={`Last 12 months (${v.unit})`}>
              <Trend data={v.trend} bars={[{ key: 'use', name: 'Used', color: 'var(--chart-7)' }, { key: 'recycled', name: 'Recycled', color: 'var(--chart-4)' }]} />
            </Panel>
            <Panel title="By zone (30 d)">
              <BarList rows={(v.zones ?? []).map((z) => ({ name: z.name, value: z.value, share: z.share, note: z.leak ? <span className="text-xs text-red-700">leak open</span> : null }))} unit={v.unit} />
            </Panel>
            <Panel title="By use (30 d)"><BarList rows={v.byUse} unit={v.unit} /></Panel>
            <Panel title="Leaks not resolved">
              {(v.leaks ?? []).length === 0 ? <p className="text-sm text-gray-500">No open leaks recorded.</p> : (
                <ul className="space-y-1 text-sm text-gray-700">
                  {(v.leaks ?? []).map((l) => <li key={l.id}>{l.date} · {l.zone}{l.location ? ` (${l.location})` : ''} · est. loss {fmt(l.loss, 1)} · {label(l.status)}</li>)}
                </ul>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
