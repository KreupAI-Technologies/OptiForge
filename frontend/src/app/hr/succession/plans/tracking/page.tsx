'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Clock, Users } from 'lucide-react';
import type { SuccessionPosition } from '@/services/hr-talent.service';
import {
  LEVEL_TONE,
  PageState,
  READINESS_LABEL,
  READINESS_TONE,
  STATUS_LABEL,
  STATUS_TONE,
  SuccessorsDialog,
  label,
  usePositions,
} from '@/components/hr/succession/PositionsKit';

export default function Page() {
  const { rows, loading, error, reload } = usePositions();
  const [status, setStatus] = useState<'all' | SuccessionPosition['status']>('all');
  const [department, setDepartment] = useState('all');
  const [editing, setEditing] = useState<SuccessionPosition | null>(null);

  const departments = useMemo(() => Array.from(new Set(rows.map((r) => r.department))).sort(), [rows]);
  const shown = rows.filter((r) => (status === 'all' || r.status === status) && (department === 'all' || r.department === department));
  const count = (s: SuccessionPosition['status']) => rows.filter((r) => r.status === s).length;

  return (
    <div className="w-full h-full px-3 py-2">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Clock className="h-6 w-6 text-teal-600" />
            Succession Plan Tracking
          </h1>
          <p className="text-sm text-gray-600 mt-1">Each plan&apos;s status follows its nearest successor&apos;s readiness. Keep successors current here.</p>
        </div>
        <Link href="/hr/succession/plans/create" className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700">
          New plan
        </Link>
      </div>

      <PageState loading={loading} error={error} empty={!loading && !error && rows.length === 0} />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-3">
        {[
          ['Plans', rows.length, 'text-blue-900'],
          [STATUS_LABEL.covered, count('covered'), 'text-green-800'],
          [STATUS_LABEL.on_track, count('on_track'), 'text-teal-800'],
          [STATUS_LABEL.developing, count('developing'), 'text-yellow-800'],
          [STATUS_LABEL.no_successor, count('no_successor'), 'text-red-800'],
        ].map(([l, v, tone]) => (
          <div key={String(l)} className="rounded-lg border border-gray-200 bg-white p-3">
            <p className="text-xs font-medium text-gray-600">{l}</p>
            <p className={`text-2xl font-bold ${tone}`}>{v}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3 mb-3 grid grid-cols-1 md:grid-cols-2 gap-2">
        <label className="text-sm font-medium text-gray-700">
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2">
            <option value="all">All</option>
            {Object.entries(STATUS_LABEL).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">
          Department
          <select value={department} onChange={(e) => setDepartment(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2">
            <option value="all">All</option>
            {departments.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-2">
        {shown.map((p) => (
          <div key={p.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold text-gray-900">{p.positionTitle}</h3>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_TONE[p.status]}`}>{STATUS_LABEL[p.status]}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${LEVEL_TONE[p.criticality]}`}>{label(p.criticality)} criticality</span>
                  {p.retirementRisk && <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-800">Retirement risk</span>}
                </div>
                <p className="text-sm text-gray-600">
                  {p.department} · held by {p.currentHolder || '—'}
                  {p.timeline ? ` · timeline ${p.timeline}` : ''}
                  {p.updatedAt ? ` · updated ${p.updatedAt.slice(0, 10)}` : ''}
                </p>
              </div>
              <button type="button" onClick={() => setEditing(p)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
                <Users className="mr-1 inline h-4 w-4" />
                Edit successors
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {(p.successors ?? []).length === 0 && <span className="text-sm text-red-700">No successor named.</span>}
              {(p.successors ?? []).map((s) => (
                <span key={`${s.priority}-${s.employeeName}`} className={`rounded-full px-3 py-1 text-xs font-medium ${READINESS_TONE[s.readiness]}`}>
                  {s.priority}. {s.employeeName}
                  {s.employeeCode ? ` (${s.employeeCode})` : ''} · {READINESS_LABEL[s.readiness]}
                  {s.risk === 'high' ? ' · high flight risk' : ''}
                </span>
              ))}
            </div>
            {(p.developmentNeeds ?? []).length > 0 && (
              <p className="mt-2 text-sm text-gray-700">
                <span className="font-medium">Development needs:</span> {(p.developmentNeeds ?? []).join('; ')}
              </p>
            )}
          </div>
        ))}
      </div>

      {editing && (
        <SuccessorsDialog
          position={editing}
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
