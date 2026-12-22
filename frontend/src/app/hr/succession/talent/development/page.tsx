'use client';

import { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle, Clock, Plus, Target, TrendingUp } from 'lucide-react';
import type { DevelopmentPlan } from '@/services/hr-development.service';
import {
  ACTIVITY_TYPE_LABEL,
  ActivityDialog,
  ActivityStatusSelect,
  ClosePlanDialog,
  PLAN_STATUS_LABEL,
  PLAN_STATUS_TONE,
  PlanDialog,
  STATUS_RULE,
  fmtDay,
  money,
  useDevelopmentPlans,
} from '@/components/hr/succession/DevelopmentKit';

type Dialog = { kind: 'new' } | { kind: 'edit' | 'activity' | 'close'; plan: DevelopmentPlan } | null;

export default function Page() {
  const { plans, summary, loading, error, reload } = useDevelopmentPlans();
  const [status, setStatus] = useState('all');
  const [department, setDepartment] = useState('all');
  const [dialog, setDialog] = useState<Dialog>(null);

  const departments = useMemo(() => Array.from(new Set(plans.map((p) => p.department).filter(Boolean))).sort(), [plans]);
  const shown = plans.filter((p) => (status === 'all' || p.status === status) && (department === 'all' || p.department === department));
  const done = () => {
    setDialog(null);
    reload();
  };

  return (
    <div className="w-full px-3 py-2">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
            <TrendingUp className="h-6 w-6 text-teal-600" />
            Individual Development Plans
          </h1>
          <p className="mt-1 text-sm text-gray-600">{STATUS_RULE}</p>
        </div>
        <button onClick={() => setDialog({ kind: 'new' })} className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700">
          <Plus className="h-4 w-4" /> New plan
        </button>
      </div>

      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          { label: 'Active plans', value: summary.active, icon: Target, tone: 'text-teal-700' },
          { label: 'On track', value: summary.onTrack, icon: CheckCircle, tone: 'text-green-700' },
          { label: 'At risk', value: summary.atRisk, icon: AlertCircle, tone: 'text-red-700' },
          { label: 'Not started', value: summary.notStarted, icon: Clock, tone: 'text-gray-700' },
          { label: 'Avg progress', value: `${summary.avgProgress}%`, icon: TrendingUp, tone: 'text-blue-700' },
        ].map((c) => (
          <div key={c.label} className="rounded-lg border border-gray-200 bg-white p-3">
            <div className="flex items-center justify-between text-sm text-gray-600">
              {c.label}
              <c.icon className={`h-4 w-4 ${c.tone}`} />
            </div>
            <div className={`mt-1 text-2xl font-bold ${c.tone}`}>{c.value}</div>
          </div>
        ))}
      </div>
      <p className="mb-3 text-sm text-gray-600">
        Budget across active plans {money(summary.budget)}, spent {money(summary.spent)} (cost of activities in progress or completed).
      </p>

      <div className="mb-3 flex flex-wrap gap-3">
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm" aria-label="Status">
          <option value="all">All statuses</option>
          {Object.entries(PLAN_STATUS_LABEL).map(([k, v]) => (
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
      {!loading && !error && plans.length === 0 && (
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700">No development plans yet. Create one for each successor and high-potential employee.</div>
      )}

      <div className="space-y-3">
        {shown.map((p) => (
          <div key={p.id} className="rounded-lg border border-gray-200 bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">{p.employeeName}</h3>
                <p className="text-sm text-gray-600">
                  {[p.currentRole, p.department, p.employeeCode].filter(Boolean).join(' · ')}
                  {p.targetRole ? ` → ${p.targetRole}` : ''}
                </p>
                <p className="mt-1 text-sm text-gray-600">
                  {fmtDay(p.startDate)} to {fmtDay(p.targetDate)}
                  {p.mentorName ? ` · mentor ${p.mentorName}` : ''} · budget {money(p.budget)}, planned {money(p.plannedCost)}, spent {money(p.spent)}
                  {p.overBudget && <span className="ml-1 font-medium text-red-700">(planned cost over budget)</span>}
                </p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${PLAN_STATUS_TONE[p.status]}`}>{PLAN_STATUS_LABEL[p.status]}</span>
            </div>

            <div className="mt-3">
              <div className="mb-1 flex justify-between text-xs text-gray-600">
                <span>
                  {p.completedActivities} of {p.totalActivities} activities completed
                </span>
                <span>{p.progress}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-gray-200">
                <div className="h-2 rounded-full bg-teal-600" style={{ width: `${p.progress}%` }} />
              </div>
            </div>

            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <div>
                <h4 className="text-xs font-semibold uppercase text-gray-500">Objectives</h4>
                {(p.objectives ?? []).length ? (
                  <ul className="mt-1 list-disc pl-5 text-sm text-gray-800">
                    {(p.objectives ?? []).map((o) => (
                      <li key={o}>{o}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-sm text-gray-500">None recorded</p>
                )}
              </div>
              <div>
                <h4 className="text-xs font-semibold uppercase text-gray-500">Skill gaps</h4>
                {(p.skillGaps ?? []).length ? (
                  <table className="mt-1 w-full text-sm">
                    <tbody>
                      {(p.skillGaps ?? []).map((g) => (
                        <tr key={g.skill}>
                          <td className="py-0.5 text-gray-800">{g.skill}</td>
                          <td className="py-0.5 text-right text-gray-600">
                            level {g.currentLevel} of {g.requiredLevel} needed
                          </td>
                          <td className={`py-0.5 text-right font-medium ${g.gap ? 'text-orange-700' : 'text-green-700'}`}>{g.gap ? `gap ${g.gap}` : 'met'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="mt-1 text-sm text-gray-500">None recorded</p>
                )}
              </div>
            </div>

            <div className="mt-3">
              <h4 className="text-xs font-semibold uppercase text-gray-500">Activities</h4>
              {(p.activities ?? []).length === 0 && <p className="mt-1 text-sm text-gray-500">No activities yet.</p>}
              <ul className="mt-1 divide-y divide-gray-100">
                {(p.activities ?? []).map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-sm">
                    <span className="text-gray-800">
                      <span className="font-medium">{a.title}</span> <span className="text-gray-500">· {ACTIVITY_TYPE_LABEL[a.type]}{a.host ? ` · ${a.host}` : ''}</span>
                      <span className="text-gray-500">
                        {' '}
                        · {fmtDay(a.startDate)} to {fmtDay(a.endDate)}
                        {a.cost ? ` · ${money(a.cost)}` : ''}
                      </span>
                      {p.overdueActivities.includes(a.id) && <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-800">overdue</span>}
                    </span>
                    <ActivityStatusSelect planId={p.id} disabled={p.state !== 'active'} activityId={a.id} status={a.status} onChanged={reload} />
                  </li>
                ))}
              </ul>
            </div>

            {p.state === 'active' && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => setDialog({ kind: 'activity', plan: p })} className="rounded-lg bg-teal-600 px-3 py-1.5 text-sm text-white hover:bg-teal-700">
                  Add activity
                </button>
                <button onClick={() => setDialog({ kind: 'edit', plan: p })} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
                  Edit plan
                </button>
                <button onClick={() => setDialog({ kind: 'close', plan: p })} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
                  Close plan
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {dialog?.kind === 'new' && <PlanDialog onClose={() => setDialog(null)} onSaved={done} />}
      {dialog?.kind === 'edit' && <PlanDialog existing={dialog.plan} onClose={() => setDialog(null)} onSaved={done} />}
      {dialog?.kind === 'activity' && <ActivityDialog plan={dialog.plan} onClose={() => setDialog(null)} onSaved={done} />}
      {dialog?.kind === 'close' && <ClosePlanDialog plan={dialog.plan} onClose={() => setDialog(null)} onSaved={done} />}
    </div>
  );
}
