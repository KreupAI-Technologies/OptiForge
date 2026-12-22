'use client';

import { dateText } from '@/lib/date-text';
import React, { useState, useEffect, useCallback } from 'react';
import { Wrench, Plus, History, CheckCircle, AlertTriangle, Clock, ChevronRight } from 'lucide-react';
import { workCenterService } from '@/services/work-center.service';

interface MaintenanceLog {
    id: string;
    maintenanceType: string;
    status: string;
    description: string;
    scheduledDate: string;
    startDate?: string;
    endDate?: string;
    cost: number;
    performedBy: string;
}

interface MaintenanceLogListProps {
    workCenterId: string;
}

export const MaintenanceLogList: React.FC<MaintenanceLogListProps> = ({ workCenterId }) => {
    const [logs, setLogs] = useState<MaintenanceLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [showAll, setShowAll] = useState(false);
    const [formOpen, setFormOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        maintenanceType: 'Preventive',
        status: 'Scheduled',
        description: '',
        scheduledDate: new Date().toISOString().slice(0, 10),
        cost: '',
        performedBy: '',
    });

    const fetchLogs = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await workCenterService.getMaintenanceLogs(workCenterId);
            setLogs((Array.isArray(data) ? data : []).map((l: any) => ({ ...l, cost: Number(l.cost) || 0 })));
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load maintenance history');
        } finally {
            setLoading(false);
        }
    }, [workCenterId]);

    useEffect(() => {
        fetchLogs();
    }, [fetchLogs]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.description.trim()) {
            setError('Describe the maintenance work');
            return;
        }
        setSaving(true);
        setError(null);
        try {
            await workCenterService.createMaintenanceLog({
                workCenterId,
                maintenanceType: form.maintenanceType,
                status: form.status,
                description: (form.description ?? '').trim(),
                scheduledDate: form.scheduledDate,
                cost: form.cost ? Number(form.cost) : 0,
                performedBy: (form.performedBy ?? '').trim() || undefined,
            });
            setFormOpen(false);
            setForm((f) => ({ ...f, description: '', cost: '', performedBy: '' }));
            await fetchLogs();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to log the maintenance');
        } finally {
            setSaving(false);
        }
    };

    const visibleLogs = showAll ? logs : logs.slice(0, 5);

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'Completed': return 'bg-green-100 text-green-700';
            case 'In Progress': return 'bg-blue-100 text-blue-700';
            case 'Scheduled': return 'bg-yellow-100 text-yellow-700';
            case 'Overdue': return 'bg-red-100 text-red-700';
            default: return 'bg-gray-100 text-gray-700';
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'Completed': return <CheckCircle className="w-4 h-4" />;
            case 'In Progress': return <Clock className="w-4 h-4" />;
            case 'Scheduled': return <Clock className="w-4 h-4" />;
            case 'Overdue': return <AlertTriangle className="w-4 h-4" />;
            default: return <History className="w-4 h-4" />;
        }
    };

    return (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                <h3 className="font-bold text-gray-900 flex items-center gap-2 text-sm uppercase tracking-wider">
                    <Wrench className="w-4 h-4 text-orange-600" />
                    Maintenance History
                </h3>
                {logs.length > 5 && (
                    <button
                        onClick={() => setShowAll((v) => !v)}
                        className="text-xs px-2 py-1 bg-white border border-gray-300 rounded hover:bg-gray-50 font-semibold transition-colors"
                    >
                        {showAll ? 'Show Recent' : `View All (${logs.length})`}
                    </button>
                )}
            </div>

            {error && <div className="px-4 py-2 text-xs text-red-700 bg-red-50 border-b border-red-100">{error}</div>}
            <div className="divide-y divide-gray-100">
                {loading ? (
                    <div className="p-4 text-center text-sm text-gray-500">Loading history...</div>
                ) : logs.length === 0 ? (
                    <div className="p-4 text-center text-sm text-gray-500">No maintenance logs found</div>
                ) : (
                    visibleLogs.map((log) => (
                        <div key={log.id} className="p-3 hover:bg-gray-50 transition-colors cursor-pointer group">
                            <div className="flex items-start justify-between mb-1">
                                <div className="flex items-center gap-2">
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${getStatusColor(log.status)} flex items-center gap-1`}>
                                        {getStatusIcon(log.status)}
                                        {log.status}
                                    </span>
                                    <span className="text-xs font-bold text-gray-900">{log.maintenanceType}</span>
                                </div>
                                <span className="text-[10px] font-medium text-gray-400">
                                    {dateText(log.scheduledDate)}
                                </span>
                            </div>
                            <p className="text-xs text-gray-600 line-clamp-1 mb-2">{log.description}</p>
                            <div className="flex items-center justify-between">
                                <div className="text-[10px] text-gray-500">
                                    By: <span className="font-semibold text-gray-700">{log.performedBy || 'System'}</span>
                                </div>
                                <div className="text-[10px] text-orange-600 font-bold">
                                    Cost: ₹{(log.cost ?? 0).toLocaleString()}
                                </div>
                            </div>
                            <div className="flex justify-end mt-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                <ChevronRight className="w-3 h-3 text-gray-400" />
                            </div>
                        </div>
                    ))
                )}
            </div>

            {formOpen && (
                <form onSubmit={handleSubmit} className="p-3 border-t border-gray-200 space-y-2 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                        <select value={form.maintenanceType} onChange={(e) => setForm({ ...form, maintenanceType: e.target.value })} className="border border-gray-300 rounded px-2 py-1">
                            {['Preventive', 'Breakdown', 'Corrective', 'Predictive', 'Calibration'].map((t) => <option key={t}>{t}</option>)}
                        </select>
                        <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="border border-gray-300 rounded px-2 py-1">
                            {['Scheduled', 'In Progress', 'Completed'].map((t) => <option key={t}>{t}</option>)}
                        </select>
                        <input type="date" value={form.scheduledDate} onChange={(e) => setForm({ ...form, scheduledDate: e.target.value })} className="border border-gray-300 rounded px-2 py-1" required />
                        <input type="number" min="0" step="0.01" placeholder="Cost" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} className="border border-gray-300 rounded px-2 py-1" />
                    </div>
                    <input placeholder="Performed by" value={form.performedBy} onChange={(e) => setForm({ ...form, performedBy: e.target.value })} className="w-full border border-gray-300 rounded px-2 py-1" />
                    <textarea placeholder="What was done / needs doing" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full border border-gray-300 rounded px-2 py-1" rows={2} required />
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setFormOpen(false)} className="px-3 py-1 border border-gray-300 rounded">Cancel</button>
                        <button type="submit" disabled={saving} className="px-3 py-1 bg-orange-600 text-white rounded disabled:opacity-60">{saving ? 'Saving…' : 'Save'}</button>
                    </div>
                </form>
            )}

            <div className="p-3 bg-orange-50/50">
                <button onClick={() => setFormOpen((v) => !v)} className="w-full py-2 bg-white border border-orange-200 rounded-lg text-orange-600 text-xs font-bold hover:bg-orange-50 transition-colors shadow-sm flex items-center justify-center gap-2">
                    <Plus className="w-3 h-3" />
                    Log Maintenance
                </button>
            </div>
        </div>
    );
};
