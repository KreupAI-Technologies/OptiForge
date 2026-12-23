'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import { Clock, Search, Filter, Download, User, Shield, AlertCircle, FileText } from 'lucide-react';
import { AuditLogService } from '@/services/audit-log.service';
import { exportReport } from '@/lib/report-export';

interface AuditLogRow {
    id: string;
    action: string;
    user: string;
    ip: string;
    time: string;
    status: string;
    details: string;
}

export default function AuditLogsPage() {
    const [logs, setLogs] = useState<AuditLogRow[]>([]);
    const [query, setQuery] = useState('');
    const [day, setDay] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                // Backend returns a paginated envelope of raw audit log records;
                // map each to the page's flat row model.
                const res = (await AuditLogService.getAuditLogs()) as any;
                const raw: any[] = Array.isArray(res) ? res : (res?.data ?? []);
                const severityToStatus = (sev: any): string => {
                    const s = String(sev ?? '').toLowerCase();
                    if (s.includes('critical') || s.includes('error') || s.includes('high')) return 'failure';
                    if (s.includes('warn') || s.includes('medium')) return 'warning';
                    return 'success';
                };
                const mapped: AuditLogRow[] = raw.map((l, i) => {
                    const ts = l.timestamp ?? l.createdAt ?? l.time;
                    const time = ts ? dateTimeText(ts) : '';
                    return {
                        id: String(l.id ?? `LOG-${i}`),
                        action: String(l.action ?? l.description ?? 'Event'),
                        user: String(l.userEmail ?? l.userName ?? l.user ?? 'unknown'),
                        ip: String(l.ipAddress ?? l.ip ?? '-'),
                        time,
                        status: l.status ? String(l.status).toLowerCase() : severityToStatus(l.severity),
                        details: String(l.description ?? l.details ?? ''),
                    };
                });
                if (!cancelled) setLogs(mapped);
            } catch (err) {
                if (!cancelled) {
                    setLoadError(err instanceof Error ? err.message : 'Failed to load audit logs');
                    setLogs([]);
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

    const q = query.trim().toLowerCase();
    const shown = logs.filter((l) => {
        if (q && ![l.user, l.action, l.ip, l.details].some((v) => String(v ?? '').toLowerCase().includes(q))) return false;
        if (day) {
            const d = new Date(l.time);
            if (Number.isNaN(d.getTime())) return String(l.time).startsWith(day);
            const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            if (local !== day) return false;
        }
        return true;
    });

    return (
        <div className="p-3">
            <div className="w-full space-y-3">
                <div className="flex justify-between items-center">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900">Audit Logs</h1>
                        <p className="text-sm text-gray-500 mt-1">Detailed record of system events and user activities</p>
                    </div>
                    <Button
                        variant="outline"
                        onClick={() => exportReport('Audit Logs', shown)}
                    >
                        <Download />
                        Export CSV
                    </Button>
                </div>

                {isLoading && (
                    <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
                        Loading audit logs…
                    </div>
                )}
                {loadError && !isLoading && (
                    <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                        <AlertCircle className="w-4 h-4" />
                        {loadError}
                    </div>
                )}
                {!isLoading && !loadError && logs.length === 0 && (
                    <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
                        No audit logs found.
                    </div>
                )}

                {/* Search and Filter */}
                <div className="bg-white p-3 rounded-lg border border-gray-200 flex flex-col md:flex-row gap-2">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                        <input
                            type="text"
                            placeholder="Search logs by user, action, or IP..."
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>
                    <div className="flex gap-2">
                        <input
                            type="date"
                            value={day}
                            onChange={(e) => setDay(e.target.value)}
                            className="h-8 rounded border border-gray-300 px-2 text-sm"
                        />
                        {(query || day) && (
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setQuery('');
                                    setDay('');
                                }}
                            >
                                <Filter />
                                Clear
                            </Button>
                        )}
                    </div>
                </div>

                {/* Logs Table */}
                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                    <DataGrid search={false} emptyText={null}>
                        <thead>
                            <tr>
                                <th>Time</th>
                                <th>Action</th>
                                <th>User</th>
                                <th>IP Address</th>
                                <th>Status</th>
                                <th>Details</th>
                            </tr>
                        </thead>
                        <tbody>
                            {shown.map((log) => (
                                <tr key={log.id}>
                                    <td className="text-gray-600">{log.time}</td>
                                    <td className="font-medium text-gray-900">{log.action}</td>
                                    <td className="text-gray-600">{log.user}</td>
                                    <td className="text-gray-600 font-mono">{log.ip}</td>
                                    <td>
                                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${log.status === 'success' ? 'bg-green-100 text-green-800' :
                                                log.status === 'failure' ? 'bg-red-100 text-red-800' :
                                                    'bg-yellow-100 text-yellow-800'
                                            }`}>
                                            {(log.status ?? '').toUpperCase()}
                                        </span>
                                    </td>
                                    <td className="text-gray-600 max-w-xs truncate" title={log.details}>
                                        {log.details}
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
