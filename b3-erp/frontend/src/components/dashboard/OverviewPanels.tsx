'use client';

import Link from 'next/link';
import {
  BarChart3,
  Calculator,
  DollarSign,
  Factory,
  FolderKanban,
  History,
  ShoppingBag,
  Truck,
  UserCog,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { PremiumCard } from '@/components/dashboard/DashboardWidgets';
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
  const tiles = [
    { label: 'In Progress', value: data?.inProgress, tone: 'blue' },
    { label: 'Completed Today', value: data?.completedToday, tone: 'green' },
    { label: 'On Hold', value: data?.onHold, tone: 'orange' },
    { label: 'Released', value: data?.released, tone: 'purple' },
  ] as const;
  const toneClass: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-900',
    green: 'bg-green-50 text-green-900',
    orange: 'bg-orange-50 text-orange-900',
    purple: 'bg-purple-50 text-purple-900',
  };
  return (
    <PremiumCard className="lg:col-span-2 p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-lg font-black text-gray-900">Production</h3>
        <Link href="/production/work-orders" className="text-xs font-semibold text-blue-600 hover:underline">
          Work orders
        </Link>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        {tiles.map((t) => (
          <div key={t.label} className={`p-3 rounded-xl ${toneClass[t.tone]}`}>
            <p className="text-[10px] font-bold uppercase tracking-tight mb-1 opacity-70">{t.label}</p>
            <p className="text-2xl font-black">{loading ? '—' : formatCount(t.value)}</p>
            <p className="text-[9px] font-medium opacity-60">work orders</p>
          </div>
        ))}
      </div>
      <div className="space-y-2">
        {!loading && (data?.workCenters.length ?? 0) === 0 && (
          <p className="text-xs text-gray-500">
            No work centers yet.{' '}
            <Link href="/production/work-centers" className="text-blue-600 hover:underline">
              Add one
            </Link>
          </p>
        )}
        {data?.workCenters.map((wc) => (
          <div key={wc.id} className="flex items-center justify-between p-2 bg-gray-50 rounded-lg">
            <div className="flex items-center gap-3">
              <div className={`w-2 h-2 rounded-full ${STATUS_DOT[wc.status] ?? 'bg-gray-400'}`}></div>
              <span className="text-xs font-bold text-gray-700">{wc.name}</span>
              <span className="text-[10px] text-gray-400">{wc.code}</span>
            </div>
            <span className="text-[10px] font-black text-gray-600 uppercase">{wc.status}</span>
          </div>
        ))}
      </div>
    </PremiumCard>
  );
}

const MODULE_ICON: Record<string, { icon: LucideIcon; bg: string; fg: string }> = {
  procurement: { icon: ShoppingBag, bg: 'bg-indigo-100', fg: 'text-indigo-600' },
  production: { icon: Factory, bg: 'bg-orange-100', fg: 'text-orange-600' },
  logistics: { icon: Truck, bg: 'bg-purple-100', fg: 'text-purple-600' },
  finance: { icon: DollarSign, bg: 'bg-green-100', fg: 'text-green-600' },
  crm: { icon: Users, bg: 'bg-blue-100', fg: 'text-blue-600' },
  hr: { icon: UserCog, bg: 'bg-pink-100', fg: 'text-pink-600' },
  projects: { icon: FolderKanban, bg: 'bg-amber-100', fg: 'text-amber-600' },
  'after-sales': { icon: Wrench, bg: 'bg-emerald-100', fg: 'text-emerald-600' },
  estimation: { icon: Calculator, bg: 'bg-violet-100', fg: 'text-violet-600' },
};

/** Latest documents created or moved to a new status, from the audit trail. */
export function ActivityFeed({ items, loading }: { items: ActivityItem[]; loading: boolean }) {
  return (
    <PremiumCard className="p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-lg font-black text-gray-900">Recent Activity</h3>
        <History className="w-5 h-5 text-purple-600" />
      </div>
      {loading && <p className="text-xs text-gray-500">Loading…</p>}
      {!loading && items.length === 0 && (
        <p className="text-xs text-gray-500">No documents created or updated yet.</p>
      )}
      <div className="space-y-3">
        {items.map((a) => {
          const m = MODULE_ICON[a.module] ?? { icon: BarChart3, bg: 'bg-gray-100', fg: 'text-gray-600' };
          const Icon = m.icon;
          return (
            <div key={a.id} className="flex items-start gap-3 p-2 hover:bg-gray-50 rounded-lg transition-colors">
              <div className={`w-8 h-8 ${m.bg} rounded-full flex items-center justify-center flex-shrink-0`}>
                <Icon className={`w-4 h-4 ${m.fg}`} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-gray-800 truncate">{a.title}</p>
                <p className="text-[10px] text-gray-500">{a.detail}</p>
              </div>
              <span className="text-[9px] text-gray-400 whitespace-nowrap">{timeAgo(a.at)}</span>
            </div>
          );
        })}
      </div>
    </PremiumCard>
  );
}
