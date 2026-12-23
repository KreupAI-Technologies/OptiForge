'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Eye, Edit, XCircle, AlertTriangle, Activity, Users, Clock, TrendingUp, Shield, Filter, Download, ArrowUpDown, ChevronLeft, ChevronRight, Zap } from 'lucide-react';
import { ITILService } from '@/services/support.service';
import { exportToCsv } from '@/lib/export';

const COMPANY_ID = process.env.NEXT_PUBLIC_COMPANY_ID || 'company-1';

interface Incident {
  id: string;
  incidentNumber: string;
  title: string;
  description: string;
  reportedBy: string;
  assignedTo: string;
  affectedUsers: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'new' | 'investigating' | 'identified' | 'monitoring' | 'resolved' | 'closed';
  category: 'system_outage' | 'performance' | 'security' | 'data_loss' | 'integration' | 'hardware';
  impact: 'low' | 'medium' | 'high' | 'critical';
  reportedDate: string;
  resolvedDate?: string;
  downtime: number;
  affectedSystems: string[];
  rootCause?: string;
  resolution?: string;
  estimatedResolution?: string;
}


const severityColors = {
  low: 'bg-gray-100 text-gray-700',
  medium: 'bg-blue-100 text-blue-700',
  high: 'bg-orange-100 text-orange-700',
  critical: 'bg-red-100 text-red-700',
};

const statusColors = {
  new: 'bg-blue-100 text-blue-700',
  investigating: 'bg-yellow-100 text-yellow-700',
  identified: 'bg-orange-100 text-orange-700',
  monitoring: 'bg-purple-100 text-purple-700',
  resolved: 'bg-green-100 text-green-700',
  closed: 'bg-gray-100 text-gray-700',
};

const impactColors = {
  low: 'bg-gray-100 text-gray-700',
  medium: 'bg-blue-100 text-blue-700',
  high: 'bg-orange-100 text-orange-700',
  critical: 'bg-red-100 text-red-700',
};

