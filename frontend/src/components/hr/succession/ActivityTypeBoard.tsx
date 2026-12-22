'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { HrDevelopmentService, type ActivityRow, type ActivityType, type DevelopmentPlan } from '@/services/hr-development.service';
import { ACTIVITY_STATUS_LABEL, ActivityDialog, ActivityStatusSelect, HOST_LABEL, fmtDay, money } from './DevelopmentKit';

/**
 * One development-activity type (mentoring, job rotation, leadership
 * programs) across every employee's development plan. Rows are grouped by
 * host (mentor) or by title (program), or listed flat.
 */
export function ActivityTypeBoard({
  type,
  title,
  icon: Icon,
  description,
  groupBy,
  groupLabel,
}: {
  type: ActivityType;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
  groupBy?: 'host' | 'title';
  groupLabel?: string;
}) {
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [plans, setPlans] = useState<DevelopmentPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('all');
  const [adding, setAdding] = useState(false);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([HrDevelopmentService.activities(type), HrDevelopmentService.list()])
      .then(([r, l]) => {
        setRows(r);
        setPlans(Array.isArray(l?.plans) ? l.plans : []);
      })
      .catch((e) => {
        setRows([]);
        setError(e instanceof Error ? e.message : 'Failed to load');
      })
      .finally(() => setLoading(false));
  }, [type]);
  useEffect(() => reload(), [reload]);

  const shown = rows.filter((r) => status === 'all' || r.activity.status === status);
  const count = (s: string) => rows.filter((r) => r.activity.status === s).length;
  const cost = rows.filter((r) => r.activity.status !== 'cancelled').reduce((sum, r) => sum + (r.activity.cost || 0), 0);
  const groups = useMemo(() => {
    if (!groupBy) return [{ key: '', rows: shown }];
    const map = new Map<string, ActivityRow[]>();
    for (const r of shown) {
      const k = (groupBy === 'host' ? r.host : r.activity.title) || 'Not specified';
      map.set(k, [...(map.get(k) ?? []), r]);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([key, list]) => ({ key, rows: list }));
  }, [shown, groupBy]);
  const hostLabel = HOST_LABEL[type] ?? 'Provider';

  return (
    <div className="w-full px-3 py-2">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
            <Icon className="h-6 w-6 text-teal-600" />
            {title}
          </h1>
          <p className="mt-1 text-sm text-gray-600">{description}</p>
        </div>
        <button onClick={() => setAdding(true)} className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700">
          <Plus className="h-4 w-4" /> Add
        </button>
      </div>

      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          { label: 'In progress', value: count('in_progress') },
          { label: 'Planned', value: count('planned') },
          { label: 'Completed', value: count('completed') },
          { label: 'Overdue', value: rows.filter((r) => r.overdue).length },
          { label: 'Cost (not cancelled)', value: money(cost) },
        ].map((c) => (
          <div key={c.label} className="rounded-lg border border-gray-200 bg-white p-3">
            <div className="text-sm text-gray-600">{c.label}</div>
            <div className="mt-1 text-2xl font-bold text-gray-900">{c.value}</div>
          </div>
        ))}
      </div>

      <div className="mb-3">
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm" aria-label="Status">
          <option value="all">All statuses</option>
          {Object.entries(ACTIVITY_STATUS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>

      {loading && <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-700">Loading…</div>}
      {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}
      {!loading && !error && rows.length === 0 && (
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700">
          Nothing recorded yet. Add one here or as an activity on an employee&apos;s development plan.
        </div>
      )}

      <div className="space-y-3">
        {groups
          .filter((g) => (g.rows ?? []).length)
          .map((g) => (
            <div key={g.key || 'all'} className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
              {groupBy && (
                <div className="border-b bg-gray-50 px-4 py-2 text-sm font-semibold text-gray-800">
                  {groupLabel ? `${groupLabel}: ` : ''}
                  {g.key} <span className="font-normal text-gray-500">· {(g.rows ?? []).length}</span>
                </div>
              )}
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-2">Employee</th>
                    {groupBy !== 'title' && <th className="px-4 py-2">Title</th>}
                    {groupBy !== 'host' && <th className="px-4 py-2">{hostLabel}</th>}
                    <th className="px-4 py-2">Dates</th>
                    <th className="px-4 py-2 text-right">Cost</th>
                    <th className="px-4 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(g.rows ?? []).map((r) => (
                    <tr key={`${r.planId}:${r.activity.id}`}>
                      <td className="px-4 py-2">
                        <div className="font-medium text-gray-900">{r.employeeName}</div>
                        <div className="text-xs text-gray-500">{[r.currentRole, r.department].filter(Boolean).join(' · ')}</div>
                      </td>
                      {groupBy !== 'title' && (
                        <td className="px-4 py-2 text-gray-800">
                          {r.activity.title}
                          {r.activity.notes && <div className="text-xs text-gray-500">{r.activity.notes}</div>}
                        </td>
                      )}
                      {groupBy !== 'host' && <td className="px-4 py-2 text-gray-800">{r.host || '—'}</td>}
                      <td className="whitespace-nowrap px-4 py-2 text-gray-700">
                        {fmtDay(r.activity.startDate)} to {fmtDay(r.activity.endDate)}
                        {r.overdue && <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-800">overdue</span>}
                      </td>
                      <td className="px-4 py-2 text-right text-gray-700">{r.activity.cost ? money(r.activity.cost) : '—'}</td>
                      <td className="px-4 py-2">
                        <ActivityStatusSelect planId={r.planId} disabled={r.planState !== 'active'} activityId={r.activity.id} status={r.activity.status} onChanged={reload} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
      </div>

      {adding && (
        <ActivityDialog
          plans={plans}
          fixedType={type}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            reload();
          }}
        />
      )}
    </div>
  );
}
