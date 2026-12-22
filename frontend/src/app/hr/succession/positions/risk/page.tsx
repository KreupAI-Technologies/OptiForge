'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { LEVEL_TONE, PageState, READINESS_LABEL, label, usePositions } from '@/components/hr/succession/PositionsKit';

const bar = (n: number) => (n >= 75 ? 'bg-red-500' : n >= 55 ? 'bg-orange-500' : n >= 35 ? 'bg-yellow-500' : 'bg-green-500');
const COMPONENTS: Array<{ key: 'successorGap' | 'criticality' | 'retirement' | 'replacement'; label: string; weight: number }> = [
  { key: 'successorGap', label: 'Successor gap', weight: 40 },
  { key: 'criticality', label: 'Criticality', weight: 25 },
  { key: 'retirement', label: 'Retirement', weight: 20 },
  { key: 'replacement', label: 'Hard to replace', weight: 15 },
];

export default function Page() {
  const { rows, loading, error } = usePositions();
  const [level, setLevel] = useState('all');
  const sorted = [...rows].sort((a, b) => b.risk.score - a.risk.score);
  const shown = sorted.filter((r) => level === 'all' || r.risk.level === level);
  const avg = rows.length ? Math.round(rows.reduce((s, r) => s + (Number(r.risk.score) || 0), 0) / (rows.length || 1)) : 0;

  return (
    <div className="w-full h-full px-3 py-2">
      <div className="mb-3">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <AlertTriangle className="h-6 w-6 text-teal-600" />
          Succession Risk Assessment
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          Risk score (0-100) = successor gap 40% (none 100, 3-5 yrs 80, 2-3 yrs 60, 1 yr 30, ready now 0) + criticality 25% + retirement 20% (within 2 yrs 100, 5 yrs 50)
          + replacement difficulty 15% (not assessed counts as 50). 75+ critical, 55+ high, 35+ medium.
        </p>
      </div>

      <PageState loading={loading} error={error} empty={!loading && !error && rows.length === 0} />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-3">
        <div className="rounded-lg border border-gray-200 bg-white p-3">
          <p className="text-xs font-medium text-gray-600">Average score</p>
          <p className="text-2xl font-bold text-gray-900">{avg}</p>
        </div>
        {(['critical', 'high', 'medium', 'low'] as const).map((l) => (
          <button key={l} type="button" onClick={() => setLevel(level === l ? 'all' : l)} className={`rounded-lg border p-3 text-left ${level === l ? 'border-teal-500 bg-teal-50' : 'border-gray-200 bg-white'}`}>
            <p className="text-xs font-medium text-gray-600 capitalize">{l}</p>
            <p className="text-2xl font-bold text-gray-900">{rows.filter((r) => r.risk.level === l).length}</p>
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {shown.map((p) => (
          <div key={p.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-gray-900">{p.positionTitle}</h3>
                <p className="text-sm text-gray-600">
                  {p.department} · {p.currentHolder || 'vacant'} · nearest successor: {p.bestReadiness ? READINESS_LABEL[p.bestReadiness] : 'none'}
                </p>
              </div>
              <div className="text-right">
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${LEVEL_TONE[p.risk.level]}`}>{p.risk.level}</span>
                <p className="text-2xl font-bold text-gray-900">{p.risk.score}</p>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-2">
              {COMPONENTS.map((c) => (
                <div key={c.key}>
                  <div className="flex justify-between text-xs text-gray-600">
                    <span>
                      {c.label} ({c.weight}%)
                    </span>
                    <span>{p.risk.components[c.key]}</span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-200">
                    <div className={`h-2 rounded-full ${bar(p.risk.components[c.key])}`} style={{ width: `${p.risk.components[c.key]}%` }} />
                  </div>
                </div>
              ))}
            </div>
            {(p.risk.actions ?? []).length > 0 && (
              <ul className="mt-2 list-disc pl-5 text-sm text-gray-700">
                {(p.risk.actions ?? []).map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            )}
            <div className="mt-2 flex gap-3 text-sm">
              <Link href="/hr/succession/plans/tracking" className="font-medium text-teal-700 hover:underline">
                Edit successors
              </Link>
              <Link href="/hr/succession/positions/identify" className="font-medium text-teal-700 hover:underline">
                Assess position ({label(p.replacementDifficulty)})
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
