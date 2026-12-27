'use client';

import { useEffect, useState } from 'react';
import { crmService } from '@/services/crm.service';
import { DataGrid } from '@/components/data-grid';
import { PeriodButtons, type AnalysisPeriod } from '@/components/crm/PeriodButtons';
import { percentText } from '@/lib/date-text';
import { codeText } from '@/lib/readable';

interface InteractionAnalysis {
  totalInteractions: number;
  change: number | null;
  successRate: number | null;
  followUpsRequiredCount: number;
  byType: Array<{
    type: string;
    count: number;
    change: number | null;
    successRate: number | null;
    avgDuration: number | null;
  }>;
  byOutcome: Array<{ outcome: string; count: number }>;
  byMonth: Array<{
    month: string;
    total: number;
    calls: number;
    emails: number;
    meetings: number;
    other: number;
  }>;
  byPerformer: Array<{
    performer: string;
    count: number;
    successRate: number | null;
    followUps: number;
  }>;
}

const KINDS = [
  { key: 'calls', label: 'Calls', color: 'var(--chart-1)' },
  { key: 'emails', label: 'Emails', color: 'var(--chart-2)' },
  { key: 'meetings', label: 'Meetings', color: 'var(--chart-3)' },
  { key: 'other', label: 'Other', color: 'var(--chart-4)' },
] as const;

const percent = (value: number | null | undefined) => (value == null ? '-' : `${value}%`);
const changeText = (value: number | null | undefined) =>
  value == null ? 'No earlier period to compare' : `${value > 0 ? '+' : ''}${value}% on the period before`;
const monthText = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });

export default function InteractionsAnalysisPage() {
  const [data, setData] = useState<InteractionAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<AnalysisPeriod>('year');

  useEffect(() => {
    let active = true;
    crmService.crmAnalytics
      .getInteractionAnalysis(period)
      .then((result: InteractionAnalysis) => {
        if (!active) return;
        setData(result);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setData(null);
        setError(err instanceof Error ? err.message : 'The interaction analysis could not be loaded.');
      });
    return () => {
      active = false;
    };
  }, [period]);

  const total = data?.totalInteractions ?? 0;
  const months = data?.byMonth ?? [];
  const busiest = Math.max(1, ...months.map((m) => m.total));
  const cards = [
    ['Total interactions', total.toLocaleString(), changeText(data?.change)],
    ['Success rate', percent(data?.successRate), 'Positive outcomes among positive and negative ones'],
    ['Follow-ups needed', (data?.followUpsRequiredCount ?? 0).toLocaleString(), 'Interactions marked for a follow-up'],
    ['People involved', (data?.byPerformer ?? []).length.toLocaleString(), 'Who logged the interactions'],
  ];

  return (
    <div className="p-3 space-y-2">
      <h1 className="text-xl font-semibold text-gray-900">Interaction Analysis</h1>
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      )}
      <PeriodButtons value={period} onChange={setPeriod} />

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        {cards.map(([label, value, note]) => (
          <div key={label} className="rounded-lg border border-gray-200 bg-white px-3 py-2">
            <p className="text-sm text-gray-600">{label}</p>
            <p className="text-xl font-semibold text-gray-900">{value}</p>
            <p className="text-xs text-gray-500">{note}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
        <div className="lg:col-span-2 rounded-lg border border-gray-200 bg-white p-3">
          <h2 className="mb-2 text-base font-semibold text-gray-900">Interactions per Month</h2>
          <div className="space-y-2">
            {months.map((m) => (
              <div key={m.month}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="text-gray-700">{monthText(m.month)}</span>
                  <span className="font-semibold text-gray-900">{m.total}</span>
                </div>
                <div className="flex h-4 overflow-hidden rounded bg-gray-100">
                  {KINDS.map((kind) => (
                    <div
                      key={kind.key}
                      title={`${kind.label}: ${m[kind.key]}`}
                      style={{ width: `${(m[kind.key] / busiest) * 100}%`, background: kind.color }}
                    />
                  ))}
                </div>
              </div>
            ))}
            {data && months.length === 0 && (
              <p className="text-sm text-gray-600">No interaction was logged in this period.</p>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-3 border-t border-gray-100 pt-3">
            {KINDS.map((kind) => (
              <span key={kind.key} className="flex items-center gap-2 text-sm text-gray-600">
                <span className="h-3 w-3 rounded" style={{ background: kind.color }} />
                {kind.label}
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-3">
          <h2 className="mb-2 text-base font-semibold text-gray-900">Outcomes</h2>
          <div className="space-y-2">
            {(data?.byOutcome ?? []).map((o) => (
              <div key={o.outcome}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="text-gray-700">{codeText(o.outcome)}</span>
                  <span className="font-semibold text-gray-900">
                    {o.count} ({percentText(o.count, total, 1)}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-gray-200">
                  <div
                    className="h-2 rounded-full bg-primary-600"
                    style={{ width: `${total ? (o.count / total) * 100 : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <h2 className="text-base font-semibold text-gray-900">By Type</h2>
      <DataGrid>
        <thead>
          <tr>
            <th>Type</th>
            <th>Count</th>
            <th>Change</th>
            <th>Success rate</th>
            <th>Average duration</th>
          </tr>
        </thead>
        <tbody>
          {(data?.byType ?? []).map((t) => (
            <tr key={t.type}>
              <td className="font-medium text-gray-900">{codeText(t.type)}</td>
              <td>{t.count}</td>
              <td>{percent(t.change)}</td>
              <td>{percent(t.successRate)}</td>
              <td>{t.avgDuration === null ? '-' : `${t.avgDuration} min`}</td>
            </tr>
          ))}
        </tbody>
      </DataGrid>

      <h2 className="text-base font-semibold text-gray-900">By Person</h2>
      <DataGrid>
        <thead>
          <tr>
            <th>Person</th>
            <th>Interactions</th>
            <th>Success rate</th>
            <th>Follow-ups needed</th>
          </tr>
        </thead>
        <tbody>
          {(data?.byPerformer ?? []).map((p) => (
            <tr key={p.performer}>
              <td className="font-medium text-gray-900">{p.performer}</td>
              <td>{p.count}</td>
              <td>{percent(p.successRate)}</td>
              <td>{p.followUps}</td>
            </tr>
          ))}
        </tbody>
      </DataGrid>
    </div>
  );
}
