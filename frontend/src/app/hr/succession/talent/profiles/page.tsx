'use client';

import { useMemo, useState } from 'react';
import { UserCircle } from 'lucide-react';
import type { TalentRow } from '@/services/hr-talent.service';
import { AssessTalentDialog, BOX_TONE, TalentState, useTalent } from '@/components/hr/succession/TalentKit';
import { READINESS_LABEL } from '@/components/hr/succession/PositionsKit';

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase text-gray-500">{title}</p>
      {items.length ? (
        <ul className="list-disc pl-5 text-sm text-gray-800">
          {items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-gray-400">None recorded</p>
      )}
    </div>
  );
}

export default function Page() {
  const { rows, loading, error, reload } = useTalent();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<TalentRow | null | 'new'>(null);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? rows.filter((r) => [r.name, r.employeeCode, r.department, r.position].join(' ').toLowerCase().includes(q)) : rows;
  }, [rows, search]);

  return (
    <div className="w-full h-full px-3 py-2">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <UserCircle className="h-6 w-6 text-teal-600" />
            Talent Profiles
          </h1>
          <p className="text-sm text-gray-600 mt-1">Assessed employees: performance from reviews, potential, the plans naming them as successor, and their development.</p>
        </div>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, code, department" className="w-64 rounded-lg border border-gray-300 px-3 py-2 text-sm" />
      </div>

      <TalentState loading={loading} error={error} empty={!loading && !error && rows.length === 0} onAssess={() => setEditing('new')} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {shown.map((t) => (
          <div key={t.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-gray-900">{t.name}</h3>
                <p className="text-sm text-gray-600">
                  {[t.position, t.department, t.employeeCode].filter(Boolean).join(' · ')}
                  {t.yearsInCompany !== null ? ` · ${t.yearsInCompany} yr(s) with us` : ''}
                </p>
              </div>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${BOX_TONE[t.box] ?? 'bg-gray-100'}`}>{t.box}</span>
            </div>
            <p className="text-sm text-gray-700">
              Latest review rating: <span className="font-semibold">{t.rating ?? '—'}</span>
              {t.ratingPeriod ? ` (period to ${t.ratingPeriod})` : ''} · potential <span className="font-semibold capitalize">{t.potential}</span>
              {t.assessedBy ? ` · assessed by ${t.assessedBy} on ${String(t.assessedAt ?? '').slice(0, 10)}` : ''}
            </p>
            <div>
              <p className="text-xs font-medium uppercase text-gray-500">Successor for</p>
              {(t.successorFor ?? []).length ? (
                <div className="flex flex-wrap gap-1">
                  {(t.successorFor ?? []).map((s) => (
                    <span key={s.planId} className="rounded bg-teal-50 px-2 py-0.5 text-xs text-teal-900">
                      {s.position} · {READINESS_LABEL[s.readiness] ?? s.readiness}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-400">Not named in any succession plan</p>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <List title="Strengths" items={t.strengths} />
              <List title="Development areas" items={t.developmentAreas} />
              <List title="Career aspirations" items={t.careerAspirations} />
            </div>
            {t.notes && <p className="text-sm text-gray-600">{t.notes}</p>}
            <button type="button" onClick={() => setEditing(t)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
              Update assessment
            </button>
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
