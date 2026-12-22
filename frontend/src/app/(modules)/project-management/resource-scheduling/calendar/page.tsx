'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ChevronLeft, ChevronRight, Search, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { apiError, pmPlanningService, ResourceAllocation } from '@/services/pm-planning.service';

const VIEWS = { Week: 7, '2 Weeks': 14, Month: 28 } as const;
type View = keyof typeof VIEWS;
const DAY = 86_400_000;
const COLORS = ['bg-blue-500', 'bg-green-500', 'bg-purple-500', 'bg-orange-500', 'bg-pink-500', 'bg-teal-500'];

const startOfWeek = (d: Date) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};
const parse = (s?: string | null) => {
  if (!s) return null;
  const d = new Date(`${s.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Timeline of every active resource allocation, one row per person. */
export default function MasterSchedulePage() {
  const router = useRouter();
  const [view, setView] = useState<View>('2 Weeks');
  const [from, setFrom] = useState(() => startOfWeek(new Date()));
  const [allocations, setAllocations] = useState<ResourceAllocation[]>([]);
  const [search, setSearch] = useState('');
  const [project, setProject] = useState('all');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    pmPlanningService
      .listAllocations({ status: 'active' })
      .then(setAllocations)
      .catch((e) => setLoadError(apiError(e, 'Failed to load')))
      .finally(() => setIsLoading(false));
  }, []);

  const span = VIEWS[view];
  const dates = Array.from({ length: span }, (_, i) => new Date(from.getTime() + i * DAY));
  const projects = useMemo(
    () => Array.from(new Set(allocations.map((a) => a.projectName || a.projectPhase || 'Unassigned'))).sort(),
    [allocations],
  );
  const colorOf = (p: string) => COLORS[Math.max(0, projects.indexOf(p)) % COLORS.length];

  const rows = useMemo(() => {
    const map = new Map<string, { name: string; role?: string | null; items: ResourceAllocation[] }>();
    for (const a of allocations) {
      const p = a.projectName || a.projectPhase || 'Unassigned';
      if (project !== 'all' && p !== project) continue;
      const name = a.resourceName || a.resourceId || 'Unnamed';
      if (search && !name.toLowerCase().includes(search.toLowerCase())) continue;
      const row = map.get(name) ?? { name, role: a.role, items: [] };
      row.items.push(a);
      map.set(name, row);
    }
    return Array.from(map.values()).sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));
  }, [allocations, project, search]);

  const move = (dir: number) => setFrom((f) => new Date(f.getTime() + dir * span * DAY));
  const end = dates[dates.length - 1];
  const title = `${from.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className=" px-3 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => router.back()}>
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>
              <div>
                <h1 className="text-xl font-bold text-gray-900">Master Schedule</h1>
                <p className="text-sm text-gray-500">Timeline view of all active resource allocations</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center bg-gray-100 rounded-lg p-1">
                {(Object.keys(VIEWS) as View[]).map((v) => (
                  <Button key={v} variant="ghost" size="sm" className={view === v ? 'bg-white shadow-sm' : ''} onClick={() => setView(v)}>
                    {v}
                  </Button>
                ))}
              </div>
              <Button className="bg-blue-600 hover:bg-blue-700" onClick={() => router.push('/project-management/resource-scheduling/allocation')}>
                <Plus className="h-4 w-4 mr-2" />
                Add Allocation
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-between mt-6 pb-2">
            <div className="flex items-center gap-2">
              <div className="relative w-64">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search resources..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <select value={project} onChange={(e) => setProject(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
                <option value="all">All projects</option>
                {projects.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => move(-1)} aria-label="Previous period">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setFrom(startOfWeek(new Date()))}>
                Today
              </Button>
              <span className="text-sm font-medium text-gray-900">{title}</span>
              <Button variant="outline" size="sm" onClick={() => move(1)} aria-label="Next period">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3 sm:px-6 lg:px-8">
        {isLoading && <div className="text-sm text-gray-500 mb-3">Loading allocations…</div>}
        {loadError && <div className="text-sm text-red-600 mb-3">{loadError}</div>}
        <div className=" bg-white rounded-lg shadow border border-gray-200 overflow-hidden">
          <div className="grid grid-cols-[250px_1fr] border-b border-gray-200">
            <div className="p-4 border-r border-gray-200 bg-gray-50 font-medium text-gray-500 text-sm">Resource</div>
            <div className="grid divide-x divide-gray-100" style={{ gridTemplateColumns: `repeat(${span}, minmax(0, 1fr))` }}>
              {dates.map((d) => (
                <div key={d.toISOString()} className="text-center py-2 bg-gray-50">
                  <div className="text-xs text-gray-500 mb-1">{d.toLocaleDateString(undefined, { weekday: 'short' })}</div>
                  <div className="text-sm font-medium text-gray-900">{d.getDate()}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="divide-y divide-gray-200">
            {!isLoading && rows.length === 0 && <div className="p-4 text-sm text-gray-500">No allocations match.</div>}
            {rows.map((row) => (
              <div key={row.name} className="grid grid-cols-[250px_1fr] group hover:bg-gray-50">
                <div className="p-4 border-r border-gray-200">
                  <p className="font-medium text-gray-900 text-sm">{row.name}</p>
                  <p className="text-xs text-gray-500">{row.role}</p>
                </div>
                <div className="relative grid divide-x divide-gray-100 h-16" style={{ gridTemplateColumns: `repeat(${span}, minmax(0, 1fr))` }}>
                  {dates.map((d) => (
                    <div key={d.toISOString()} className="h-full" />
                  ))}
                  {(row.items ?? []).map((a) => {
                    const s = parse(a.startDate);
                    const e = parse(a.endDate) ?? s;
                    if (!s || !e) return null;
                    const first = Math.max(0, Math.round((s.getTime() - from.getTime()) / DAY));
                    const last = Math.min(span - 1, Math.round((e.getTime() - from.getTime()) / DAY));
                    if (last < 0 || first > span - 1 || last < first) return null;
                    const p = a.projectName || a.projectPhase || 'Unassigned';
                    return (
                      <div
                        key={a.id}
                        title={`${p} · ${a.allocation}% · ${a.startDate} – ${a.endDate}`}
                        className={`absolute top-2 bottom-2 rounded-md ${colorOf(p)} opacity-90 hover:opacity-100 flex items-center px-2 shadow-sm`}
                        style={{ left: `${first * (100 / span)}%`, width: `${(last - first + 1) * (100 / span)}%`, marginLeft: 2, marginRight: 2 }}
                      >
                        <span className="text-xs text-white font-medium truncate">
                          {p} · {a.allocation}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
