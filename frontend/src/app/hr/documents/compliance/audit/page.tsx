'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import { useState, useMemo, useEffect } from 'react';
import { History, Eye, Download, Upload, Edit, Trash2, FileText, AlertCircle } from 'lucide-react';
import { HrComplianceDocsService } from '@/services/hr-compliance-docs.service';
import { exportToCsv } from '@/lib/export';
import { lookup } from '@/lib/lookup';

interface AuditLog {
  id: string;
  timestamp: string;
  action: 'upload' | 'view' | 'download' | 'edit' | 'delete' | 'verify' | 'reject';
  documentType: string;
  documentId: string;
  employeeId: string;
  employeeName: string;
  performedBy: string;
  performedByRole: string;
  ipAddress: string;
  remarks?: string;
}

export default function AuditTrailPage() {
  const [selectedAction, setSelectedAction] = useState('all');
  const [selectedDate, setSelectedDate] = useState('7days');
  const [mockAuditLogs, setMockAuditLogs] = useState<AuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const rows = await HrComplianceDocsService.getDocumentAuditLogs();
        const mapped: AuditLog[] = rows.map((row) => ({
          id: String(row.id),
          timestamp: row.timestamp ?? '',
          action: (row.action ?? 'view') as AuditLog['action'],
          documentType: row.documentType ?? '',
          documentId: row.documentId ?? '',
          employeeId: row.employeeId ?? '',
          employeeName: row.employeeName ?? '',
          performedBy: row.performedBy ?? '',
          performedByRole: row.performedByRole ?? '',
          ipAddress: row.ipAddress ?? '',
          remarks: row.remarks ?? '',
        }));
        if (!cancelled) setMockAuditLogs(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load audit logs');
          setMockAuditLogs([]);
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

  const filteredLogs = useMemo(() => {
    const now = new Date();
    const filterDate = new Date();

    switch (selectedDate) {
      case '24hours':
        filterDate.setHours(now.getHours() - 24);
        break;
      case '7days':
        filterDate.setDate(now.getDate() - 7);
        break;
      case '30days':
        filterDate.setDate(now.getDate() - 30);
        break;
      case '90days':
        filterDate.setDate(now.getDate() - 90);
        break;
      default:
        filterDate.setFullYear(2000); // Show all
    }

    return mockAuditLogs.filter(log => {
      const matchesAction = selectedAction === 'all' || log.action === selectedAction;
      const logDate = new Date(log.timestamp);
      const matchesDate = logDate >= filterDate;
      return matchesAction && matchesDate;
    });
  }, [selectedAction, selectedDate, mockAuditLogs]);

  const stats = {
    total: filteredLogs.length,
    uploads: filteredLogs.filter(l => l.action === 'upload').length,
    views: filteredLogs.filter(l => l.action === 'view').length,
    downloads: filteredLogs.filter(l => l.action === 'download').length,
    modifications: filteredLogs.filter(l => ['edit', 'delete', 'verify', 'reject'].includes(l.action)).length
  };

  const handleExport = () => {
    if (!filteredLogs.length) { alert('Nothing to export'); return; }
    exportToCsv('document-audit-log', filteredLogs.map(log => ({
      timestamp: log.timestamp,
      action: log.action,
      documentType: log.documentType,
      documentId: log.documentId,
      employeeId: log.employeeId,
      employeeName: log.employeeName,
      performedBy: log.performedBy,
      performedByRole: log.performedByRole,
      ipAddress: log.ipAddress,
      remarks: log.remarks ?? '',
    })));
  };

  const actionIcons = {
    upload: Upload,
    view: Eye,
    download: Download,
    edit: Edit,
    delete: Trash2,
    verify: FileText,
    reject: AlertCircle
  };

  const actionColors = {
    upload: 'bg-green-100 text-green-700',
    view: 'bg-blue-100 text-blue-700',
    download: 'bg-purple-100 text-purple-700',
    edit: 'bg-yellow-100 text-yellow-700',
    delete: 'bg-red-100 text-red-700',
    verify: 'bg-green-100 text-green-700',
    reject: 'bg-red-100 text-red-700'
  };

  const actionLabels = {
    upload: 'Upload',
    view: 'View',
    download: 'Download',
    edit: 'Edit',
    delete: 'Delete',
    verify: 'Verify',
    reject: 'Reject'
  };

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Document Audit Trail</h1>
        <p className="text-sm text-gray-600 mt-1">Complete audit log of all document activities</p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading audit logs…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Activities</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
            </div>
            <History className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Uploads</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.uploads}</p>
            </div>
            <Upload className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Views</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.views}</p>
            </div>
            <Eye className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Downloads</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.downloads}</p>
            </div>
            <Download className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Modifications</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.modifications}</p>
            </div>
            <Edit className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col md:flex-row gap-2">
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-1">Action Type</label>
            <select
              value={selectedAction}
              onChange={(e) => setSelectedAction(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Actions</option>
              <option value="upload">Upload</option>
              <option value="view">View</option>
              <option value="download">Download</option>
              <option value="edit">Edit</option>
              <option value="delete">Delete</option>
              <option value="verify">Verify</option>
              <option value="reject">Reject</option>
            </select>
          </div>
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-1">Time Period</label>
            <select
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value="24hours">Last 24 Hours</option>
              <option value="7days">Last 7 Days</option>
              <option value="30days">Last 30 Days</option>
              <option value="90days">Last 90 Days</option>
              <option value="all">All Time</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button onClick={handleExport}>
              Export Audit Log
            </Button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid emptyText={null}>
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Action</th>
                <th>Document</th>
                <th>Employee</th>
                <th>Performed By</th>
                <th>IP Address</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map(log => {
                const ActionIcon = lookup(actionIcons, log.action);
                return (
                  <tr key={log.id}>
                    <td className="text-gray-900">
                      {dateTimeText(log.timestamp, 'en-IN')}
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <ActionIcon className="h-4 w-4" />
                        <span className={`px-2 py-1 text-xs font-semibold rounded ${actionColors[log.action]}`}>
                          {actionLabels[log.action]}
                        </span>
                      </div>
                    </td>
                    <td className="text-gray-900">
                      <div>
                        <p className="font-medium">{log.documentType}</p>
                        <p className="text-xs text-gray-500">{log.documentId}</p>
                      </div>
                    </td>
                    <td className="text-gray-900">
                      <div>
                        <p className="font-medium">{log.employeeName}</p>
                        <p className="text-xs text-gray-500">{log.employeeId}</p>
                      </div>
                    </td>
                    <td className="text-gray-900">
                      <div>
                        <p className="font-medium">{log.performedBy}</p>
                        <p className="text-xs text-gray-500">{log.performedByRole}</p>
                      </div>
                    </td>
                    <td className="text-gray-500 font-mono">
                      {log.ipAddress}
                    </td>
                    <td className="text-gray-600">
                      {log.remarks || '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {filteredLogs.length === 0 && (
        <div className="text-center py-6 bg-white rounded-lg border border-gray-200 mt-3">
          <History className="h-5 w-5 text-gray-400 mb-2" />
          <h3 className="text-sm font-semibold text-gray-900 mb-2">No audit logs found</h3>
          <p className="text-gray-600">No activities match the selected filters</p>
        </div>
      )}

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mt-3">
        <h3 className="font-semibold text-blue-900 mb-2 flex items-center gap-2">
          <AlertCircle className="h-4 w-4" />
          Audit Trail Information
        </h3>
        <ul className="text-sm text-blue-800 space-y-1 ml-7">
          <li>• All document activities are logged with timestamp and user details</li>
          <li>• IP addresses are recorded for security and compliance purposes</li>
          <li>• Audit logs are retained for 7 years as per regulatory requirements</li>
          <li>• Logs are tamper-proof and cannot be modified or deleted</li>
          <li>• Export functionality available for compliance audits and reporting</li>
          <li>• Sensitive actions (delete, verify, reject) require additional authorization</li>
        </ul>
      </div>
    </div>
  );
}
