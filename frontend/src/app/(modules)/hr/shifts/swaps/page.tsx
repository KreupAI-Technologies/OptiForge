'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import {
    ArrowLeftRight,
    Plus,
    Search,
    Filter,
    Calendar,
    CheckCircle,
    XCircle,
    Clock,
    MessageSquare,
    User
} from 'lucide-react';
import { HrShiftsService } from '@/services/hr-shifts.service';

interface ShiftSwap {
    id: string;
    requesterId: string;
    requesterName: string;
    requesterDepartment: string;
    requesterShift: string;
    requesterDate: string;
    targetId: string;
    targetName: string;
    targetDepartment: string;
    targetShift: string;
    targetDate: string;
    reason: string;
    status: 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';
    requestDate: string;
    approvedBy?: string;
    approvedDate?: string;
}

export default function ShiftSwapsPage() {
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    const [swaps, setSwaps] = useState<ShiftSwap[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [actingId, setActingId] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);

    const [reloadKey, setReloadKey] = useState(0);
    const [showForm, setShowForm] = useState(false);
    const [saving, setSaving] = useState(false);
    const emptyForm = { requesterId: '', requesterName: '', requesterShift: '', requesterDate: '', targetId: '', targetName: '', targetShift: '', targetDate: '', reason: '' };
    const [form, setForm] = useState({ ...emptyForm });

    const submitRequest = async () => {
        if (!form.requesterName.trim() || !form.targetName.trim() || !form.requesterDate || !form.targetDate) {
            setActionError('Enter both employees and the shift dates being swapped');
            return;
        }
        setSaving(true); setActionError(null);
        try {
            await HrShiftsService.createShiftSwap({ ...form, reason: (form.reason ?? '').trim() });
            setShowForm(false);
            setForm({ ...emptyForm });
            setReloadKey((k) => k + 1);
        } catch (e) {
            setActionError(e instanceof Error ? e.message : 'Failed to request the swap');
        } finally {
            setSaving(false);
        }
    };

    const handleDecision = async (swap: ShiftSwap, decision: 'Approved' | 'Rejected') => {
        setActingId(swap.id); setActionError(null);
        try {
            const updated = decision === 'Approved'
                ? await HrShiftsService.approveShiftSwap(swap.id)
                : await HrShiftsService.rejectShiftSwap(swap.id);
            setSwaps((prev) => prev.map((s) => (s.id === swap.id
                ? { ...s, status: decision, approvedBy: (updated as any)?.approvedBy ?? s.approvedBy, approvedDate: (updated as any)?.approvedDate ?? new Date().toISOString() }
                : s)));
        } catch (e) {
            setActionError(e instanceof Error ? e.message : 'Failed to update request');
        } finally {
            setActingId(null);
        }
    };

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true); setLoadError(null);
            try {
                const raw = await HrShiftsService.getShiftSwaps();
                const mapped: ShiftSwap[] = (raw as any[]).map((r) => ({
                    id: String(r.id ?? ''),
                    requesterId: r.requesterId ?? '',
                    requesterName: r.requesterName ?? '',
                    requesterDepartment: r.requesterDepartment ?? '',
                    requesterShift: r.requesterShift ?? '',
                    requesterDate: r.requesterDate ?? '',
                    targetId: r.targetId ?? '',
                    targetName: r.targetName ?? '',
                    targetDepartment: r.targetDepartment ?? '',
                    targetShift: r.targetShift ?? '',
                    targetDate: r.targetDate ?? '',
                    reason: r.reason ?? '',
                    status: (r.status ?? 'Pending') as ShiftSwap['status'],
                    requestDate: r.requestDate ?? '',
                    approvedBy: r.approvedBy,
                    approvedDate: r.approvedDate,
                }));
                if (!cancelled) setSwaps(mapped);
            } catch (e) {
                if (!cancelled) { setLoadError(e instanceof Error ? e.message : 'Failed to load'); setSwaps([]); }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [reloadKey]);

    const filteredSwaps = swaps.filter(swap => {
        const matchesSearch = (swap.requesterName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (swap.targetName ?? '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === 'all' || swap.status === statusFilter;
        return matchesSearch && matchesStatus;
    });

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'Approved': return 'bg-green-500/20 text-green-400';
            case 'Rejected': return 'bg-red-500/20 text-red-400';
            case 'Pending': return 'bg-yellow-500/20 text-yellow-400';
            case 'Cancelled': return 'bg-gray-500/20 text-gray-400';
            default: return 'bg-gray-500/20 text-gray-400';
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'Approved': return <CheckCircle className="w-4 h-4 text-green-400" />;
            case 'Rejected': return <XCircle className="w-4 h-4 text-red-400" />;
            case 'Pending': return <Clock className="w-4 h-4 text-yellow-400" />;
            default: return <Clock className="w-4 h-4 text-gray-400" />;
        }
    };

    return (
        <div className="p-3 bg-gray-900">
            <div className="w-full space-y-2">
                {isLoading && (<div className="mb-2 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-sm text-blue-300">Loading…</div>)}
                {loadError && !isLoading && (<div className="mb-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{loadError}</div>)}
                {actionError && (<div className="mb-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{actionError}</div>)}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                        <h1 className="text-xl font-semibold text-white flex items-center gap-3">
                            Shift Swaps
                        </h1>
                        <p className="text-gray-400 mt-1">Manage shift swap requests</p>
                    </div>
                    <Button onClick={() => setShowForm((v) => !v)}>
                        <Plus />
                        Request Swap
                    </Button>
                </div>

                {showForm && (
                    <div className="bg-gray-800 rounded-lg border border-gray-700 p-3 space-y-3">
                        <h3 className="text-sm font-semibold text-white">Request a Shift Swap</h3>
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                            <input type="text" placeholder="Requester employee ID" aria-label="Requester employee ID" value={form.requesterId} onChange={(e) => setForm({ ...form, requesterId: e.target.value })} className="h-8 bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm" />
                            <input type="text" placeholder="Requester name" aria-label="Requester name" value={form.requesterName} onChange={(e) => setForm({ ...form, requesterName: e.target.value })} className="h-8 bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm" />
                            <input type="text" placeholder="Requester shift" aria-label="Requester shift" value={form.requesterShift} onChange={(e) => setForm({ ...form, requesterShift: e.target.value })} className="h-8 bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm" />
                            <input type="date" placeholder="Requester shift date" aria-label="Requester shift date" value={form.requesterDate} onChange={(e) => setForm({ ...form, requesterDate: e.target.value })} className="h-8 bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm" />
                            <input type="text" placeholder="Swap with employee ID" aria-label="Swap with employee ID" value={form.targetId} onChange={(e) => setForm({ ...form, targetId: e.target.value })} className="h-8 bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm" />
                            <input type="text" placeholder="Swap with name" aria-label="Swap with name" value={form.targetName} onChange={(e) => setForm({ ...form, targetName: e.target.value })} className="h-8 bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm" />
                            <input type="text" placeholder="Their shift" aria-label="Their shift" value={form.targetShift} onChange={(e) => setForm({ ...form, targetShift: e.target.value })} className="h-8 bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm" />
                            <input type="date" placeholder="Their shift date" aria-label="Their shift date" value={form.targetDate} onChange={(e) => setForm({ ...form, targetDate: e.target.value })} className="h-8 bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm" />
                        </div>
                        <textarea placeholder="Reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} rows={2} className="py-1.5 w-full bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm" />
                        <div className="flex gap-2">
                            <Button onClick={submitRequest} disabled={saving}>{saving ? 'Submitting…' : 'Submit Request'}</Button>
                            <Button variant="outline" onClick={() => { setShowForm(false); setForm({ ...emptyForm }); }}>Cancel</Button>
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                    <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-3">
                        <p className="text-blue-400 text-sm">Total Requests</p>
                        <p className="text-xl font-semibold text-white">{swaps.length}</p>
                    </div>
                    <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-3">
                        <p className="text-yellow-400 text-sm">Pending</p>
                        <p className="text-xl font-semibold text-white">{swaps.filter(s => s.status === 'Pending').length}</p>
                    </div>
                    <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-3">
                        <p className="text-green-400 text-sm">Approved</p>
                        <p className="text-xl font-semibold text-white">{swaps.filter(s => s.status === 'Approved').length}</p>
                    </div>
                    <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3">
                        <p className="text-red-400 text-sm">Rejected</p>
                        <p className="text-xl font-semibold text-white">{swaps.filter(s => s.status === 'Rejected').length}</p>
                    </div>
                </div>

                <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700 flex flex-wrap gap-2 items-center">
                    <div className="flex-1 min-w-[300px] relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                        <input
                            type="text"
                            placeholder="Search by employee name..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="h-8 w-full pl-8 bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <Filter className="w-4 h-4 text-gray-400" />
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="h-8 bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                        >
                            <option value="all">All Status</option>
                            <option value="Pending">Pending</option>
                            <option value="Approved">Approved</option>
                            <option value="Rejected">Rejected</option>
                            <option value="Cancelled">Cancelled</option>
                        </select>
                    </div>
                </div>

                <div className="space-y-2">
                    {filteredSwaps.map((swap) => (
                        <div key={swap.id} className="bg-gray-800 rounded-lg border border-gray-700 p-3 hover:border-blue-500/50">
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                <div className="flex-1">
                                    <div className="flex items-center gap-3 mb-2">
                                        <span className={`px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-1 ${getStatusColor(swap.status)}`}>
                                            {getStatusIcon(swap.status)}
                                            {swap.status}
                                        </span>
                                        <span className="text-sm text-gray-400">
                                            Requested on {dateText(swap.requestDate)}
                                        </span>
                                    </div>

                                    <div className="flex items-center gap-3">
                                        <div className="flex-1 bg-gray-700/30 rounded-lg p-3">
                                            <div className="flex items-center gap-3 mb-2">
                                                <div className="w-10 h-10 rounded-full flex items-center justify-center font-semibold bg-primary-100 text-primary-800">
                                                    {(swap.requesterName ?? '').charAt(0)}
                                                </div>
                                                <div>
                                                    <p className="text-white font-medium">{swap.requesterName}</p>
                                                    <p className="text-xs text-gray-400">{swap.requesterDepartment}</p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 text-sm">
                                                <Calendar className="w-4 h-4 text-gray-500" />
                                                <span className="text-gray-300">{dateText(swap.requesterDate)}</span>
                                                <span className="text-blue-400">{swap.requesterShift}</span>
                                            </div>
                                        </div>

                                        <div className="flex flex-col items-center">
                                            <ArrowLeftRight className="w-4 h-4 text-blue-400" />
                                            <span className="text-xs text-gray-500 mt-1">SWAP</span>
                                        </div>

                                        <div className="flex-1 bg-gray-700/30 rounded-lg p-3">
                                            <div className="flex items-center gap-3 mb-2">
                                                <div className="w-10 h-10 rounded-full flex items-center justify-center font-semibold bg-primary-100 text-primary-800">
                                                    {(swap.targetName ?? '').charAt(0)}
                                                </div>
                                                <div>
                                                    <p className="text-white font-medium">{swap.targetName}</p>
                                                    <p className="text-xs text-gray-400">{swap.targetDepartment}</p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 text-sm">
                                                <Calendar className="w-4 h-4 text-gray-500" />
                                                <span className="text-gray-300">{dateText(swap.targetDate)}</span>
                                                <span className="text-green-400">{swap.targetShift}</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="mt-3 flex items-start gap-2 text-sm">
                                        <MessageSquare className="w-4 h-4 text-gray-500 mt-0.5" />
                                        <div>
                                            <span className="text-gray-400">Reason:</span>
                                            <span className="text-gray-300 ml-1">{swap.reason}</span>
                                        </div>
                                    </div>

                                    {swap.approvedBy && (
                                        <div className="mt-2 flex items-center gap-2 text-sm">
                                            <User className="w-4 h-4 text-gray-500" />
                                            <span className="text-gray-400">
                                                {swap.status === 'Approved' ? 'Approved' : 'Rejected'} by {swap.approvedBy} on {dateText(swap.approvedDate!)}
                                            </span>
                                        </div>
                                    )}
                                </div>

                                {swap.status === 'Pending' && (
                                    <div className="flex flex-col gap-2">
                                        <Button
                                            onClick={() => handleDecision(swap, 'Approved')}
                                            disabled={actingId === swap.id}
                                        >
                                            <CheckCircle />
                                            {actingId === swap.id ? 'Saving…' : 'Approve'}
                                        </Button>
                                        <Button
                                            variant="destructive"
                                            onClick={() => handleDecision(swap, 'Rejected')}
                                            disabled={actingId === swap.id}
                                        >
                                            <XCircle />
                                            {actingId === swap.id ? 'Saving…' : 'Reject'}
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
