'use client';

import Link from 'next/link';
import {
  formatCount,
  timeAgo,
  type ActivityItem,
  type ProductionPanel as ProductionPanelData,
} from '@/services/dashboard-overview.service';

const STATUS_DOT: Record<string, string> = {
  Available: 'bg-green-500',
  Busy: 'bg-blue-500',
  Idle: 'bg-gray-400',
  Maintenance: 'bg-yellow-500',
  Breakdown: 'bg-red-500',
  Inactive: 'bg-gray-300',
};

/** Work orders by stage and the work centers' current status. */
export function ProductionPanel({ data, loading }: { data: ProductionPanelData | null; loading: boolean }) {
  const stages = [
    { label: 'Released', value: data?.released },
    { label: 'In progress', value: data?.inProgress },
    { label: 'On hold', value: data?.onHold },
    { label: 'Completed today', value: data?.completedToday },
  ];
  return (
    <section className="rounded-lg border border-gray-200 bg-white lg:col-span-2">
      <div className="flex items-center justify-between border-b border-gray-200 px-3 py-2">
        <h2 className="text-sm font-semibold text-gray-900">Production</h2>
        <Link href="/production/work-orders" className="text-xs text-primary-700 hover:underline">
          Work orders
        </Link>
      </div>
      <dl className="grid grid-cols-2 divide-x divide-gray-200 border-b border-gray-200 md:grid-cols-4">
        {stages.map((s) => (
          <div key={s.label} className="px-3 py-2">
            <dt className="text-xs text-gray-600">{s.label}</dt>
            <dd className="text-lg font-semibold tabular-nums text-gray-900">{loading ? '–' : formatCount(s.value)}</dd>
          </div>
        ))}
      </dl>
      {!loading && (data?.workCenters.length ?? 0) === 0 && (
        <p className="px-3 py-2 text-sm text-gray-500">
          No work centers yet.{' '}
          <Link href="/production/settings/work-centers" className="text-primary-700 hover:underline">
            Add one
          </Link>
        </p>
      )}
      <ul className="divide-y divide-gray-100">
        {data?.workCenters.map((wc) => (
          <li key={wc.id} className="flex items-center justify-between px-3 py-1.5 text-sm">
            <span className="text-gray-900">
              {wc.name} <span className="ml-1 text-xs text-gray-500">{wc.code}</span>
            </span>
            <span className="flex items-center gap-1.5 text-xs text-gray-600">
              <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[wc.status] ?? 'bg-gray-400'}`} />
              {wc.status}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Latest documents created or moved to a new status, from the audit trail. */
export function ActivityFeed({ items, loading }: { items: ActivityItem[]; loading: boolean }) {
  return (
    <section className="rounded-lg border border-gray-200 bg-white">
      <h2 className="border-b border-gray-200 px-3 py-2 text-sm font-semibold text-gray-900">Recent activity</h2>
      {(loading || items.length === 0) && (
        <p className="px-3 py-2 text-sm text-gray-500">
          {loading ? 'Loading…' : 'No documents created or updated yet.'}
        </p>
      )}
      <ul className="divide-y divide-gray-100">
        {items.map((a) => (
          <li key={a.id} className="flex items-baseline justify-between gap-3 px-3 py-1.5">
            <span className="min-w-0">
              <span className="block truncate text-sm text-gray-900">{a.title}</span>
              <span className="block truncate text-xs text-gray-500">{a.detail}</span>
            </span>
            <span className="whitespace-nowrap text-xs text-gray-500">{timeAgo(a.at)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
