'use client';

import { useState } from 'react';
import { Grid3x3 } from 'lucide-react';
import type { TalentRow } from '@/services/hr-talent.service';
import { AssessTalentDialog, BOX_TONE, RULE_TEXT, TalentState, useTalent } from '@/components/hr/succession/TalentKit';

const POTENTIAL = ['high', 'medium', 'low'] as const;
const PERFORMANCE = ['low', 'medium', 'high'] as const;
const BOX: Record<string, string> = {
  'high/high': 'Star',
  'medium/high': 'High potential',
  'low/high': 'Rough diamond',
  'high/medium': 'High performer',
  'medium/medium': 'Core player',
  'low/medium': 'Inconsistent',
  'high/low': 'Trusted professional',
  'medium/low': 'Effective',
  'low/low': 'Under-performer',
};

export default function Page() {
  const { rows, loading, error, reload } = useTalent();
  const [editing, setEditing] = useState<TalentRow | null | 'new'>(null);
  const notReviewed = rows.filter((r) => !r.performance);

  return (
    <div className="w-full h-full px-3 py-2">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Grid3x3 className="h-6 w-6 text-teal-600" />
            9-Box Talent Matrix
          </h1>
          <p className="text-sm text-gray-600 mt-1">{RULE_TEXT}</p>
        </div>
        <button type="button" onClick={() => setEditing('new')} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700">
          Assess potential
        </button>
      </div>

      <TalentState loading={loading} error={error} empty={!loading && !error && rows.length === 0} onAssess={() => setEditing('new')} />

      <div className="flex gap-2">
        <div className="flex w-6 items-center justify-center">
          <span className="-rotate-90 whitespace-nowrap text-xs font-semibold uppercase text-gray-500">Potential →</span>
        </div>
        <div className="flex-1">
          <div className="grid grid-cols-3 gap-2">
            {POTENTIAL.map((pot) =>
              PERFORMANCE.map((perf) => {
                const name = BOX[`${perf}/${pot}`];
                const people = rows.filter((r) => r.performance === perf && r.potential === pot);
                return (
                  <div key={`${perf}/${pot}`} className={`min-h-[120px] rounded-lg border border-gray-200 p-2 ${BOX_TONE[name] ?? ''}`}>
                    <div className="mb-1 flex justify-between text-xs font-semibold">
                      <span>{name}</span>
                      <span>{people.length}</span>
                    </div>
                    <p className="mb-1 text-[11px] opacity-70">
                      {perf} performance · {pot} potential
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {people.map((p) => (
                        <button key={p.id} type="button" onClick={() => setEditing(p)} className="rounded bg-white/80 px-2 py-0.5 text-xs text-gray-900 shadow-sm hover:bg-white" title={`${p.position} · rating ${p.rating}`}>
                          {p.name}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              }),
            )}
          </div>
          <p className="mt-1 text-center text-xs font-semibold uppercase text-gray-500">Performance →</p>
        </div>
      </div>

      {notReviewed.length > 0 && (
        <div className="mt-3 rounded-lg border border-gray-200 bg-white p-3">
          <h3 className="text-sm font-semibold text-gray-900">Not reviewed ({notReviewed.length})</h3>
          <p className="text-xs text-gray-600">Assessed for potential but no completed performance review yet.</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {notReviewed.map((p) => (
              <span key={p.id} className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-800">
                {p.name} · {p.potential} potential
              </span>
            ))}
          </div>
        </div>
      )}

      {editing && (
        <AssessTalentDialog
          existing={editing === 'new' ? null : editing}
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
