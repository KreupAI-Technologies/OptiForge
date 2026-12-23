'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Activity, Search, Filter, Download, TrendingUp, Calendar, User, Layers } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { getProjectPerformance, ProjectHealth, ProjectPerformance } from '@/services/project-performance.service';

export default function ProgressTrackingPage() {
  const router = useRouter();
  const [showFilters, setShowFilters] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'on_track' | 'at_risk' | 'delayed' | 'completed'>('all');
  const [managerFilter, setManagerFilter] = useState<string>('all');

  type Project = {
    id: string;
    name: string;
    code: string;
    client: string;
    manager: string;
    startDate: string;
    endDate: string;
    progress: number; // 0-100
    status: 'on_track' | 'at_risk' | 'delayed' | 'completed';
    tasksDone: number;
    tasksTotal: number;
    openRisks: number;
    budgetUsedPct: number; // 0-100
  };

  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [summary, setSummary] = useState<ProjectPerformance['summary'] | null>(null);

  useEffect(() => {
    let cancelled = false;
    const HEALTH: Record<ProjectHealth, Project['status']> = {
      'on-track': 'on_track',
      'not-started': 'on_track',
      'at-risk': 'at_risk',
      critical: 'delayed',
      closed: 'completed',
    };
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const perf = await getProjectPerformance();
        const mapped: Project[] = (perf.projects ?? []).map((p) => ({
          id: p.id,
          name: p.projectName,
          code: p.projectCode || '-',
          client: p.client || '-',
          manager: p.manager || '-',
          startDate: p.start ?? '',
          endDate: p.end ?? '',
          progress: p.progress,
          status: HEALTH[p.status] ?? 'on_track',
          tasksDone: p.tasksDone,
          tasksTotal: p.tasks,
          openRisks: p.openIssues,
          budgetUsedPct: p.budgetUsedPct === null ? 0 : Math.min(100, Math.round(p.budgetUsedPct)),
        }));
        if (!cancelled) {
          setProjects(mapped);
          setSummary(perf.summary);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load progress');
          setProjects([]);
          setSummary(null);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const managers = useMemo(() => ['all', ...Array.from(new Set(projects.map(p => p.manager)))], [projects]);
  const filtered = useMemo(() => {
    return projects.filter(p => {
      const matchesSearch = [p.name, p.code, p.client, p.manager]
        .some(v => v.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesStatus = statusFilter === 'all' ? true : p.status === statusFilter;
      const matchesManager = managerFilter === 'all' ? true : p.manager === managerFilter;
      return matchesSearch && matchesStatus && matchesManager;
    });
  }, [projects, searchTerm, statusFilter, managerFilter]);


  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
          Progress Tracking
        </h1>
        <p className="text-gray-600 mt-2">Monitor project progress and completion status</p>
      </div>

      {/* Action Bar */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col md:flex-row gap-2 justify-between">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 h-4 w-4" />
            <input
              type="text"
              placeholder="Search projects..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setShowFilters((v) => !v)} aria-pressed={showFilters}>
              <Filter />
              Filter
            </Button>
            <Button onClick={() => exportToCsv('progress-tracking', filtered)}>
              <Download />
              Export Report
            </Button>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">Average Progress (live)</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{summary?.avgProgress == null ? '—' : `${summary.avgProgress}%`}</p>
            </div>
            <Activity className="h-4 w-4 text-gray-400" />
          </div>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">On Track</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{summary?.onTrack ?? 0}</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">At Risk or Critical</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{(summary?.atRisk ?? 0) + (summary?.critical ?? 0)}</p>
            </div>
            <Activity className="h-4 w-4 text-gray-400" />
          </div>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">Completed Tasks</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{summary?.tasksDone ?? 0}</p>
            </div>
            <Activity className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className={`bg-white rounded-lg border border-gray-200 p-3 mb-2 ${showFilters ? '' : 'hidden'}`}>
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-gray-500" />
            <span className="text-sm text-gray-600">Filters:</span>
          </div>
          <div className="flex gap-2 flex-1">
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value as any); }}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Status</option>
              <option value="on_track">On Track</option>
              <option value="at_risk">At Risk</option>
              <option value="delayed">Delayed</option>
              <option value="completed">Completed</option>
            </select>
            <select
              value={managerFilter}
              onChange={(e) => { setManagerFilter(e.target.value); }}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              {managers.map(m => (
                <option key={m} value={m}>{m === 'all' ? 'All Managers' : m}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => {setStatusFilter('all'); setManagerFilter('all'); setSearchTerm('');}}>Reset</Button>
            <Button onClick={() => exportToCsv('progress-tracking', filtered)}>
              <Download /> Export
            </Button>
          </div>
        </div>
      </div>

      {/* Projects table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Project</th>
                <th>Manager</th>
                <th>Timeline</th>
                <th>Progress</th>
                <th>Tasks</th>
                <th>Open issues</th>
                <th>Budget</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(p => (
                <tr key={p.id}>
                  <td>
                    <div className="flex flex-col">
                      <span className="font-medium text-gray-900">{p.name}</span>
                      <span className="text-xs text-gray-500">{p.code} • {p.client}</span>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center gap-2 text-gray-700"><User className="h-4 w-4 text-gray-500" /> {p.manager}</div>
                  </td>
                  <td className="text-gray-700">
                    <div className="flex items-center gap-2"><Calendar className="h-4 w-4 text-gray-500" /> {p.startDate} → {p.endDate}</div>
                  </td>
                  <td>
                    <div className="w-44">
                      <div className="h-2 w-full bg-gray-100 rounded">
                        <div
                          className={`h-2 rounded ${p.status === 'on_track' ? 'bg-green-500' : p.status === 'at_risk' ? 'bg-yellow-500' : p.status === 'delayed' ? 'bg-red-500' : 'bg-teal-600'}`}
                          style={{ width: `${p.progress}%` }}
                        />
                      </div>
                      <div className="mt-1 text-xs text-gray-600">{p.progress}% • {(p.status ?? '').replace('_',' ')}</div>
                    </div>
                  </td>
                  <td className="text-gray-700">{p.tasksDone}/{p.tasksTotal}</td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs rounded ${p.openRisks === 0 ? 'bg-green-50 text-green-700' : p.openRisks < 3 ? 'bg-yellow-50 text-yellow-700' : 'bg-red-50 text-red-700'}`}>{p.openRisks}</span>
                  </td>
                  <td>
                    <div className="w-32">
                      <div className="h-2 w-full bg-gray-100 rounded">
                        <div className="h-2 rounded bg-indigo-500" style={{ width: `${p.budgetUsedPct}%` }} />
                      </div>
                      <div className="mt-1 text-xs text-gray-600">{p.budgetUsedPct}% used</div>
                    </div>
                  </td>
                  <td className="text-right">
                    <button onClick={() => router.push(`/project-management/${encodeURIComponent(p.id)}`)} className="text-teal-700 hover:text-teal-900 flex items-center gap-1"><Layers className="h-4 w-4" /> View</button>
                  </td>
                </tr>
              ))}
              {isLoading && (
                <tr><td colSpan={8} className="text-center text-gray-500">Loading progress...</td></tr>
              )}
              {!isLoading && loadError && (
                <tr><td colSpan={8} className="text-center text-red-600">{loadError}</td></tr>
              )}
              {!isLoading && !loadError && filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center text-gray-500">No results</td>
                </tr>
              )}
            </tbody>
          </DataGrid>
        </div>
      </div>
    </div>
  );
}
