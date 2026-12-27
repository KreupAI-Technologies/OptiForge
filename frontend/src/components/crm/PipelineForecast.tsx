'use client';

import React, { useState } from 'react';
import { compactMoney } from '@/lib/currency';

/** One month of the forecast, as the server reports it. */
export interface ForecastPeriod {
  month: string;
  /** Open opportunities expected to close in the month. */
  count: number;
  value: number;
  weighted: number;
  /** Open value at 75% probability or more. */
  committed: number;
  /** Open value at 40% probability or more. */
  bestCase: number;
  /** Value of the deals won in the month. */
  closed: number;
  target: number;
}

const monthText = (month: string) =>
  /^\d{4}-\d{2}$/.test(month)
    ? new Date(`${month}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
    : month;

/** Closed and committed value against the target; null when no target is set. */
export const attainment = (p: Pick<ForecastPeriod, 'closed' | 'committed' | 'target'>): number | null =>
  p.target > 0 ? Math.round(((p.closed + p.committed) / p.target) * 100) : null;

const attainmentText = (value: number | null) => (value === null ? 'No target set' : `${value}% of target`);

export const PipelineForecast: React.FC<{ periods: ForecastPeriod[] }> = ({ periods }) => {
  const thisMonth = new Date().toISOString().slice(0, 7);
  const [month, setMonth] = useState<string | null>(null);
  const selected =
    periods.find((p) => p.month === (month ?? thisMonth)) ?? periods[periods.length - 1];

  const total = (key: 'closed' | 'committed' | 'bestCase' | 'value' | 'target') =>
    periods.reduce((sum, p) => sum + p[key], 0);
  const all = { closed: total('closed'), committed: total('committed'), target: total('target') };

  const cards = [
    ['Won', all.closed, attainmentText(attainment({ ...all, committed: 0 }))],
    ['Committed', all.committed, 'Open deals at 75% or more'],
    ['Best case', total('bestCase'), 'Open deals at 40% or more'],
    ['Open pipeline', total('value'), 'All open deals'],
    ['Target', all.target, attainmentText(attainment(all))],
  ] as const;

  const detail = selected
    ? ([
        ['Won this month', selected.closed],
        ['Committed (75% or more)', selected.committed],
        ['Best case (40% or more)', selected.bestCase],
        ['Weighted by probability', selected.weighted],
        ['Open pipeline', selected.value],
        ['Target', selected.target],
      ] as const)
    : [];

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
        {cards.map(([label, value, note]) => (
          <div key={label} className="rounded-lg border border-gray-200 bg-white px-3 py-2">
            <p className="text-sm text-gray-600">{label}</p>
            <p className="text-xl font-semibold text-gray-900">{compactMoney(value)}</p>
            <p className="text-xs text-gray-500">{note}</p>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-3">
        <h2 className="mb-2 text-base font-semibold text-gray-900">Forecast by Month</h2>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {periods.map((p) => {
            const share = attainment(p);
            return (
              <button
                key={p.month}
                type="button"
                aria-pressed={p === selected}
                onClick={() => setMonth(p.month)}
                className={`w-44 flex-shrink-0 rounded-lg border p-3 text-left ${
                  p === selected ? 'border-primary-500 bg-primary-50' : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                <p className="font-semibold text-gray-900">{monthText(p.month)}</p>
                <p className="mt-1 text-xs text-gray-600">Won {compactMoney(p.closed)}</p>
                <p className="text-xs text-gray-600">Committed {compactMoney(p.committed)}</p>
                <p className="text-xs text-gray-600">Target {compactMoney(p.target)}</p>
                <div className="my-2 h-2 overflow-hidden rounded-full bg-gray-200">
                  <div className="h-2 bg-primary-600" style={{ width: `${Math.min(100, share ?? 0)}%` }} />
                </div>
                <p className="text-xs text-gray-600">{attainmentText(share)}</p>
                <p className="text-xs text-gray-600">
                  {p.count} open {p.count === 1 ? 'deal' : 'deals'}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {selected && (
        <div className="rounded-lg border border-gray-200 bg-white p-3">
          <h2 className="mb-2 text-base font-semibold text-gray-900">{monthText(selected.month)}</h2>
          <dl className="grid grid-cols-2 lg:grid-cols-3 gap-2">
            {detail.map(([label, value]) => (
              <div key={label} className="rounded-lg border border-gray-200 px-3 py-2">
                <dt className="text-sm text-gray-600">{label}</dt>
                <dd className="text-base font-semibold text-gray-900">{compactMoney(value)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
};

export default PipelineForecast;