export default function IncidentsPage() {
  const router = useRouter();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [sortField, setSortField] = useState<keyof Incident | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        // ITILService returns { data: ITILIncident[] }; map defensively to
        // this page's richer Incident model with sensible defaults.
        const res = (await ITILService.getIncidents(COMPANY_ID, { limit: 500 })) as any;
        const raw: any[] = Array.isArray(res) ? res : (res?.data ?? res?.incidents ?? []);
        const statusMap: Record<string, Incident['status']> = {
          open: 'new', new: 'new', investigating: 'investigating',
          in_progress: 'investigating', identified: 'identified',
          pending: 'monitoring', monitoring: 'monitoring',
          resolved: 'resolved', closed: 'closed',
        };
        const catMap: Record<string, Incident['category']> = {
          system_outage: 'system_outage', performance: 'performance',
          security: 'security', data_loss: 'data_loss',
          integration: 'integration', hardware: 'hardware',
          infrastructure: 'system_outage',
        };
        const toDateTime = (d: any) => (d ? String(new Date(d).toISOString()).slice(0, 16).replace('T', ' ') : '');
        const mapped: Incident[] = raw.map((i) => ({
          id: String(i.id ?? ''),
          incidentNumber: i.incidentNumber ?? '',
          title: i.title ?? '',
          description: i.description ?? '',
          reportedBy: i.reportedBy ?? '',
          assignedTo: i.assignedTeam ?? i.assignedGroup ?? i.assignedTo ?? '',
          affectedUsers: Number(i.affectedUsers ?? 0),
          severity: i.priority ?? i.impact ?? 'medium',
          status: statusMap[i.status] ?? 'new',
          category: catMap[(i.category ?? '').toString().toLowerCase()] ?? 'system_outage',
          impact: i.impact ?? 'medium',
          reportedDate: toDateTime(i.createdAt),
          resolvedDate: i.resolvedAt ? toDateTime(i.resolvedAt) : undefined,
          downtime: Number(i.downtime ?? 0),
          affectedSystems: Array.isArray(i.affectedSystems) ? i.affectedSystems : [],
          rootCause: i.rootCause ?? undefined,
          resolution: i.resolutionNotes ?? i.resolution ?? undefined,
          estimatedResolution: i.estimatedResolution ?? undefined,
        }));
        if (!cancelled) setIncidents(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load incidents');
          setIncidents([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSort = (field: keyof Incident) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  let filteredIncidents = incidents.filter((incident) => {
    const matchesSearch =
      (incident.incidentNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (incident.title ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (incident.description ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (incident.assignedTo ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSeverity = severityFilter === 'all' || incident.severity === severityFilter;
    const matchesStatus = statusFilter === 'all' || incident.status === statusFilter;
    const matchesCategory = categoryFilter === 'all' || incident.category === categoryFilter;
    return matchesSearch && matchesSeverity && matchesStatus && matchesCategory;
  });

  if (sortField) {
    filteredIncidents = [...filteredIncidents].sort((a, b) => {
      const aValue = a[sortField];
      const bValue = b[sortField];
      if (aValue !== undefined && bValue !== undefined && aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
      if (aValue !== undefined && bValue !== undefined && aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }


  const stats = {
    total: incidents.length,
    critical: incidents.filter((i) => i.severity === 'critical').length,
    open: incidents.filter((i) => i.status === 'new' || i.status === 'investigating').length,
    totalDowntime: incidents.reduce((sum, i) => sum + (Number(i.downtime) || 0), 0),
    affectedUsers: incidents.filter((i) => i.status !== 'closed' && i.status !== 'resolved').reduce((sum, i) => sum + (Number(i.affectedUsers) || 0), 0),
  };

  const [actionError, setActionError] = useState<string | null>(null);

  // Incidents stay on record (ITIL history); the list action closes one instead.
  const handleCloseIncident = async (id: string) => {
    if (!confirm('Close this incident?')) return;
    setActionError(null);
    try {
      await ITILService.updateIncident(id, { status: 'closed' } as any);
      setIncidents((rows) => rows.map((i) => (i.id === id ? { ...i, status: 'closed' } : i)));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not close the incident');
    }
  };

  const handleExport = () => {
    exportToCsv('support-incidents', filteredIncidents);
  };

  return (
    <div className="p-3">
      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading incidents…
        </div>
      )}
      {actionError && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && incidents.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No incidents found.
        </div>
      )}
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2 flex-1">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Incidents</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
              </div>
              <AlertTriangle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Critical</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.critical}</p>
              </div>
              <Zap className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Open</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.open}</p>
              </div>
              <Activity className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Downtime (min)</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalDowntime}</p>
              </div>
              <Clock className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Affected Users</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.affectedUsers}</p>
              </div>
              <Users className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        <Button
          variant="destructive"
          onClick={() => router.push('/support/incidents/create')}
          className="flex-shrink-0"
        >
          <Plus />
          <span>Report Incident</span>
        </Button>
      </div>

      <div className="mb-3">
        <div className="flex gap-2 mb-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search incidents by number, title, or description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <Button
            variant="outline"
            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
          >
            <Filter />
            <span>Filters</span>
          </Button>
          <Button
            onClick={handleExport}
          >
            <Download />
            <span>Export</span>
          </Button>
        </div>

        {showAdvancedFilters && (
          <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 grid grid-cols-2 md:grid-cols-4 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Severity</label>
              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Severities</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Status</option>
                <option value="new">New</option>
                <option value="investigating">Investigating</option>
                <option value="identified">Identified</option>
                <option value="monitoring">Monitoring</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Categories</option>
                <option value="system_outage">System Outage</option>
                <option value="performance">Performance</option>
                <option value="security">Security</option>
                <option value="data_loss">Data Loss</option>
                <option value="integration">Integration</option>
                <option value="hardware">Hardware</option>
              </select>
            </div>

            <div className="flex items-end">
              <button
                onClick={() => {
                  setSeverityFilter('all');
                  setStatusFilter('all');
                  setCategoryFilter('all');
                }}
                className="px-4 py-2 text-blue-600 hover:text-blue-700 font-medium"
              >
                Clear All Filters
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto max-h-[calc(100vh-400px)] overflow-y-auto">
          <DataGrid search={false} emptyText={null}>
            <thead className="sticky top-0">
              <tr>
                <th className="cursor-pointer hover:bg-gray-100" onClick={() => handleSort('incidentNumber')}>
                  <div className="flex items-center space-x-1">
                    <span>Incident #</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </th>
                <th>Title</th>
                <th>Assigned To</th>
                <th>Severity</th>
                <th>Status</th>
                <th>Category</th>
                <th>Impact</th>
                <th className="cursor-pointer hover:bg-gray-100" onClick={() => handleSort('affectedUsers')}>
                  <div className="flex items-center space-x-1">
                    <span>Affected</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </th>
                <th className="cursor-pointer hover:bg-gray-100" onClick={() => handleSort('reportedDate')}>
                  <div className="flex items-center space-x-1">
                    <span>Reported</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredIncidents.map((incident) => (
                <tr key={incident.id}>
                  <td>
                    <div className="font-medium text-red-600">{incident.incidentNumber}</div>
                    <div className="text-xs text-gray-500">{incident.reportedBy}</div>
                  </td>
                  <td>
                    <div className="font-medium text-gray-900 max-w-xs">{incident.title}</div>
                    <div className="text-xs text-gray-500 mt-1 max-w-xs truncate">{incident.description}</div>
                  </td>
                  <td className="text-gray-700">{incident.assignedTo}</td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${severityColors[incident.severity]}`}>
                      {(incident.severity ?? '').charAt(0).toUpperCase() + (incident.severity ?? '').slice(1)}
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[incident.status]}`}>
                      {(incident.status ?? '').split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                    </span>
                  </td>
                  <td>
                    <span className="px-1.5 py-0.5 text-xs bg-gray-100 text-gray-700 rounded">
                      {(incident.category ?? '').split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${impactColors[incident.impact]}`}>
                      {(incident.impact ?? '').charAt(0).toUpperCase() + (incident.impact ?? '').slice(1)}
                    </span>
                  </td>
                  <td className="font-medium text-gray-900">{incident.affectedUsers} users</td>
                  <td>
                    <div className="text-gray-700">{incident.reportedDate}</div>
                    {incident.downtime > 0 && (
                      <div className="text-xs text-red-600 mt-1">Downtime: {incident.downtime}m</div>
                    )}
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => router.push(`/support/incidents/view/${incident.id}`)}
                        className="h-7 w-7"
                      >
                        <Eye />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => router.push(`/support/incidents/edit/${incident.id}`)}
                        className="h-7 w-7"
                      >
                        <Edit />
                      </Button>
                      {incident.status !== 'closed' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleCloseIncident(incident.id)}
                          className="h-7 w-7"
                          title="Close incident"
                        >
                          <XCircle />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

      </div>
    </div>
  );
}
