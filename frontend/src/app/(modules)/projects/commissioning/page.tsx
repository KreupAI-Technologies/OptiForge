'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { projectManagementService, PmCommissioningRecord } from '@/services/ProjectManagementService';
import { exportToCsv } from '@/lib/export';
import { Plus, Search, Eye, Edit, Wrench, CheckCircle, XCircle, Clock, Calendar, MapPin, Download, Filter, ChevronLeft, ChevronRight, FileText } from 'lucide-react';

interface Commissioning {
  id: string;
  projectCode: string;
  projectName: string;
  siteLocation: string;
  commissioningDate: string;
  commissioningEngineer: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'failed' | 'rescheduled';
  testsPassed: number;
  totalTests: number;
  equipmentCount: number;
  commissionedEquipment: number;
  issuesFound: number;
  resolvedIssues: number;
  clientRepresentative: string;
  documentStatus: 'pending' | 'partial' | 'complete';
  handoverDate?: string;
}

const statusColors = {
  scheduled: 'bg-blue-100 text-blue-700',
  in_progress: 'bg-yellow-100 text-yellow-700',
  completed: 'bg-green-100 text-green-700',
  failed: 'bg-red-100 text-red-700',
  rescheduled: 'bg-orange-100 text-orange-700',
};

const documentStatusColors = {
  pending: 'bg-gray-100 text-gray-700',
  partial: 'bg-yellow-100 text-yellow-700',
  complete: 'bg-green-100 text-green-700',
};

const statusMap: Record<string, Commissioning['status']> = {
  Scheduled: 'scheduled', 'In Progress': 'in_progress', InProgress: 'in_progress',
  Completed: 'completed', Failed: 'failed', Rescheduled: 'rescheduled',
};

function mapCommissioning(c: PmCommissioningRecord): Commissioning {
  const total = Number(c.totalTests ?? c.totalChecks ?? 0);
  const passed = Number(c.testsPassed ?? c.passedChecks ?? 0);
  const docState = (c.documentStatus as Commissioning['documentStatus']) ?? (c.certificateIssued ? 'complete' : 'pending');
  return {
    id: c.id,
    projectCode: c.projectCode ?? c.systemCode ?? c.activityNumber ?? '',
    projectName: c.projectName ?? c.equipmentSystem ?? '',
    siteLocation: c.siteLocation ?? c.location ?? '',
    commissioningDate: c.commissioningDate ?? c.scheduledDate ?? '',
    commissioningEngineer: c.commissioningEngineer ?? c.engineer ?? '',
    status: statusMap[c.status ?? ''] ?? (c.status as Commissioning['status']) ?? 'scheduled',
    testsPassed: passed,
    totalTests: total,
    equipmentCount: Number(c.equipmentCount ?? 0),
    commissionedEquipment: Number(c.commissionedEquipment ?? 0),
    issuesFound: Number(c.issuesFound ?? c.failedChecks ?? 0),
    resolvedIssues: Number(c.resolvedIssues ?? 0),
    clientRepresentative: c.clientRepresentative ?? c.clientRep ?? '',
    documentStatus: docState,
    handoverDate: c.handoverDate ?? c.actualDate ?? undefined,
  };
}

