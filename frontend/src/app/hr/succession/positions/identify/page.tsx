'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Target } from 'lucide-react';
import type { SuccessionPosition } from '@/services/hr-talent.service';
import { LEVEL_TONE, PageState, PlanFieldsDialog, label, usePositions } from '@/components/hr/succession/PositionsKit';

const LEVELS: Array<[string, string]> = [['critical', 'Critical'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']];

export default function Page() {
  const { rows, loading, error, reload } = usePositions();
  const [criticality, setCriticality] = useState('all');
  const [editing, setEditing] = useState<SuccessionPosition | null>(null);
  const shown = rows.filter((r) => criticality === 'all' || r.criticality === criticality);

  return (
    <div className="w-full h-full px-3 py-2">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Target className="h-6 w-6 text-teal-600" />
            Critical Positions
          </h1>
          <p className="text-sm text-gray-600 mt-1">Positions with a succession plan, with what makes each critical. Risk factors are worked out from the plan.</p>
        </div>
        <Link href="/hr/succession/plans/create" className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700">
          Add a position (new plan)
        </Link>
      </div>

      <PageState loading={loading} error={error} empty={!loading && !error && rows.length === 0} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
        {LEVELS.map(([v, l]) => (
          <button
            key={v}
            type="button"
            onClick={() => setCriticality(criticality === v ? 'all' : v)}
            className={`rounded-lg border p-3 text-left ${criticality === v ? 'border-teal-500 bg-teal-50' : 'border-gray-200 bg-white'}`}
          >
            <p className="text-xs font-medium text-gray-600">{l} criticality</p>
            <p className="text-2xl font-bold text-gray-900">{rows.filter((r) => r.criticality === v).length}</p>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {shown.map((p) => (
          <div key={p.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-gray-900">{p.positionTitle}</h3>
                <p className="text-sm text-gray-600">
                  {p.department} · {p.currentHolder || 'vacant'}
                  {p.currentHolderCode ? ` (${p.currentHolderCode})` : ''}
                  {p.location ? ` · ${p.location}` : ''}
                </p>
              </div>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${LEVEL_TONE[p.criticality]}`}>{label(p.criticality)}</span>
            </div>
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              <dt className="text-gray-600">Business impact</dt>
              <dd className="font-medium text-gray-900 capitalize">{label(p.businessImpact)}</dd>
              <dt className="text-gray-600">Replacement difficulty</dt>
              <dd className="font-medium text-gray-900 capitalize">{label(p.replacementDifficulty)}</dd>
              <dt className="text-gray-600">Time to fill</dt>
              <dd className="font-medium text-gray-900">{p.timeToFill !== null ? `${p.timeToFill} days` : '—'}</dd>
              <dt className="text-gray-600">Successors</dt>
              <dd className="font-medium text-gray-900">
                {(p.successors ?? []).length} ({p.readySuccessors} within a year)
              </dd>
              <dt className="text-gray-600">Vacancy reason</dt>
              <dd className="font-medium text-gray-900 capitalize">
                {label(p.reason)}
                {p.retirementDate ? ` · retires ${p.retirementDate}` : ''}
              </dd>
            </dl>
            {(p.keyResponsibilities ?? []).length > 0 && (
              <div className="mt-2">
                <p className="text-xs font-medium uppercase text-gray-500">Key responsibilities</p>
                <ul className="list-disc pl-5 text-sm text-gray-700">
                  {(p.keyResponsibilities ?? []).map((k) => (
                    <li key={k}>{k}</li>
                  ))}
                </ul>
              </div>
            )}
            {(p.risk.actions ?? []).length > 0 && (
              <div className="mt-2 rounded bg-orange-50 p-2">
                <p className="text-xs font-medium uppercase text-orange-700">Risk factors</p>
                <ul className="list-disc pl-5 text-sm text-orange-900">
                  {(p.risk.actions ?? []).map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => setEditing(p)} className="rounded-lg bg-teal-600 px-3 py-2 text-sm font-medium text-white hover:bg-teal-700">
                Assess position
              </button>
              <Link href="/hr/succession/positions/risk" className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
                Risk score {p.risk.score}
              </Link>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <PlanFieldsDialog
          title="Assess position"
          position={editing}
          initial={editing as unknown as Record<string, unknown>}
          fields={[
            { key: 'criticality', label: 'Criticality', kind: 'select', options: LEVELS },
            { key: 'businessImpact', label: 'Business impact', kind: 'select', options: LEVELS },
            { key: 'replacementDifficulty', label: 'Replacement difficulty', kind: 'select', options: [['easy', 'Easy'], ['moderate', 'Moderate'], ['difficult', 'Difficult'], ['very_difficult', 'Very difficult']] },
            { key: 'timeToFill', label: 'Time to fill (days)', kind: 'number' },
            { key: 'reason', label: 'Vacancy reason', kind: 'select', options: [['retirement', 'Retirement'], ['resignation', 'Resignation'], ['promotion', 'Promotion'], ['growth', 'Growth planning'], ['risk_mitigation', 'Risk mitigation']] },
            { key: 'retirementDate', label: 'Holder retirement date', kind: 'date' },
            { key: 'keyResponsibilities', label: 'Key responsibilities', kind: 'list' },
          ]}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
