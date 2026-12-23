'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Users, Search, Filter, PlusCircle, UserPlus, Shield, Mail } from 'lucide-react';
import apiClient from '@/lib/api-client';
import { apiError, pmPlanningService } from '@/services/pm-planning.service';
import { AllocationDialog } from '@/components/project-management/AllocationDialog';

type Member = {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  projects: number;
  active: boolean;
};

export default function TeamManagementPage() {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all'|'active'|'inactive'>('all');

  const [team, setTeam] = useState<Member[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [showFilters, setShowFilters] = useState(true);
  const [adding, setAdding] = useState(false);
  const [reload, setReload] = useState(0);

  // The team is everyone booked on a project (resource allocations); contact
  // details and department come from their employee record when there is one.
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [allocations, employees] = await Promise.all([
          pmPlanningService.listAllocations(),
          apiClient.get('/hr/employees').then((r) => (Array.isArray(r.data) ? r.data : r.data?.data ?? [])).catch(() => []),
        ]);
        const byKey = new Map<string, Member & { projectIds: Set<string> }>();
        for (const a of allocations) {
          const key = (a.resourceId || a.resourceName || '').toLowerCase();
          if (!key) continue;
          const emp = (employees as any[]).find((e) => String(e.id) === a.resourceId);
          const m = byKey.get(key) ?? {
            id: a.resourceId || a.resourceName || key,
            name: a.resourceName || a.resourceId || 'Unknown',
            email: emp?.email ?? emp?.workEmail ?? '',
            role: a.role ?? '',
            department: emp?.department?.name ?? emp?.departmentName ?? (typeof emp?.department === 'string' ? emp.department : ''),
            projects: 0,
            active: false,
            projectIds: new Set<string>(),
          };
          if (a.status === 'active') {
            m.active = true;
            m.projectIds.add(a.projectId || a.projectName || a.id);
          }
          m.projects = m.projectIds.size;
          byKey.set(key, m);
        }
        if (!cancelled) setTeam(Array.from(byKey.values()).sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '')));
      } catch (err: any) {
        if (!cancelled) {
          setLoadError(apiError(err, 'Failed to load team members'));
          setTeam([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const depts = useMemo(() => ['all', ...Array.from(new Set(team.map(t => t.department).filter(Boolean)))], [team]);
  const filtered = useMemo(() => team.filter(m => {
    const matchSearch = [m.name, m.email, m.role, m.department, m.id].some(v => (v ?? '').toLowerCase().includes(searchTerm.toLowerCase()));
    const matchDept = deptFilter==='all' ? true : m.department === deptFilter;
    const matchStatus = statusFilter==='all' ? true : statusFilter==='active' ? m.active : !m.active;
    return matchSearch && matchDept && matchStatus;
  }), [team, searchTerm, deptFilter, statusFilter]);

  const totalMembers = team.length;
  const projectManagers = useMemo(() => team.filter(m => (m.role ?? '').toLowerCase().includes('project manager')).length, [team]);
  const activeProjects = useMemo(() => team.reduce((sum, m) => sum + (m.active ? m.projects : 0), 0), [team]);
  const departmentCount = useMemo(() => new Set(team.map(m => m.department).filter(Boolean)).size, [team]);

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
          Team Management
        </h1>
        <p className="text-gray-600 mt-2">Manage project teams and roles</p>
      </div>

      {/* Action Bar */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col md:flex-row gap-2 justify-between">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 h-4 w-4" />
            <input
              type="text"
              placeholder="Search team members..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setShowFilters((v) => !v)}>
              <Filter />
              Filter
            </Button>
            <Button onClick={() => setAdding(true)}>
              <UserPlus />
              Add Team Member
            </Button>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">Team Members</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalMembers}</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">Project Managers</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{projectManagers}</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">Active Projects</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{activeProjects}</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">Departments</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{departmentCount}</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Filters */}
      {showFilters && <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="flex items-center gap-3">
          <Filter className="h-4 w-4 text-gray-500" />
          <select value={deptFilter} onChange={(e)=>setDeptFilter(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
            {depts.map(d => <option key={d} value={d}>{d==='all'?'All Departments':d}</option>)}
          </select>
          <select value={statusFilter} onChange={(e)=>setStatusFilter(e.target.value as any)} className="h-8 rounded border border-gray-300 px-2 text-sm">
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>}

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
                <th>Department</th>
                <th>Projects</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr><td colSpan={6} className="text-center text-gray-500">Loading team members…</td></tr>
              )}
              {!isLoading && loadError && (
                <tr><td colSpan={6} className="text-center text-red-600">{loadError}</td></tr>
              )}
              {!isLoading && !loadError && filtered.map(m => (
                <tr key={m.id}>
                  <td>
                    <div className="flex flex-col">
                      <span className="font-medium text-gray-900">{m.name}</span>
                      <span className="text-xs text-gray-500">{m.id} • {m.email}</span>
                    </div>
                  </td>
                  <td className="text-gray-700">{m.role}</td>
                  <td className="text-gray-700">{m.department}</td>
                  <td className="text-gray-700">{m.projects}</td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs rounded ${m.active?'bg-green-50 text-green-700':'bg-gray-100 text-gray-700'}`}>{m.active?'Active':'Inactive'}</span>
                  </td>
                  <td className="text-right">
                    <div className="flex justify-end gap-3">
                      <button
                        disabled={!m.email}
                        title={m.email ? `Email ${m.email}` : 'No email on file'}
                        onClick={() => { window.location.href = `mailto:${m.email}`; }}
                        className="text-gray-700 hover:text-gray-900 flex items-center gap-1 disabled:opacity-40"
                      ><Mail className="h-4 w-4" /> Contact</button>
                      <button onClick={() => router.push('/it-admin/users')} className="text-teal-700 hover:text-teal-900 flex items-center gap-1"><Shield className="h-4 w-4" /> Permissions</button>
                    </div>
                  </td>
                </tr>
              ))}
              {!isLoading && !loadError && filtered.length===0 && (
                <tr><td colSpan={6} className="text-center text-gray-500">No team members</td></tr>
              )}
            </tbody>
          </DataGrid>
        </div>
      </div>
      {adding && (
        <AllocationDialog
          title="Add Team Member"
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            setReload((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}
