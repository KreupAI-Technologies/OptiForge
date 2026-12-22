'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Target } from 'lucide-react';
import { HrDevelopmentService, type ReadinessRow } from '@/services/hr-development.service';
import { HrTalentService, type SuccessionPosition } from '@/services/hr-talent.service';
import { LEVEL_TONE, READINESS_LABEL, READINESS_TONE, SuccessorsDialog, label } from '@/components/hr/succession/PositionsKit';
import { PLAN_STATUS_LABEL, PLAN_STATUS_TONE, PlanDialog, fmtDay } from '@/components/hr/succession/DevelopmentKit';

export default function Page() {
  const [rows, setRows] = useState<ReadinessRow[]>([]);
  const [positions, setPositions] = useState<SuccessionPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [readiness, setReadiness] = useState('all');
  const [department, setDepartment] = useState('all');
  const [editPosition, setEditPosition] = useState<SuccessionPosition | null>(null);
  const [startPlan, setStartPlan] = useState<ReadinessRow | null>(null);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([HrDevelopmentService.readiness(), HrTalentService.getSuccessionPositions()])
      .then(([r, p]) => {
        setRows(r);
        setPositions(Array.isArray(p) ? p : []);
      })
      .catch((e) => {
        setRows([]);
        setError(e instanceof Error ? e.message : 'Failed to load readiness');
      })
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => reload(), [reload]);

  const departments = useMemo(() => Array.from(new Set(rows.map((r) => r.targetDepartment).filter(Boolean))).sort(), [rows]);
  const shown = rows.filter((r) => (readiness === 'all' || r.readiness === readiness) && (department === 'all' || r.targetDepartment === department));
  const count = (k: string) => rows.filter((r) => r.readiness === k).length;

  return (
    <div className="w-full px-3 py-2">
      <div className="mb-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
          <Target className="h-6 w-6 text-teal-600" />
          Successor Readiness
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Every successor named on a succession plan, with the readiness recorded on that plan, their talent assessment, gap areas (plan development needs plus open skill gaps) and
          their development plan.
        </p>
      </div>

      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-5">
        <div className="rounded-lg border border-gray-200 bg-white p-3">
          <div className="text-sm text-gray-600">Successors</div>
          <div className="mt-1 text-2xl font-bold text-gray-900">{rows.length}</div>
        </div>
        {Object.entries(READINESS_LABEL).map(([k, v]) => (
          <div key={k} className="rounded-lg border border-gray-200 bg-white p-3">
            <div className="text-sm text-gray-600">{v}</div>
            <div className="mt-1 text-2xl font-bold text-gray-900">{count(k)}</div>
          </div>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap gap-3">
        <select value={readiness} onChange={(e) => setReadiness(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm" aria-label="Readiness">
          <option value="all">All readiness</option>
          {Object.entries(READINESS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select value={department} onChange={(e) => setDepartment(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm" aria-label="Department">
          <option value="all">All departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      {loading && <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-700">Loading…</div>}
      {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}
      {!loading && !error && rows.length === 0 && (
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700">
          No successors named yet. Add successors to a plan under Succession → Plans → Tracking.
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        {shown.map((r) => {
          const position = positions.find((p) => p.id === r.planId) ?? null;
          return (
            <div key={r.key} className="rounded-lg border border-gray-200 bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">{r.employeeName || r.employeeCode}</h3>
                  <p className="text-sm text-gray-600">{[r.currentRole, r.department, r.employeeCode].filter(Boolean).join(' · ') || 'Not in the talent pool'}</p>
                  <p className="mt-1 text-sm text-gray-800">
                    Successor #{r.priority} for <span className="font-medium">{r.targetRole}</span>
                    {r.targetDepartment ? ` · ${r.targetDepartment}` : ''}{' '}
                    <span className={`ml-1 rounded px-1.5 py-0.5 text-xs ${LEVEL_TONE[r.criticality] ?? LEVEL_TONE.unspecified}`}>{label(r.criticality)}</span>
                  </p>
                </div>
                <span className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${READINESS_TONE[r.readiness] ?? 'bg-gray-100 text-gray-700'}`}>
                  {READINESS_LABEL[r.readiness] ?? label(r.readiness)}
                </span>
              </div>
              <p className="mt-2 text-sm text-gray-700">
                Performance {r.performance ?? 'not reviewed'} · potential {r.potential ?? 'not assessed'}
                {r.box ? ` · ${r.box}` : ''} · flight risk {r.risk}
              </p>
              <div className="mt-2">
                <h4 className="text-xs font-semibold uppercase text-gray-500">Gap areas</h4>
                {(r.gapAreas ?? []).length ? (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {(r.gapAreas ?? []).map((g) => (
                      <span key={g} className="rounded bg-orange-50 px-2 py-0.5 text-xs text-orange-800">
                        {g}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-gray-500">None recorded</p>
                )}
              </div>
              <div className="mt-2">
                <h4 className="text-xs font-semibold uppercase text-gray-500">Development plan</h4>
                {r.developmentPlan ? (
                  <div className="mt-1 text-sm text-gray-800">
                    <span className={`rounded px-1.5 py-0.5 text-xs ${PLAN_STATUS_TONE[r.developmentPlan.status]}`}>{PLAN_STATUS_LABEL[r.developmentPlan.status]}</span> {r.developmentPlan.progress}%
                    complete, target {fmtDay(r.developmentPlan.targetDate)}
                    {(r.developmentPlan.openActivities ?? []).length > 0 && (
                      <ul className="mt-1 list-disc pl-5 text-gray-700">
                        {r.developmentPlan.openActivities.slice(0, 4).map((a) => (
                          <li key={a.title}>
                            {a.title} ({(a.status ?? '').replace('_', ' ')}
                            {a.endDate ? `, due ${fmtDay(a.endDate)}` : ''})
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-gray-500">No development plan</p>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {position && (
                  <button onClick={() => setEditPosition(position)} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
                    Update readiness
                  </button>
                )}
                {!r.developmentPlan && r.employeeCode && (
                  <button onClick={() => setStartPlan(r)} className="rounded-lg bg-teal-600 px-3 py-1.5 text-sm text-white hover:bg-teal-700">
                    Start development plan
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {editPosition && (
        <SuccessorsDialog
          position={editPosition}
          onClose={() => setEditPosition(null)}
          onSaved={() => {
            setEditPosition(null);
            reload();
          }}
        />
      )}
      {startPlan && (
        <PlanDialog
          presetEmployeeCode={startPlan.employeeCode}
          presetSuccessionPlanId={startPlan.planId}
          onClose={() => setStartPlan(null)}
          onSaved={() => {
            setStartPlan(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
