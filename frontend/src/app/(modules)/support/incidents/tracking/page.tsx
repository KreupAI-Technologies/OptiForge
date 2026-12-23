'use client';

import { dateTimeText } from '@/lib/date-text';
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { Activity, Users, Search, Filter, TrendingUp, Eye, CheckCircle2, XCircle, AlertCircle } from 'lucide-react';
import { ITILService } from '@/services/support.service';

const COMPANY_ID = process.env.NEXT_PUBLIC_COMPANY_ID || 'company-1';

interface Incident {
  id: string;
  incidentNumber: string;
  title: string;
  description: string;
  priority: string;
  severity: string;
  status: string;
  category: string;
  affectedServices: string[];
  reportedBy: string;
  reportedAt: string;
  assignedTo: string;
  assignedTeam: string;
  impactedUsers: number;
  estimatedResolution: string;
  actualResolution?: string;
  lastUpdate: string;
  updateMessage: string;
  businessImpact: string;
  workaround?: string;
  resolutionSteps?: string[];
  escalationLevel: number;
}

const IncidentTrackingPage = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterPriority, setFilterPriority] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);

  const [incidents, setIncidents] = useState<Incident[]>([]);

  useEffect(() => {
    let cancelled = false;

    const priorityMap: Record<string, string> = {
      critical: 'P0',
      high: 'P1',
      medium: 'P2',
      low: 'P3',
    };
    const statusMap: Record<string, string> = {
      open: 'Open',
      in_progress: 'In Progress',
      pending: 'Monitoring',
      resolved: 'Resolved',
      closed: 'Resolved',
    };

    const loadIncidents = async () => {
      try {
        const res = await ITILService.getIncidents(COMPANY_ID);
        const rows = Array.isArray(res?.data) ? res.data : [];
        const mapped: Incident[] = rows.map((r: any) => ({
          id: r?.id ?? '',
          incidentNumber: r?.incidentNumber ?? '',
          title: r?.title ?? '',
          description: r?.description ?? '',
          priority: priorityMap[r?.priority] ?? (r?.priority ?? ''),
          severity: r?.impact ? String(r.impact).charAt(0).toUpperCase() + String(r.impact).slice(1) : '',
          status: statusMap[r?.status] ?? (r?.status ?? ''),
          category: r?.category ?? '',
          affectedServices: Array.isArray(r?.affectedServices) ? r.affectedServices : [],
          reportedBy: r?.reportedBy ?? '',
          reportedAt: r?.createdAt ? String(r.createdAt) : '',
          assignedTo: r?.assignedTo ?? 'Unassigned',
          assignedTeam: r?.assignedTeam ?? r?.assignedGroup ?? '',
          impactedUsers: typeof r?.impactedUsers === 'number' ? r.impactedUsers : 0,
          estimatedResolution: r?.resolvedAt ? String(r.resolvedAt) : '',
          actualResolution: r?.resolvedAt ? String(r.resolvedAt) : undefined,
          lastUpdate: r?.updatedAt ? String(r.updatedAt) : '',
          updateMessage: r?.resolutionNotes ?? '',
          businessImpact: r?.impact ? `Impact: ${r.impact}` : '',
          workaround: undefined,
          resolutionSteps: undefined,
          escalationLevel: typeof r?.reopenedCount === 'number' ? r.reopenedCount : 0,
        }));
        if (!cancelled) setIncidents(mapped);
      } catch {
        if (!cancelled) setIncidents([]);
      }
    };

    loadIncidents();
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = {
    totalIncidents: incidents.length,
    critical: incidents.filter(i => i.status === 'Critical').length,
    inProgress: incidents.filter(i => i.status === 'In Progress').length,
    investigating: incidents.filter(i => i.status === 'Investigating').length,
    monitoring: incidents.filter(i => i.status === 'Monitoring').length,
    resolved: incidents.filter(i => i.status === 'Resolved').length,
  };

  const filteredIncidents = incidents.filter(incident => {
    const matchesSearch = searchTerm === '' || 
      (incident.title ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (incident.incidentNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (incident.description ?? '').toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesPriority = filterPriority === 'all' || incident.priority === filterPriority;
    const matchesStatus = filterStatus === 'all' || incident.status === filterStatus;
    const matchesCategory = filterCategory === 'all' || incident.category === filterCategory;

    return matchesSearch && matchesPriority && matchesStatus && matchesCategory;
  });

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'P0': return 'bg-red-100 text-red-800';
      case 'P1': return 'bg-orange-100 text-orange-800';
      case 'P2': return 'bg-yellow-100 text-yellow-800';
      case 'P3': return 'bg-blue-100 text-blue-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Critical': return 'bg-red-100 text-red-800';
      case 'In Progress': return 'bg-blue-100 text-blue-800';
      case 'Investigating': return 'bg-yellow-100 text-yellow-800';
      case 'Monitoring': return 'bg-purple-100 text-purple-800';
      case 'Resolved': return 'bg-green-100 text-green-800';
      case 'Open': return 'bg-gray-100 text-gray-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Critical': return <AlertCircle className="w-4 h-4 text-red-600" />;
      case 'In Progress': return <Activity className="w-4 h-4 text-blue-600" />;
      case 'Investigating': return <Search className="w-4 h-4 text-yellow-600" />;
      case 'Monitoring': return <TrendingUp className="w-4 h-4 text-purple-600" />;
      case 'Resolved': return <CheckCircle2 className="w-4 h-4 text-green-600" />;
      default: return <XCircle className="w-4 h-4 text-gray-600" />;
    }
  };

  const handleViewDetails = (incident: Incident) => {
    setSelectedIncident(incident);
  };

  const handleCloseDetails = () => {
    setSelectedIncident(null);
  };

  return (
    <div className="p-3 max-w-[1600px]">
      {/* Header */}
      <div className="mb-2">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-3">
            <div>
              <h1 className="text-xl font-semibold text-gray-900">Incident Tracking</h1>
              <p className="text-gray-600">Monitor and manage all active incidents</p>
            </div>
          </div>
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-2 mb-2">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-gray-600">Total Incidents</span>
            <Activity className="w-4 h-4 text-gray-600" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{stats.totalIncidents}</div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-gray-600">Critical</span>
            <AlertCircle className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-xl font-semibold text-red-600">{stats.critical}</div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-gray-600">In Progress</span>
            <Activity className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{stats.inProgress}</div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-gray-600">Investigating</span>
            <Search className="w-4 h-4 text-yellow-600" />
          </div>
          <div className="text-xl font-semibold text-yellow-600">{stats.investigating}</div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-gray-600">Monitoring</span>
            <TrendingUp className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{stats.monitoring}</div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-gray-600">Resolved</span>
            <CheckCircle2 className="w-4 h-4 text-green-600" />
          </div>
          <div className="text-xl font-semibold text-green-600">{stats.resolved}</div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex items-center gap-3 mb-2">
          <Filter className="w-4 h-4 text-gray-600" />
          <h3 className="font-semibold text-gray-900">Search & Filters</h3>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="flex-1 min-w-[300px]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input
                type="text"
                placeholder="Search incidents by title, number, or description..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>
          <select
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Priorities</option>
            <option value="P0">P0 - Critical</option>
            <option value="P1">P1 - High</option>
            <option value="P2">P2 - Medium</option>
            <option value="P3">P3 - Low</option>
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="Critical">Critical</option>
            <option value="In Progress">In Progress</option>
            <option value="Investigating">Investigating</option>
            <option value="Monitoring">Monitoring</option>
            <option value="Resolved">Resolved</option>
            <option value="Open">Open</option>
          </select>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Categories</option>
            <option value="Application Error">Application Error</option>
            <option value="Performance Issue">Performance Issue</option>
            <option value="Data Issue">Data Issue</option>
            <option value="Network Problem">Network Problem</option>
            <option value="Integration Failure">Integration Failure</option>
          </select>
        </div>
      </div>

      {/* Incidents List */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Incident</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Assigned To</th>
                <th>Impacted Users</th>
                <th>Last Update</th>
                <th className="text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredIncidents.map((incident) => (
                <tr key={incident.id}>
                  <td>
                    <div>
                      <div className="font-semibold text-gray-900">{incident.incidentNumber}</div>
                      <div className="text-gray-600 line-clamp-1">{incident.title}</div>
                      <div className="text-xs text-gray-500 mt-1">{incident.category}</div>
                    </div>
                  </td>
                  <td>
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getPriorityColor(incident.priority)}`}>
                      {incident.priority}
                    </span>
                  </td>
                  <td>
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(incident.status)}`}>
                      {getStatusIcon(incident.status)}
                      {incident.status}
                    </span>
                  </td>
                  <td>
                    <div>
                      <div className="font-medium text-gray-900">{incident.assignedTo}</div>
                      <div className="text-xs text-gray-500">{incident.assignedTeam}</div>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-gray-400" />
                      <span className="font-semibold text-gray-900">{incident.impactedUsers}</span>
                    </div>
                  </td>
                  <td>
                    <div>
                      <div className="text-gray-900">{dateTimeText(incident.lastUpdate)}</div>
                      <div className="text-xs text-gray-500 line-clamp-1">{incident.updateMessage}</div>
                    </div>
                  </td>
                  <td className="text-center">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleViewDetails(incident)}
                    >
                      <Eye />
                      View
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {filteredIncidents.length === 0 && (
          <div className="p-3 text-center">
            <Activity className="w-5 h-5 text-gray-400 mb-3" />
            <p className="text-gray-600">No incidents found matching your criteria</p>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selectedIncident && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-auto">
            <div className="flex items-center justify-between p-3 border-b border-gray-200">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">{selectedIncident.incidentNumber}</h3>
                <p className="text-gray-600">{selectedIncident.title}</p>
              </div>
              <Button
                variant="ghost"
                onClick={handleCloseDetails}
              >
                <XCircle />
                <span className="text-gray-700">Close</span>
              </Button>
            </div>

            <div className="p-3">
              <div className="grid grid-cols-3 gap-2">
                {/* Left Column */}
                <div className="col-span-2 space-y-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-2">Description</label>
                    <div className="bg-gray-50 rounded-lg p-3 text-gray-900">{selectedIncident.description}</div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-2">Business Impact</label>
                    <div className="bg-red-50 rounded-lg p-3 text-red-900">{selectedIncident.businessImpact}</div>
                  </div>

                  {selectedIncident.workaround && (
                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-2">Workaround</label>
                      <div className="bg-blue-50 rounded-lg p-3 text-blue-900">{selectedIncident.workaround}</div>
                    </div>
                  )}

                  {selectedIncident.resolutionSteps && (selectedIncident.resolutionSteps ?? []).length > 0 && (
                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-2">Resolution Steps</label>
                      <div className="space-y-2">
                        {(selectedIncident.resolutionSteps ?? []).map((step, idx) => (
                          <div key={idx} className="flex items-start gap-3 bg-gray-50 rounded-lg p-3">
                            <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
                            <span className="text-gray-900">{step}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-2">Affected Services</label>
                    <div className="flex flex-wrap gap-2">
                      {(selectedIncident.affectedServices ?? []).map((service, idx) => (
                        <span key={idx} className="px-1.5 py-0.5 bg-gray-100 text-gray-800 rounded text-xs">
                          {service}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right Column */}
                <div className="space-y-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-2">Priority</label>
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getPriorityColor(selectedIncident.priority)}`}>
                      {selectedIncident.priority}
                    </span>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-2">Status</label>
                    <span className={`inline-flex items-center gap-2 px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(selectedIncident.status)}`}>
                      {getStatusIcon(selectedIncident.status)}
                      {selectedIncident.status}
                    </span>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-2">Severity</label>
                    <div className="text-gray-900 font-medium">{selectedIncident.severity}</div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-2">Category</label>
                    <div className="text-gray-900">{selectedIncident.category}</div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-2">Assigned To</label>
                    <div className="text-gray-900 font-medium">{selectedIncident.assignedTo}</div>
                    <div className="text-sm text-gray-500">{selectedIncident.assignedTeam}</div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-2">Reported By</label>
                    <div className="text-gray-900">{selectedIncident.reportedBy}</div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-2">Reported At</label>
                    <div className="text-gray-900">{dateTimeText(selectedIncident.reportedAt)}</div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-2">Impacted Users</label>
                    <div className="text-xl font-semibold text-red-600">{selectedIncident.impactedUsers}</div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-2">Estimated Resolution</label>
                    <div className="text-gray-900">{dateTimeText(selectedIncident.estimatedResolution)}</div>
                  </div>

                  {selectedIncident.actualResolution && (
                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-2">Actual Resolution</label>
                      <div className="text-green-600 font-medium">{dateTimeText(selectedIncident.actualResolution)}</div>
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-2">Escalation Level</label>
                    <div className="text-xl font-semibold text-orange-600">Level {selectedIncident.escalationLevel}</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 p-3 border-t border-gray-200">
              <Button
                variant="outline"
                onClick={handleCloseDetails}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default IncidentTrackingPage;