export default function CommissioningPage() {
  const router = useRouter();
  const [commissioning, setCommissioning] = useState<Commissioning[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const rows = await projectManagementService.listCommissioning();
        if (!cancelled) setCommissioning((rows ?? []).map(mapCommissioning));
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load commissioning records');
          setCommissioning([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const filteredCommissioning = commissioning.filter((item) => {
    const matchesSearch =
      (item.projectCode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.projectName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.siteLocation ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
    return matchesSearch && matchesStatus;
  });


  const stats = {
    totalActivities: commissioning.length,
    inProgress: commissioning.filter((c) => c.status === 'in_progress').length,
    completed: commissioning.filter((c) => c.status === 'completed').length,
    scheduled: commissioning.filter((c) => c.status === 'scheduled').length,
  };

  return (
    <div className="p-3">
      {isLoading && (<div className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading commissioning records...</div>)}
      {loadError && !isLoading && (<div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
      {/* Stats */}
      <div className="mb-2 grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Activities</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalActivities}</p>
            </div>
            <Wrench className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Scheduled</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.scheduled}</p>
            </div>
            <Clock className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">In Progress</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.inProgress}</p>
            </div>
            <Wrench className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Completed</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.completed}</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-3 flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search commissioning activities..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Status</option>
          <option value="scheduled">Scheduled</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
          <option value="rescheduled">Rescheduled</option>
        </select>
        <Button
          onClick={() =>
            exportToCsv(`commissioning-${new Date().toISOString().slice(0, 10)}`, filteredCommissioning, [
              { key: 'projectCode', label: 'Project Code' },
              { key: 'projectName', label: 'Project' },
              { key: 'siteLocation', label: 'Site' },
              { key: 'commissioningDate', label: 'Commissioning Date' },
              { key: 'commissioningEngineer', label: 'Engineer' },
              { key: 'status', label: 'Status' },
              { key: 'testsPassed', label: 'Tests Passed' },
              { key: 'totalTests', label: 'Total Tests' },
              { key: 'commissionedEquipment', label: 'Equipment Commissioned' },
              { key: 'equipmentCount', label: 'Equipment Count' },
              { key: 'issuesFound', label: 'Issues Found' },
              { key: 'resolvedIssues', label: 'Issues Resolved' },
              { key: 'clientRepresentative', label: 'Client Representative' },
              { key: 'documentStatus', label: 'Documents' },
              { key: 'handoverDate', label: 'Handover Date' },
            ])
          }
          disabled={filteredCommissioning.length === 0}
        >
          <Download />
          <span>Export</span>
        </Button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto max-h-[calc(100vh-400px)] overflow-y-auto">
          <DataGrid search={false}>
            <thead className="sticky top-0">
              <tr>
                <th>Project & Site</th>
                <th>Schedule</th>
                <th>Tests</th>
                <th>Equipment</th>
                <th>Issues</th>
                <th>Documents</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredCommissioning.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div className="font-medium text-gray-900">{item.projectCode}</div>
                    <div className="text-gray-700">{item.projectName}</div>
                    <div className="flex items-center text-xs text-gray-500 mt-0.5">
                      <MapPin className="h-3 w-3 mr-1" />
                      {item.siteLocation}
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center text-gray-900">
                      <Calendar className="h-4 w-4 mr-1" />
                      {item.commissioningDate}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">{item.commissioningEngineer}</div>
                    {item.handoverDate && (
                      <div className="text-xs text-green-600 mt-1">Handover: {item.handoverDate}</div>
                    )}
                  </td>
                  <td>
                    <div className="font-semibold text-gray-900">
                      {item.testsPassed}/{item.totalTests}
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2 mt-1">
                      <div
                        className={`h-2 rounded-full ${
                          item.testsPassed === item.totalTests
                            ? 'bg-green-500'
                            : item.testsPassed > 0
                            ? 'bg-blue-500'
                            : 'bg-gray-300'
                        }`}
                        style={{ width: `${(item.testsPassed / item.totalTests) * 100}%` }}
                      ></div>
                    </div>
                  </td>
                  <td>
                    <div className="font-semibold text-gray-900">
                      {item.commissionedEquipment}/{item.equipmentCount}
                    </div>
                    <div className="text-xs text-gray-500">
                      {percentOf(item.commissionedEquipment, item.equipmentCount)}% done
                    </div>
                  </td>
                  <td>
                    <div className="font-semibold text-gray-900">
                      {item.resolvedIssues}/{item.issuesFound}
                    </div>
                    <div className="text-xs text-gray-500">
                      {item.issuesFound - item.resolvedIssues} pending
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${documentStatusColors[item.documentStatus]}`}>
                      {(item.documentStatus ?? '').charAt(0).toUpperCase() + (item.documentStatus ?? '').slice(1)}
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[item.status]}`}>
                      {(item.status ?? '').split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => router.push(`/projects/commissioning/view/${item.id}`)}
                        className="h-7 w-7"
                      >
                        <Eye />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => router.push(`/projects/commissioning/edit/${item.id}`)}
                        className="h-7 w-7"
                      >
                        <Edit />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => router.push(`/projects/commissioning/docs/${item.id}`)}
                        className="h-7 w-7"
                      >
                        <FileText />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {/* Pagination */}
      </div>
    </div>
  );
}
