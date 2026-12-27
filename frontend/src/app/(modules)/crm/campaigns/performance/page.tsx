'use client';

import { useEffect, useMemo, useState } from 'react';
import { crmService, asArray } from '@/services/crm.service';
import { DataGrid } from '@/components/data-grid';
import { PeriodButtons, type AnalysisPeriod } from '@/components/crm/PeriodButtons';
import { compactMoney, currencySign } from '@/lib/currency';
import { percentText } from '@/lib/date-text';
import { codeText } from '@/lib/readable';

interface CampaignRow {
  id: string;
  name: string;
  type: string;
  status: string;
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  leads: number;
  converted: number;
  revenue: number;
  spent: number;
  roi: number | null;
  costPerLead: number | null;
  costPerAcquisition: number | null;
  isEmail: boolean;
  /** Whether opens and clicks are recorded for it, even when there were none. */
  tracked: boolean;
}

type SortKey = 'revenue' | 'roi' | 'converted';

const count = (value: number) => value.toLocaleString();
const money = (value: number | null) =>
  value === null ? '-' : `${currencySign()}${value.toLocaleString()}`;
const rate = (part: number, whole: number) => (whole ? `${percentText(part, whole, 1)}%` : '-');

function toRow(row: any, isEmail: boolean): CampaignRow {
  const n = (key: string) => Number(row?.[key]) || 0;
  const optional = (key: string) => (row?.[key] == null ? null : Number(row[key]));
  return {
    id: String(row?.id ?? ''),
    name: row?.name ?? '',
    type: row?.type ?? '',
    status: row?.status ?? '',
    sent: n('sent'),
    delivered: n('delivered'),
    opened: n('opened'),
    clicked: n('clicked'),
    leads: n('leads'),
    converted: n('converted'),
    revenue: n('revenue'),
    spent: n('spent'),
    roi: optional('roi'),
    costPerLead: optional('costPerLead'),
    costPerAcquisition: optional('costPerAcquisition'),
    isEmail,
    tracked: isEmail || Boolean(row?.tracked),
  };
}

export default function CampaignPerformancePage() {
  const [rows, setRows] = useState<CampaignRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<AnalysisPeriod>('year');
  const [sortBy, setSortBy] = useState<SortKey>('revenue');

  useEffect(() => {
    let active = true;
    setLoading(true);
    crmService.emailCampaigns
      .getPerformance(period)
      .then((data: any) => {
        if (!active) return;
        setRows([
          ...asArray(data?.campaigns).map((c: any) => toRow(c, false)),
          ...asArray(data?.emailCampaigns).map((e: any) => toRow(e, true)),
        ]);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setRows([]);
        setError(err instanceof Error ? err.message : 'Campaign results could not be loaded.');
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [period]);

  const sorted = useMemo(
    () => [...rows].sort((a, b) => (b[sortBy] ?? -Infinity) - (a[sortBy] ?? -Infinity)),
    [rows, sortBy],
  );
  const total = (key: 'sent' | 'delivered' | 'opened' | 'clicked' | 'leads' | 'converted' | 'revenue' | 'spent') =>
    rows.reduce((sum, r) => sum + r[key], 0);
  const sent = total('sent');
  // Only campaigns that record opens or clicks count in those rates.
  const tracked = rows.filter((r) => r.tracked);
  const trackedDelivered = tracked.reduce((sum, r) => sum + r.delivered, 0);

  const cards = [
    ['Contacted', count(sent)],
    ['Open rate', rate(total('opened'), trackedDelivered)],
    ['Click rate', rate(total('clicked'), trackedDelivered)],
    ['Leads', count(total('leads'))],
    ['Conversions', count(total('converted'))],
    ['Spent', compactMoney(total('spent'))],
    ['Revenue', compactMoney(total('revenue'))],
  ];
  const funnel: Array<[string, number]> = [
    ['Contacted', sent],
    ['Opened', total('opened')],
    ['Clicked', total('clicked')],
    ['Converted', total('converted')],
  ];

  return (
    <div className="p-3 space-y-2">
      <h1 className="text-xl font-semibold text-gray-900">Campaign Performance</h1>
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      )}
      <PeriodButtons value={period} onChange={setPeriod} />

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-gray-200 bg-white px-3 py-2">
            <p className="text-sm text-gray-600">{label}</p>
            <p className="text-xl font-semibold text-gray-900">{value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-3">
        <h2 className="mb-2 text-base font-semibold text-gray-900">Conversion Funnel</h2>
        <div className="space-y-2">
          {funnel.map(([label, value]) => (
            <div key={label}>
              <div className="mb-1 flex justify-between text-sm">
                <span className="text-gray-700">{label}</span>
                <span className="font-semibold text-gray-900">
                  {count(value)} ({rate(value, sent)})
                </span>
              </div>
              <div className="h-2 rounded-full bg-gray-200">
                <div
                  className="h-2 rounded-full bg-primary-600"
                  style={{ width: `${sent ? Math.min(100, (value / sent) * 100) : 0}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-gray-900">Campaign Comparison</h2>
        <select
          aria-label="Sort campaigns"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="revenue">Sort by revenue</option>
          <option value="roi">Sort by ROI</option>
          <option value="converted">Sort by conversions</option>
        </select>
      </div>

      <DataGrid>
        <thead>
          <tr>
            <th>Campaign</th>
            <th>Type</th>
            <th>Status</th>
            <th>Contacted</th>
            <th>Open rate</th>
            <th>Click rate</th>
            <th>Leads</th>
            <th>Conversions</th>
            <th>Spent</th>
            <th>Revenue</th>
            <th>ROI</th>
            <th>Cost per lead</th>
            <th>Cost per conversion</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((c) => (
            <tr key={`${c.isEmail ? 'email' : 'campaign'}-${c.id}`}>
              <td className="font-medium text-gray-900">{c.name}</td>
              <td>{codeText(c.type)}</td>
              <td>{codeText(c.status)}</td>
              <td>{count(c.sent)}</td>
              <td>{c.opened ? rate(c.opened, c.delivered) : '-'}</td>
              <td>{c.clicked ? rate(c.clicked, c.delivered) : '-'}</td>
              <td>{c.isEmail ? '-' : count(c.leads)}</td>
              <td>{c.isEmail ? '-' : count(c.converted)}</td>
              <td>{c.isEmail ? '-' : money(c.spent)}</td>
              <td>{c.isEmail ? '-' : money(c.revenue)}</td>
              <td>{c.roi === null ? '-' : `${c.roi}%`}</td>
              <td>{money(c.costPerLead)}</td>
              <td>{money(c.costPerAcquisition)}</td>
            </tr>
          ))}
        </tbody>
      </DataGrid>
      {!loading && !error && rows.length === 0 && (
        <p className="text-sm text-gray-600">No campaign ran in this period.</p>
      )}
    </div>
  );
}
