'use client';

import React, { useMemo } from 'react';
import { sustainabilityService } from '@/services/sustainability.service';
import { wasteView, WasteRecord } from './sustainability-insights';
import { BarList, fmt, Panel, RecordForm, Stat, Trend, num } from './sustainability-ui';
import { today, useRecords } from './useRecords';

const TYPES = ['hazardous', 'non_hazardous', 'recyclable', 'organic', 'electronic', 'construction', 'other'];
const METHODS = ['recycled', 'landfill', 'incinerated', 'composted', 'reused', 'treated', 'other'];

export interface WasteReductionMetricsProps {
  className?: string;
}

/** Waste generated, diverted and its net cost from recorded waste (production/sustainability/waste-records). */
export function WasteReductionMetrics({ className = '' }: WasteReductionMetricsProps) {
  const { rows, loading, error, reload } = useRecords<WasteRecord>(() => sustainabilityService.getWasteRecords() as any);
  const v = useMemo(() => wasteView(rows, today()), [rows]);

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Waste reduction</h2>
          <p className="text-sm text-gray-600">{loading ? 'Loading…' : `${v.records} waste records. Figures cover the last 12 months in ${v.unit}.`}</p>
        </div>
        <RecordForm
          title="Record waste"
          fields={[
            { key: 'recordDate', label: 'Date', type: 'date', required: true },
            { key: 'wasteType', label: 'Type', type: 'select', options: TYPES },
            { key: 'disposalMethod', label: 'Disposal', type: 'select', options: METHODS },
            { key: 'wasteAmount', label: 'Quantity', type: 'number', required: true },
            { key: 'wasteUnit', label: 'Unit', type: 'select', options: ['kg', 't'] },
            { key: 'recycledAmount', label: 'Recycled quantity', type: 'number' },
            { key: 'disposalCost', label: 'Disposal cost', type: 'number' },
            { key: 'recyclingRevenue', label: 'Recycling revenue', type: 'number' },
            { key: 'sourceAreaName', label: 'Source area', type: 'text' },
            { key: 'vendorName', label: 'Waste handler', type: 'text' },
          ]}
          onSubmit={async (f) => {
            const qty = num(f.wasteAmount) ?? 0;
            const rec = num(f.recycledAmount);
            await sustainabilityService.createWasteRecord({
              recordDate: f.recordDate, wasteType: f.wasteType, disposalMethod: f.disposalMethod, wasteAmount: qty, wasteUnit: f.wasteUnit,
              recycledAmount: rec, recyclingRate: rec !== undefined && qty > 0 ? Math.round((rec / qty) * 10000) / 100 : undefined,
              disposalCost: num(f.disposalCost), recyclingRevenue: num(f.recyclingRevenue), sourceAreaName: f.sourceAreaName || undefined,
              vendorName: f.vendorName || undefined, isCompliant: true,
            } as any);
            await reload();
          }}
        />
      </div>
      {error && <p className="rounded bg-red-50 p-2 text-sm text-red-300">{error}</p>}
      {!loading && !error && v.records === 0 ? (
        <Panel title="No waste recorded"><p className="text-sm text-gray-600">Record waste by type and disposal method to track diversion from landfill and its cost.</p></Panel>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
            <Stat title="Waste (12 m)" value={`${fmt(v.total12, 1)} ${v.unit}`} />
            <Stat title="Diverted from disposal" value={v.divertedShare === null ? '—' : `${v.divertedShare}%`} tone="text-green-700" hint="recycled, reused, composted" />
            <Stat title="To landfill" value={v.landfillShare === null ? '—' : `${v.landfillShare}%`} tone="text-orange-700" />
            <Stat title="Net cost (12 m)" value={fmt(v.netCost12, 2)} hint={`cost ${fmt(v.cost12, 2)} − revenue ${fmt(v.revenue12, 2)}`} />
            <Stat title="Non-compliant records" value={v.nonCompliant} tone={v.nonCompliant ? 'text-red-700' : 'text-gray-900'} />
          </div>
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
            <Panel title={`Monthly waste (${v.unit})`}>
              <Trend data={v.trend} bars={[{ key: 'total', name: 'Generated', color: 'var(--chart-2)' }, { key: 'recycled', name: 'Recycled', color: 'var(--chart-4)' }]} />
            </Panel>
            <Panel title="By disposal method (12 m)"><BarList rows={v.byMethod} unit={v.unit} /></Panel>
            <Panel title="By waste type (12 m)"><BarList rows={v.byType} unit={v.unit} /></Panel>
            <Panel title="By source area (12 m)"><BarList rows={v.byArea} unit={v.unit} /></Panel>
            {(v.scrapReasons ?? []).length > 0 && (
              <Panel title={`Production scrap by reason (material cost ${fmt(v.scrapCost12, 2)})`}><BarList rows={v.scrapReasons} unit={v.unit} /></Panel>
            )}
          </div>
        </>
      )}
    </div>
  );
}
