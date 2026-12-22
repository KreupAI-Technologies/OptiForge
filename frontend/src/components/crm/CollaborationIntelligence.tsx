'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Users, Target, AlertTriangle, Clock, CheckCircle, XCircle, PlayCircle } from 'lucide-react';
import { crmService, asArray } from '@/services/crm.service';
import { useAuth } from '@/context/AuthContext';
import CrmDataState from './CrmDataState';

/**
 * Team follow-ups: the open CRM tasks (crm_tasks) the sales team shares,
 * with quick actions to pick one up or dismiss it. Task details are edited
 * on the task board.
 */
export interface Recommendation {
  id: string;
  title: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
  status: string;
  assignedTo: string;
  relatedTo: string;
  dueDate: string;
}

const priorityColors: Record<string, string> = {
  high: 'bg-red-100 text-red-700',
  medium: 'bg-yellow-100 text-yellow-700',
  low: 'bg-gray-100 text-gray-700',
};

const CLOSED = new Set(['completed', 'done', 'cancelled']);

const relatedName = (value: unknown): string => {
  if (!value) return '';
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return parsed?.name ?? parsed?.id ?? value;
    } catch {
      return value;
    }
  }
  return (value as any)?.name ?? '';
};

const toItem = (t: any): Recommendation => ({
  id: String(t.id ?? ''),
  title: t.title ?? t.subject ?? '',
  description: t.description ?? '',
  priority: t.priority === 'high' || t.priority === 'low' ? t.priority : 'medium',
  status: t.status ?? 'todo',
  assignedTo: t.assignedToName ?? '',
  relatedTo: relatedName(t.relatedTo),
  dueDate: t.dueDate ?? '',
});

export default function CollaborationIntelligence() {
  const { user } = useAuth();
  const [items, setItems] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filterPriority, setFilterPriority] = useState<string>('all');
  const [mineOnly, setMineOnly] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = asArray<any>(await crmService.tasks.getAll());
      setItems(rows.map(toItem).filter((t) => !CLOSED.has(t.status)));
      setError(null);
    } catch (e) {
      setItems([]);
      setError(e instanceof Error ? e.message : 'Failed to load team tasks');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const update = async (item: Recommendation, patch: Record<string, unknown>, remove: boolean) => {
    setBusyId(item.id);
    setActionError(null);
    try {
      const saved = await crmService.tasks.update(item.id, patch);
      setItems((prev) => (remove ? prev.filter((x) => x.id !== item.id) : prev.map((x) => (x.id === item.id ? toItem(saved) : x))));
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  };

  const dismiss = (item: Recommendation) => {
    if (!window.confirm(`Dismiss "${item.title}"? The task is marked cancelled.`)) return;
    update(item, { status: 'cancelled' }, true);
  };

  const takeAction = (item: Recommendation) =>
    update(
      item,
      {
        status: 'in_progress',
        ...(item.assignedTo ? {} : { assignedToId: user?.id ?? null, assignedToName: user?.fullName ?? null }),
      },
      false,
    );

  const today = new Date().toISOString().slice(0, 10);
  const visible = items.filter(
    (i) =>
      (filterPriority === 'all' || i.priority === filterPriority) &&
      (!mineOnly || (!!user?.fullName && i.assignedTo === user.fullName)),
  );
  const stats = {
    open: items.length,
    high: items.filter((i) => i.priority === 'high').length,
    overdue: items.filter((i) => i.dueDate && i.dueDate.slice(0, 10) < today).length,
    unassigned: items.filter((i) => !i.assignedTo).length,
    inProgress: items.filter((i) => i.status === 'in_progress').length,
  };

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center">
            <Users className="h-8 w-8 text-purple-600 mr-3" />
            Team Follow-ups
          </h2>
          <p className="text-gray-600 mt-1">Open tasks shared by the sales team. Pick one up or dismiss it; edit details on the task board.</p>
        </div>
        <Link href="/crm/advanced-features/task-management" className="text-sm text-purple-700 hover:underline">
          Open task board →
        </Link>
      </div>

      <CrmDataState
        loading={loading}
        error={error}
        empty={!loading && !error && items.length === 0}
        loadingText="Loading team tasks…"
        emptyText="No open team tasks."
      />
      {actionError && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{actionError}</div>}

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        {(
          [
            ['Open', stats.open, Target, 'bg-purple-50 border-purple-200 text-purple-800'],
            ['High priority', stats.high, AlertTriangle, 'bg-red-50 border-red-200 text-red-800'],
            ['Overdue', stats.overdue, Clock, 'bg-orange-50 border-orange-200 text-orange-800'],
            ['Unassigned', stats.unassigned, Users, 'bg-blue-50 border-blue-200 text-blue-800'],
            ['In progress', stats.inProgress, PlayCircle, 'bg-green-50 border-green-200 text-green-800'],
          ] as const
        ).map(([label, value, Icon, cls]) => (
          <div key={label} className={`rounded-lg p-3 border ${cls}`}>
            <div className="flex items-center justify-between">
              <span className="text-sm">{label}</span>
              <Icon className="h-5 w-5" />
            </div>
            <div className="text-2xl font-bold mt-1">{value}</div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3 flex items-center gap-3">
        <select
          value={filterPriority}
          onChange={(e) => setFilterPriority(e.target.value)}
          className="px-4 py-2 border border-gray-300 rounded-lg"
          aria-label="Priority"
        >
          <option value="all">All priorities</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />
          Only mine
        </label>
        <div className="flex-1" />
        <span className="text-sm text-gray-600">{visible.length} tasks</span>
      </div>

      <div className="space-y-2">
        {visible.map((item) => {
          const overdue = item.dueDate && item.dueDate.slice(0, 10) < today;
          return (
            <div key={item.id} className="bg-white rounded-lg border border-gray-200 p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <h3 className="font-semibold text-gray-900">{item.title}</h3>
                    <span className={`px-2 py-0.5 text-xs font-semibold rounded-full capitalize ${priorityColors[item.priority]}`}>{item.priority}</span>
                    <span className="px-2 py-0.5 text-xs rounded-full bg-gray-100 text-gray-700">{(item.status ?? '').replace(/_/g, ' ')}</span>
                    {overdue && <span className="px-2 py-0.5 text-xs rounded-full bg-orange-100 text-orange-700">overdue</span>}
                  </div>
                  {item.description && <p className="text-sm text-gray-700 mb-1">{item.description}</p>}
                  <p className="text-xs text-gray-500">
                    {[
                      item.relatedTo && `Related to ${item.relatedTo}`,
                      item.assignedTo ? `Assigned to ${item.assignedTo}` : 'Unassigned',
                      item.dueDate && `Due ${item.dueDate.slice(0, 10)}`,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => dismiss(item)}
                    disabled={busyId === item.id}
                    className="flex items-center gap-1 px-3 py-2 text-gray-700 hover:bg-gray-100 rounded-lg text-sm"
                  >
                    <XCircle className="h-4 w-4" /> Dismiss
                  </button>
                  {item.status !== 'in_progress' ? (
                    <button
                      type="button"
                      onClick={() => takeAction(item)}
                      disabled={busyId === item.id}
                      className="flex items-center gap-1 px-3 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-sm"
                    >
                      <PlayCircle className="h-4 w-4" /> Take Action
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => update(item, { status: 'completed' }, true)}
                      disabled={busyId === item.id}
                      className="flex items-center gap-1 px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm"
                    >
                      <CheckCircle className="h-4 w-4" /> Complete
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
