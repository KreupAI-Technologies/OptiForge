'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import {
    Clock,
    Plus,
    Search,
    Trash2,
    Calendar,
    Sun,
    Moon,
    Sunrise,
    Users,
    CheckCircle
} from 'lucide-react';
import { AttendanceService } from '@/services/attendance.service';

interface WorkingHours {
    id: string;
    name: string;
    description: string;
    startTime: string;
    endTime: string;
    breakDuration: number;
    totalHours: number;
    type: 'Regular' | 'Morning' | 'Evening' | 'Night' | 'Flexible';
    appliedDays: string[];
    employeeCount: number;
    status: 'Active' | 'Inactive';
}

export default function WorkingHoursPage() {
    const [searchTerm, setSearchTerm] = useState('');

    const [workingHours, setWorkingHours] = useState<WorkingHours[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    const [showForm, setShowForm] = useState(false);
    const [banner, setBanner] = useState<string | null>(null);
    const emptyForm = { name: '', description: '', startTime: '09:00', endTime: '18:00', breakDuration: '60', type: 'Regular' };
    const [form, setForm] = useState({ ...emptyForm });
    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [reloadKey, setReloadKey] = useState(0);

    /** The hours are kept as the policy's rules, so the policy screen shows them too. */
    const ruleOf = (r: any, key: string): string | undefined =>
        (Array.isArray(r?.rules) ? r.rules : []).find((x: any) => x?.key === key)?.value;

    const mapPolicy = (r: any, i: number): WorkingHours => ({
        id: String(r?.id ?? i),
        name: r?.name ?? r?.policyName ?? '',
        description: r?.description ?? '',
        startTime: ruleOf(r, 'Start time') ?? '—',
        endTime: ruleOf(r, 'End time') ?? '—',
        breakDuration: Number(ruleOf(r, 'Break (minutes)') ?? 0),
        totalHours: Number(ruleOf(r, 'Total hours') ?? 0),
        type: (r?.type as WorkingHours['type']) ?? 'Regular',
        appliedDays: Array.isArray(r?.appliedDays) ? r.appliedDays : [],
        employeeCount: Number(r?.employeeCount ?? 0),
        status: (r?.status === 'Inactive' || r?.status === 'inactive' ? 'Inactive' : 'Active') as WorkingHours['status'],
    });

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true); setLoadError(null);
            try {
                const raw = await AttendanceService.getAttendancePolicies();
                const mapped: WorkingHours[] = (raw as any[]).map(mapPolicy);
                if (!cancelled) setWorkingHours(mapped);
            } catch (e) {
                if (!cancelled) { setLoadError(e instanceof Error ? e.message : 'Failed to load'); setWorkingHours([]); }
            } finally { if (!cancelled) setIsLoading(false); }
        })();
        return () => { cancelled = true; };
    }, [reloadKey]);

    const computeTotal = (start: string, end: string, breakMin: number): number => {
        if (!start || !end) return 0;
        const [sh, sm] = start.split(':').map(Number);
        const [eh, em] = end.split(':').map(Number);
        const mins = (eh * 60 + em) - (sh * 60 + sm) - breakMin;
        return mins > 0 ? Math.round((mins / 60) * 10) / 10 : 0;
    };

    const handleCreate = async () => {
        setSaving(true); setBanner(null);
        try {
            const breakMin = Number(form.breakDuration) || 0;
            await AttendanceService.createAttendancePolicy({
                name: form.name,
                description: form.description,
                rules: [
                    { key: 'Start time', value: form.startTime },
                    { key: 'End time', value: form.endTime },
                    { key: 'Break (minutes)', value: String(breakMin) },
                    { key: 'Total hours', value: String(computeTotal(form.startTime, form.endTime, breakMin)) },
                ],
                type: form.type,
                status: 'Active',
            });
            setShowForm(false);
            setForm({ ...emptyForm });
            setReloadKey((k) => k + 1);
            setBanner('Schedule added');
        } catch (e) {
            setBanner(e instanceof Error ? e.message : 'Failed to add schedule');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        setDeletingId(id); setBanner(null);
        try {
            await AttendanceService.deleteAttendancePolicy(id);
            setWorkingHours((prev) => prev.filter((w) => w.id !== id));
        } catch (e) {
            setBanner(e instanceof Error ? e.message : 'Failed to delete schedule');
        } finally {
            setDeletingId(null);
        }
    };

    const filteredHours = workingHours.filter(wh =>
        (wh.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (wh.description ?? '').toLowerCase().includes(searchTerm.toLowerCase())
    );

    const getTypeIcon = (type: string) => {
        switch (type) {
            case 'Morning': return <Sunrise className="w-4 h-4 text-orange-400" />;
            case 'Evening': return <Sun className="w-4 h-4 text-yellow-400" />;
            case 'Night': return <Moon className="w-4 h-4 text-purple-400" />;
            case 'Flexible': return <Clock className="w-4 h-4 text-green-400" />;
            default: return <Clock className="w-4 h-4 text-blue-400" />;
        }
    };

    const getTypeColor = (type: string) => {
        switch (type) {
            case 'Morning': return 'bg-orange-500/20 text-orange-400 border-orange-500/30';
            case 'Evening': return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
            case 'Night': return 'bg-purple-500/20 text-purple-400 border-purple-500/30';
            case 'Flexible': return 'bg-green-500/20 text-green-400 border-green-500/30';
            default: return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
        }
    };

    const totalEmployees = workingHours.reduce((sum, wh) => sum + (Number(wh.employeeCount) || 0), 0);

    return (
        <div className="p-3 bg-gray-900">
            <div className="w-full space-y-2">
                {isLoading && (<div className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-sm text-blue-300">Loading…</div>)}
                {loadError && !isLoading && (<div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{loadError}</div>)}
                {banner && (<div className="rounded-lg border border-green-500/30 bg-green-500/10 px-3 py-2 text-sm text-green-300">{banner}</div>)}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                        <h1 className="text-xl font-semibold text-white flex items-center gap-3">
                            Working Hours
                        </h1>
                        <p className="text-gray-400 mt-1">Configure working hour schedules</p>
                    </div>
                    <Button
                        onClick={() => { setShowForm((v) => !v); setBanner(null); }}
                    >
                        <Plus />
                        Add Schedule
                    </Button>
                </div>

                {showForm && (
                    <div className="bg-gray-800 rounded-lg border border-gray-700 p-3 space-y-3">
                        <h3 className="text-sm font-semibold text-white">New Working-Hour Schedule</h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <input type="text" placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-8 bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm" />
                            <input type="text" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="h-8 bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm" />
                            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="h-8 bg-gray-700 rounded border border-gray-300 px-2 text-sm">
                                <option value="Regular">Regular</option>
                                <option value="Morning">Morning</option>
                                <option value="Evening">Evening</option>
                                <option value="Night">Night</option>
                                <option value="Flexible">Flexible</option>
                            </select>
                            <input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className="h-8 bg-gray-700 rounded border border-gray-300 px-2 text-sm" />
                            <input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className="h-8 bg-gray-700 rounded border border-gray-300 px-2 text-sm" />
                            <input type="number" placeholder="Break (minutes)" value={form.breakDuration} onChange={(e) => setForm({ ...form, breakDuration: e.target.value })} className="h-8 bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm" />
                        </div>
                        <div className="flex gap-2">
                            <Button onClick={handleCreate} disabled={saving || !form.name}>
                                {saving ? 'Saving…' : 'Create'}
                            </Button>
                            <Button variant="outline" onClick={() => { setShowForm(false); setForm({ ...emptyForm }); }}>
                                Cancel
                            </Button>
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
                    <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-3">
                        <p className="text-blue-400 text-sm">Total Schedules</p>
                        <p className="text-xl font-semibold text-white">{workingHours.length}</p>
                    </div>
                    <div className="bg-orange-500/10 border border-orange-500/30 rounded-lg p-3">
                        <p className="text-orange-400 text-sm">Morning Shifts</p>
                        <p className="text-xl font-semibold text-white">{workingHours.filter(wh => wh.type === 'Morning').length}</p>
                    </div>
                    <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-3">
                        <p className="text-yellow-400 text-sm">Evening Shifts</p>
                        <p className="text-xl font-semibold text-white">{workingHours.filter(wh => wh.type === 'Evening').length}</p>
                    </div>
                    <div className="bg-purple-500/10 border border-purple-500/30 rounded-lg p-3">
                        <p className="text-purple-400 text-sm">Night Shifts</p>
                        <p className="text-xl font-semibold text-white">{workingHours.filter(wh => wh.type === 'Night').length}</p>
                    </div>
                    <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-3">
                        <p className="text-green-400 text-sm">Total Employees</p>
                        <p className="text-xl font-semibold text-white">{totalEmployees}</p>
                    </div>
                </div>

                <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                        <input
                            type="text"
                            placeholder="Search working hours..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="h-8 w-full pl-8 bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                    {filteredHours.map((wh) => (
                        <div key={wh.id} className={`bg-gray-800 rounded-lg border p-3 hover:border-blue-500/50 ${getTypeColor(wh.type).split(' ')[2]}`}>
                            <div className="flex justify-between items-start mb-2">
                                <div className="flex items-start gap-3">
                                    <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${getTypeColor(wh.type).split(' ').slice(0, 2).join(' ')}`}>
                                        {getTypeIcon(wh.type)}
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-semibold text-white">{wh.name}</h3>
                                        <p className="text-sm text-gray-400">{wh.description}</p>
                                    </div>
                                </div>
                                <div className="flex gap-1">
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => handleDelete(wh.id)}
                                        disabled={deletingId === wh.id}
                                        className="text-red-700"
                                        title="Delete schedule"
                                    >
                                        <Trash2 />
                                    </Button>
                                </div>
                            </div>

                            <div className="grid grid-cols-4 gap-2 mb-2 p-3 bg-gray-700/30 rounded-lg">
                                <div className="text-center">
                                    <p className="text-xs text-gray-500 mb-1">Start Time</p>
                                    <p className="text-base font-semibold text-white">{wh.startTime}</p>
                                </div>
                                <div className="text-center">
                                    <p className="text-xs text-gray-500 mb-1">End Time</p>
                                    <p className="text-base font-semibold text-white">{wh.endTime}</p>
                                </div>
                                <div className="text-center">
                                    <p className="text-xs text-gray-500 mb-1">Break</p>
                                    <p className="text-base font-semibold text-white">{wh.breakDuration}m</p>
                                </div>
                                <div className="text-center">
                                    <p className="text-xs text-gray-500 mb-1">Total Hours</p>
                                    <p className="text-base font-semibold text-white">{wh.totalHours}h</p>
                                </div>
                            </div>

                            <div className="mb-2">
                                <p className="text-xs text-gray-500 mb-2">Applied Days</p>
                                <div className="flex flex-wrap gap-1">
                                    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => {
                                        const fullDay = day === 'Mon' ? 'Monday' : day === 'Tue' ? 'Tuesday' : day === 'Wed' ? 'Wednesday' : day === 'Thu' ? 'Thursday' : day === 'Fri' ? 'Friday' : day === 'Sat' ? 'Saturday' : 'Sunday';
                                        const isApplied = wh.appliedDays.includes(fullDay);
                                        return (
                                            <span
                                                key={day}
                                                className={`px-2 py-1 rounded text-xs font-medium ${isApplied ? 'bg-blue-500/20 text-blue-400' : 'bg-gray-700 text-gray-500'}`}
                                            >
                                                {day}
                                            </span>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="flex items-center justify-between pt-3 border-t border-gray-700">
                                <div className="flex items-center gap-2">
                                    <Users className="w-4 h-4 text-gray-500" />
                                    <span className="text-sm text-gray-400">{wh.employeeCount} employees assigned</span>
                                </div>
                                <span className={`px-2 py-1 rounded text-xs font-medium ${wh.status === 'Active' ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                                    {wh.status}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
