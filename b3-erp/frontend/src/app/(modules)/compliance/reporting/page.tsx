'use client';

import React, { useState, useEffect } from 'react';
import { FileText, Download, Calendar, Filter, Plus, MoreVertical } from 'lucide-react';
import { ComplianceService, ComplianceReport } from '@/services/compliance.service';
import { exportReport } from '@/lib/report-export';
import { RecordFormDialog } from '@/components/logistics/RecordDialogs';

interface ReportRow {
    id: string;
    name: string;
    type: string;
    date: string;
    status: string;
    size: string;
    notes: string | null;
}

function mapReport(r: ComplianceReport): ReportRow {
    return {
        id: r.id,
        name: r.name,
        type: r.report_type,
        date: r.report_date ? String(r.report_date).slice(0, 10) : '-',
        status: r.status,
        size: r.file_size || '-',
        notes: r.notes ?? null,
    };
}

export default function RegulatoryReportingPage() {
    const [reports, setReports] = useState<ReportRow[]>([]);
    const [typeFilter, setTypeFilter] = useState<string>('all');
    const [generating, setGenerating] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        ComplianceService.getReports()
            .then((rows) => setReports(Array.isArray(rows) ? rows.map(mapReport) : []))
            .catch((e) => {
                setReports([]);
                setError(e instanceof Error ? e.message : 'Could not load reports');
            });
    }, []);

    const shown = reports.filter((r) => typeFilter === 'all' || r.type === typeFilter);

    const download = (report: ReportRow) => {
        let data: unknown = report;
        try {
            data = report.notes ? JSON.parse(report.notes) : report;
        } catch {
            data = { ...report };
        }
        exportReport(report.name, data);
    };

    return (
        <div className="w-full min-h-screen bg-gray-50 px-3 py-2">
            <div className="w-full space-y-3">
                <div className="flex justify-between items-center">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900">Regulatory Reporting</h1>
                        <p className="text-sm text-gray-500 mt-1">Generate and manage compliance reports</p>
                    </div>
                    <button
                        onClick={() => setGenerating(true)}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium flex items-center gap-2"
                    >
                        <Plus className="w-4 h-4" />
                        Generate New Report
                    </button>
                </div>

                {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}
                {/* Filters */}
                <div className="flex gap-2 overflow-x-auto pb-2">
                    <button onClick={() => setTypeFilter('all')} className={`px-4 py-2 border rounded-lg text-sm font-medium whitespace-nowrap flex items-center gap-2 ${typeFilter === 'all' ? 'bg-blue-50 border-blue-300 text-blue-700' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'}`}>
                        <Filter className="w-4 h-4" /> All Reports
                    </button>
                    <button onClick={() => setTypeFilter('GDPR')} className={`px-4 py-2 border rounded-lg text-sm font-medium whitespace-nowrap ${typeFilter === 'GDPR' ? 'bg-blue-50 border-blue-300 text-blue-700' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'}`}>
                        GDPR
                    </button>
                    <button onClick={() => setTypeFilter('SOC 2')} className={`px-4 py-2 border rounded-lg text-sm font-medium whitespace-nowrap ${typeFilter === 'SOC 2' ? 'bg-blue-50 border-blue-300 text-blue-700' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'}`}>
                        SOC 2
                    </button>
                    <button onClick={() => setTypeFilter('HIPAA')} className={`px-4 py-2 border rounded-lg text-sm font-medium whitespace-nowrap ${typeFilter === 'HIPAA' ? 'bg-blue-50 border-blue-300 text-blue-700' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'}`}>
                        HIPAA
                    </button>
                    <button onClick={() => setTypeFilter('Internal')} className={`px-4 py-2 border rounded-lg text-sm font-medium whitespace-nowrap ${typeFilter === 'Internal' ? 'bg-blue-50 border-blue-300 text-blue-700' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'}`}>
                        Internal
                    </button>
                </div>

                {/* Reports Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {shown.map((report) => (
                        <div key={report.id} className="bg-white rounded-xl border border-gray-200 p-3 shadow-sm hover:shadow-md transition-shadow">
                            <div className="flex justify-between items-start mb-2">
                                <div className="p-3 bg-purple-50 rounded-lg">
                                    <FileText className="w-8 h-8 text-purple-600" />
                                </div>
                            </div>
                            <h3 className="text-lg font-bold text-gray-900 mb-1">{report.name}</h3>
                            <p className="text-sm text-gray-500 mb-2">{report.type}</p>

                            <div className="flex items-center gap-2 text-sm text-gray-600 mb-3">
                                <div className="flex items-center gap-1">
                                    <Calendar className="w-4 h-4" />
                                    {report.date}
                                </div>
                                <div className="flex items-center gap-1">
                                    <span className={`w-2 h-2 rounded-full ${report.status === 'Generated' ? 'bg-green-500' : 'bg-yellow-500'
                                        }`}></span>
                                    {report.status}
                                </div>
                            </div>

                            <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                                <span className="text-sm text-gray-500">{report.size}</span>
                                {report.status === 'Generated' ? (
                                    <button onClick={() => download(report)} className="text-blue-600 hover:text-blue-700 text-sm font-medium flex items-center gap-1">
                                        <Download className="w-4 h-4" /> Download
                                    </button>
                                ) : (
                                    <span className="text-sm text-gray-400 italic">Processing...</span>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            {generating && (
                <RecordFormDialog
                    title="Generate Report"
                    subtitle="Built from your data-subject request register; the snapshot is kept with the report."
                    fields={[
                        { name: 'reportType', label: 'Report', type: 'select', required: true, options: ['GDPR', 'Internal'] },
                        { name: 'name', label: 'Name (optional)', wide: true },
                    ]}
                    initial={{ reportType: 'GDPR' }}
                    submitLabel="Generate"
                    onClose={() => setGenerating(false)}
                    onSubmit={async (v) => {
                        const r = await ComplianceService.generateReport(v.reportType === 'Internal' ? 'Internal' : 'GDPR', v.name ? String(v.name) : undefined);
                        setReports((list) => [mapReport(r), ...list]);
                    }}
                />
            )}
            </div>
        </div>
    );
}
