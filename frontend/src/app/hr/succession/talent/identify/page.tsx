'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Star } from 'lucide-react';
import type { TalentRow } from '@/services/hr-talent.service';
import { AssessTalentDialog, BOX_TONE, RULE_TEXT, TalentState, useTalent } from '@/components/hr/succession/TalentKit';

const CLASS_LABEL: Record<TalentRow['classification'], string> = {
  star: 'Stars',
  high_potential: 'High potential',
  core_player: 'Core players',
  solid_performer: 'Solid performers',
  at_risk: 'Needs attention',
  not_reviewed: 'Not reviewed',
};

export default function Page() {
  const { rows, loading, error, reload } = useTalent();
  const [filter, setFilter] = useState<'all' | TalentRow['classification']>('all');
  const [editing, setEditing] = useState<TalentRow | null | 'new'>(null);
  const shown = rows.filter((r) => filter === 'all' || r.classification === filter);

  return (
    <div className="w-full h-full px-3 py-2">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Star className="h-6 w-6 text-teal-600" />
            Talent Identification
          </h1>
          <p className="text-sm text-gray-600 mt-1">{RULE_TEXT}</p>
        </div>
        <button type="button" onClick={() => setEditing('new')} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700">
          Assess potential
        </button>
      </div>

      <TalentState loading={loading} error={error} empty={!loading && !error && rows.length === 0} onAssess={() => setEditing('new')} />

      <div className="grid grid-cols-2 md:grid-cols-6 gap-2 mb-3">
        {(Object.keys(CLASS_LABEL) as TalentRow['classification'][]).map((c) => (
          <button key={c} type="button" onClick={() => setFilter(filter === c ? 'all' : c)} className={`rounded-lg border p-3 text-left ${filter === c ? 'border-teal-500 bg-teal-50' : 'border-gray-200 bg-white'}`}>
            <p className="text-xs font-medium text-gray-600">{CLASS_LABEL[c]}</p>
            <p className="text-2xl font-bold text-gray-900">{rows.filter((r) => r.classification === c).length}</p>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {shown.map((t) => (
          <div key={t.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-gray-900">{t.name}</h3>
                <p className="text-sm text-gray-600">
                  {[t.position, t.department, t.employeeCode].filter(Boolean).join(' · ')}
                </p>
              </div>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${BOX_TONE[t.box] ?? 'bg-gray-100'}`}>{t.box}</span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
              <div className="rounded bg-gray-50 p-2">
                <p className="text-xs text-gray-500">Performance</p>
                <p className="font-semibold capitalize text-gray-900">{t.performance ? `${t.performance} (${t.rating})` : 'Not reviewed'}</p>
              </div>
              <div className="rounded bg-gray-50 p-2">
                <p className="text-xs text-gray-500">Potential</p>
                <p className="font-semibold capitalize text-gray-900">{t.potential}</p>
              </div>
              <div className="rounded bg-gray-50 p-2">
                <p className="text-xs text-gray-500">Successor for</p>
                <p className="font-semibold text-gray-900">{(t.successorFor ?? []).length ? (t.successorFor ?? []).map((s) => s.position).join(', ') : '—'}</p>
              </div>
            </div>
            {(t.strengths ?? []).length > 0 && <p className="mt-2 text-sm text-gray-700"><span className="font-medium">Strengths:</span> {(t.strengths ?? []).join('; ')}</p>}
            {(t.developmentAreas ?? []).length > 0 && <p className="text-sm text-gray-700"><span className="font-medium">Develop:</span> {(t.developmentAreas ?? []).join('; ')}</p>}
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => setEditing(t)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
                Update assessment
              </button>
              <Link href="/hr/succession/talent/profiles" className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
                Profile
              </Link>
            </div>
          </div>
        ))}
      </div>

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
