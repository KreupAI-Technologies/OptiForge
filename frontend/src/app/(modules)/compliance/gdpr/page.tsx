'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { Lock, User, Download, Trash2, CheckCircle, Clock, XCircle, Search, Filter } from 'lucide-react';
import { ComplianceService, ComplianceDataRequest, DataRequestSummary } from '@/services/compliance.service';
import { exportReport } from '@/lib/report-export';
import { RecordDetailsDialog } from '@/components/logistics/RecordDialogs';

interface DsrRow {
    id: string;
    user: string;
    type: string;
    status: string;
    date: string;
    deadline: string;
}

function mapRequest(r: ComplianceDataRequest): DsrRow {
    return {
        id: r.reference || r.id,
        user: r.subject_name,
        type: r.request_type,
        status: r.status,
        date: r.received_at ? String(r.received_at).slice(0, 10) : '-',
        deadline: r.deadline_at ? String(r.deadline_at).slice(0, 10) : '-',
    };
}

export default function GDPRPage() {
    const [requests, setRequests] = useState<DsrRow[]>([]);
    const [query, setQuery] = useState('');
    const [viewing, setViewing] = useState<DsrRow | null>(null);
    const [summary, setSummary] = useState<DataRequestSummary | null>(null);

    useEffect(() => {
        ComplianceService.getDataRequests()
            .then((rows) => setRequests(Array.isArray(rows) ? rows.map(mapRequest) : []))
            .catch(() => setRequests([]));
        ComplianceService.getDataRequestSummary()
            .then(setSummary)
            .catch(() => setSummary(null));
    }, []);

    const q = query.trim().toLowerCase();
    const shown = requests.filter((r) => !q || [r.id, r.user, r.type, r.status].some((v) => String(v ?? '').toLowerCase().includes(q)));

    return (
        <div className="p-3">
            <div className="w-full space-y-3">
                <div className="flex justify-between items-center">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900">GDPR Controls</h1>
                        <p className="text-sm text-gray-500 mt-1">Manage Data Subject Requests (DSRs) and privacy settings</p>
                    </div>
                    <div className="flex gap-3">
                        <Button
                            variant="outline"
                            onClick={() => exportReport('Data Subject Requests', shown)}
                        >
                            <Download />
                            Export Log
                        </Button>
                    </div>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                    <div className="bg-white p-3 rounded-lg border border-gray-200">
                        <p className="text-sm text-gray-500 mb-1">Total Requests</p>
                        <p className="text-xl font-semibold text-gray-900">{summary?.total ?? 0}</p>
                    </div>
                    <div className="bg-white p-3 rounded-lg border border-gray-200">
                        <p className="text-sm text-gray-500 mb-1">Pending</p>
                        <p className="text-xl font-semibold text-yellow-600">{summary?.pending ?? 0}</p>
                    </div>
                    <div className="bg-white p-3 rounded-lg border border-gray-200">
                        <p className="text-sm text-gray-500 mb-1">Completed</p>
                        <p className="text-xl font-semibold text-green-600">{summary?.completed ?? 0}</p>
                    </div>
                    <div className="bg-white p-3 rounded-lg border border-gray-200">
                        <p className="text-sm text-gray-500 mb-1">Processing</p>
                        <p className="text-xl font-semibold text-blue-600">{summary?.processing ?? 0}</p>
                    </div>
                </div>

                {/* Requests List */}
                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                    <div className="p-3 border-b border-gray-200 flex justify-between items-center">
                        <h2 className="text-base font-semibold text-gray-900">Data Subject Requests</h2>
                        <div className="flex gap-3">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                                <input
                                    type="text"
                                    placeholder="Search requests..."
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    className="h-8 pl-8 rounded border border-gray-300 px-2 text-sm"
                                />
                            </div>
                        </div>
                    </div>
                    <DataGrid search={false}>
                        <thead>
                            <tr>
                                <th>Request ID</th>
                                <th>User</th>
                                <th>Type</th>
                                <th>Status</th>
                                <th>Date Received</th>
                                <th>Deadline</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {shown.map((req) => (
                                <tr key={req.id}>
                                    <td className="font-medium text-gray-900">{req.id}</td>
                                    <td className="text-gray-600 flex items-center gap-2">
                                        <div className="w-6 h-6 bg-gray-200 rounded-full flex items-center justify-center text-xs font-semibold text-gray-600">
                                            {req.user[0]}
                                        </div>
                                        {req.user}
                                    </td>
                                    <td className="text-gray-600">{req.type}</td>
                                    <td>
                                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${req.status === 'completed' ? 'bg-green-100 text-green-800' :
                                                req.status === 'processing' ? 'bg-blue-100 text-blue-800' :
                                                    'bg-yellow-100 text-yellow-800'
                                            }`}>
                                            {(req.status ?? '').charAt(0).toUpperCase() + (req.status ?? '').slice(1)}
                                        </span>
                                    </td>
                                    <td className="text-gray-600">{req.date}</td>
                                    <td className="text-gray-600">{req.deadline}</td>
                                    <td>
                                        <button onClick={() => setViewing(req)} className="text-blue-600 hover:text-blue-800 font-medium">View Details</button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </DataGrid>
                </div>
            {viewing && (
                <RecordDetailsDialog title={`Request ${viewing.id}`} record={viewing as unknown as Record<string, unknown>} onClose={() => setViewing(null)} />
            )}
            </div>
        </div>
    );
}
