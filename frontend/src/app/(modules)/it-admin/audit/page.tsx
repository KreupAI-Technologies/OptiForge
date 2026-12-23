'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { Search, Download, Eye, CheckCircle, XCircle, AlertCircle, RefreshCw, X } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { AuditLogService, AuditLog as ServiceAuditLog } from '@/services/audit-log.service';
import { isToday } from '@/lib/local-day';

interface AuditLog {
  id: string;
  timestamp: string;
  /** Raw ISO time, for date filters. */
  at: string;
  user: string;
  actionType: 'login' | 'logout' | 'create' | 'update' | 'delete' | 'export' | 'approve' | 'reject';
  module: string;
  description: string;
  ipAddress: string;
  userAgent: string;
  severity: 'info' | 'warning' | 'error' | 'critical';
}

export default function AuditPage() {
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [eventTypeFilter, setEventTypeFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [detailRow, setDetailRow] = useState<AuditLog | null>(null);

  useEffect(() => {
    const fetchAuditLogs = async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await AuditLogService.getAuditLogs({ offset: 0, limit: 100 });

        // Transform service audit logs to page format
        const transformedLogs: AuditLog[] = (result.data ?? []).map((log: ServiceAuditLog) => ({
          id: log.id,
          at: String(log.timestamp),
          timestamp: dateTimeText(log.timestamp, 'en-IN', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
          user: log.userName || log.userId,
          actionType: log.action as AuditLog['actionType'],
          module: log.module,
          description: log.description,
          ipAddress: log.ipAddress || 'N/A',
          userAgent: log.userAgent || 'N/A',
          severity: log.severity as AuditLog['severity'],
        }));

        setAuditLogs(transformedLogs);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load audit logs');
        console.error('Error fetching audit logs:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchAuditLogs();
  }, []);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToast({ message, type });
  };

  const handleExport = () => {
    exportToCsv('audit-logs', filteredLogs as unknown as Record<string, unknown>[]);
  };

  const handleViewDetails = (log: AuditLog) => {
    setDetailRow(log);
  };

  const filteredLogs = auditLogs.filter(log => {
    const matchesSearch =
      (log.user ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (log.id ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (log.description ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (log.module ?? '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesEventType = eventTypeFilter === 'all' || log.actionType === eventTypeFilter;
    const matchesSeverity = severityFilter === 'all' || log.severity === severityFilter;

    return matchesSearch && matchesEventType && matchesSeverity;
  });


  const totalLogs = auditLogs.length;
  const criticalEvents = auditLogs.filter(l => l.severity === 'critical').length;
  const failedLogins = auditLogs.filter(l => l.actionType === 'login' && (l.severity === 'warning' || l.severity === 'error')).length;
  const changesToday = auditLogs.filter(l =>
    isToday(l.at) &&
    (l.actionType === 'create' || l.actionType === 'update' || l.actionType === 'delete')
  ).length;

  const getSeverityBadgeClass = (severity: string) => {
    switch (severity) {
      case 'info':
        return 'bg-green-100 text-green-800 border-green-300';
      case 'warning':
        return 'bg-yellow-100 text-yellow-800 border-yellow-300';
      case 'error':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'critical':
        return 'bg-red-100 text-red-800 border-red-300';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  const getActionTypeBadgeClass = (actionType: string) => {
    switch (actionType) {
      case 'login':
        return 'bg-blue-100 text-blue-800';
      case 'logout':
        return 'bg-gray-100 text-gray-800';
      case 'create':
        return 'bg-green-100 text-green-800';
      case 'update':
        return 'bg-yellow-100 text-yellow-800';
      case 'delete':
        return 'bg-red-100 text-red-800';
      case 'export':
        return 'bg-purple-100 text-purple-800';
      case 'approve':
        return 'bg-teal-100 text-teal-800';
      case 'reject':
        return 'bg-orange-100 text-orange-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-white border border-gray-200">
        <RefreshCw className="h-5 w-5 text-lime-500 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-3 bg-gray-50 min-h-screen">
        <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg">
          <p className="font-medium">Error loading audit logs</p>
          <p className="text-sm">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-white border border-gray-200">
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-3 py-2 rounded-lg shadow-xl ${
          toast.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' :
          toast.type === 'error' ? 'bg-red-50 text-red-800 border border-red-200' :
          'bg-blue-50 text-blue-800 border border-blue-200'
        }`}>
          {toast.type === 'success' && <CheckCircle className="w-4 h-4" />}
          {toast.type === 'error' && <XCircle className="w-4 h-4" />}
          {toast.type === 'info' && <AlertCircle className="w-4 h-4" />}
          <span className="font-medium">{toast.message}</span>
        </div>
      )}

      {/* Header Section */}
      <div className="flex-none p-3 pb-3 space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-800">Audit Logs</h1>
            <p className="text-gray-600 mt-1">Track and monitor all system activities</p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              onClick={handleExport}
            >
              <Download />
              Export
            </Button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="rounded-lg text-gray-600 px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">Total Logs</p>
              <p className="text-xl font-semibold text-gray-900 mt-2">{totalLogs}</p>
              <p className="text-gray-600 text-xs mt-2">All recorded events</p>
            </div>
            <div className="bg-gray-100 rounded-full p-3">
              <svg className="w-8 h-8 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
          </div>
        </div>

        <div className="rounded-lg text-gray-600 px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">Critical Events</p>
              <p className="text-xl font-semibold text-gray-900 mt-2">{criticalEvents}</p>
              <p className="text-gray-600 text-xs mt-2">High priority alerts</p>
            </div>
            <div className="bg-gray-100 rounded-full p-3">
              <svg className="w-8 h-8 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
          </div>
        </div>

        <div className="rounded-lg text-gray-600 px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">Failed Logins</p>
              <p className="text-xl font-semibold text-gray-900 mt-2">{failedLogins}</p>
              <p className="text-gray-600 text-xs mt-2">Security attempts</p>
            </div>
            <div className="bg-gray-100 rounded-full p-3">
              <svg className="w-8 h-8 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
          </div>
        </div>

        <div className="rounded-lg text-gray-600 px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">Changes Today</p>
              <p className="text-xl font-semibold text-gray-900 mt-2">{changesToday}</p>
              <p className="text-gray-600 text-xs mt-2">Create/Update/Delete</p>
            </div>
            <div className="bg-gray-100 rounded-full p-3">
              <svg className="w-8 h-8 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Scrollable Content Area */}
      <div className="flex-1 overflow-hidden px-3">
        <div className="h-full flex flex-col bg-white rounded-lg border border-gray-200 overflow-hidden">
          {/* Filters Section */}
          <div className="flex-none p-3 border-b border-gray-200">
            <div className="flex flex-col lg:flex-row gap-2">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search by Log ID, User, Module, or Description..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                />
          </div>

                        </div>

              <select
                value={eventTypeFilter}
                onChange={(e) => setEventTypeFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Events</option>
                <option value="login">Login</option>
                <option value="logout">Logout</option>
                <option value="create">Create</option>
                <option value="update">Update</option>
                <option value="delete">Delete</option>
                <option value="export">Export</option>
                <option value="approve">Approve</option>
                <option value="reject">Reject</option>
              </select>

              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Severity</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          {/* DataTable - Scrollable */}
          <div className="flex-1 overflow-auto">
            <DataGrid search={false}>
              <thead className="sticky top-0">
                <tr>
                  <th>
                    Log ID
                  </th>
                  <th>
                    Timestamp
                  </th>
                  <th>
                    User
                  </th>
                  <th>
                    Action
                  </th>
                  <th>
                    Module
                  </th>
                  <th>
                    Description
                  </th>
                  <th>
                    Severity
                  </th>
                  <th>
                    Status
                  </th>
                  <th>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map((log) => (
                <tr key={log.id}>
                  <td className="font-medium text-gray-900">
                    {log.id}
                  </td>
                  <td className="text-gray-600">
                    {log.timestamp}
                  </td>
                  <td className="text-gray-900">
                    {log.user}
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded ${getActionTypeBadgeClass(log.actionType)}`}>
                      {(log.actionType ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td className="text-gray-900">
                    {log.module}
                  </td>
                  <td className="text-gray-600 max-w-xs truncate">
                    {log.description}
                  </td>
                  <td className="text-gray-600 font-mono">
                    {log.ipAddress}
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded border ${getSeverityBadgeClass(log.severity)}`}>
                      {(log.severity ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td className="font-medium">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleViewDetails(log)}
                      className="h-7 w-7"
                    >
                      <Eye />
                    </Button>
                  </td>
                </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>

          {/* Pagination */}
        </div>
      </div>

      {/* Detail Modal */}
      {detailRow && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] overflow-auto">
            <div className="flex items-center justify-between p-3 border-b border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900">Audit Log Details</h3>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setDetailRow(null)}
              >
                <X />
              </Button>
            </div>
            <div className="p-3 grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Log ID</label>
                <div className="bg-gray-50 rounded-lg p-2 text-sm font-mono text-gray-900">{detailRow.id}</div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Timestamp</label>
                <div className="bg-gray-50 rounded-lg p-2 text-sm text-gray-900">{detailRow.timestamp}</div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">User</label>
                <div className="bg-gray-50 rounded-lg p-2 text-sm text-gray-900">{detailRow.user}</div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Action</label>
                <div className="bg-gray-50 rounded-lg p-2">
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${getActionTypeBadgeClass(detailRow.actionType)}`}>
                    {(detailRow.actionType ?? '').toUpperCase()}
                  </span>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Module</label>
                <div className="bg-gray-50 rounded-lg p-2 text-sm text-gray-900">{detailRow.module}</div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Severity</label>
                <div className="bg-gray-50 rounded-lg p-2">
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded border ${getSeverityBadgeClass(detailRow.severity)}`}>
                    {(detailRow.severity ?? '').toUpperCase()}
                  </span>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">IP Address</label>
                <div className="bg-gray-50 rounded-lg p-2 text-sm font-mono text-gray-900">{detailRow.ipAddress}</div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">User Agent</label>
                <div className="bg-gray-50 rounded-lg p-2 text-sm text-gray-900 break-all">{detailRow.userAgent}</div>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-gray-500 mb-1">Description</label>
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-900">{detailRow.description}</div>
              </div>
            </div>
            <div className="flex justify-end p-3 border-t border-gray-200">
              <Button
                variant="outline"
                onClick={() => setDetailRow(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
