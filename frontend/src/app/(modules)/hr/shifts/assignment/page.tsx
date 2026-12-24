'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import {
  Plus,
  Search,
  Filter,
  Calendar,
  Edit,
  Trash2,
} from 'lucide-react';
import { HrShiftsService } from '@/services/hr-shifts.service';
import { readable } from '@/lib/readable';
import { RecordOptions, useRecords } from '@/components/ui/RecordOptions';

interface ShiftAssignment {
    id: string;
    employeeId: string;
    employeeName: string;
    department: string;
    shiftCode: string;
    shiftName: string;
    effectiveFrom: string;
    effectiveTo: string | null;
    status: 'Active' | 'Pending' | 'Expired';
    assignedBy: string;
    assignedDate: string;
}

export default function ShiftAssignmentPage() {
    const [searchTerm, setSearchTerm] = useState('');
    const [departmentFilter, setDepartmentFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');

    const [assignments, setAssignments] = useState<ShiftAssignment[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    const { rows: shifts } = useRecords('shifts');
    const [showForm, setShowForm] = useState(false);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const emptyForm = {
        employeeId: '', employeeName: '', department: '', shiftCode: '',
        shiftName: '', effectiveFrom: new Date().toISOString().split('T')[0],
    };
    const [form, setForm] = useState({ ...emptyForm });
    const [reloadKey, setReloadKey] = useState(0);
    const [editingId, setEditingId] = useState<string | null>(null);

    const startEdit = (a: ShiftAssignment) => {
        setEditingId(a.id);
        setForm({ employeeId: a.employeeId, employeeName: a.employeeName, department: a.department, shiftCode: a.shiftCode || '', shiftName: a.shiftName, effectiveFrom: (a.effectiveFrom || '').slice(0, 10) });
        setFormError(null);
        setShowForm(true);
    };

    const handleCreate = async () => {
        setSaving(true); setFormError(null);
        try {
            const fields = {
                employeeId: form.employeeId,
                employeeName: form.employeeName,
                department: form.department,
                shiftCode: form.shiftCode,
                shiftName: form.shiftName,
                effectiveFrom: form.effectiveFrom,
            };
            if (editingId) await HrShiftsService.updateShiftAssignment(editingId, fields);
            else await HrShiftsService.createShiftAssignment({ ...fields, status: 'Active' });
            setShowForm(false);
            setEditingId(null);
            setForm({ ...emptyForm });
            setReloadKey((k) => k + 1);
        } catch (e) {
            setFormError(e instanceof Error ? e.message : 'Failed to create assignment');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (assignment: ShiftAssignment) => {
        if (!assignment.id) return;
        if (!window.confirm(`Delete shift assignment for ${assignment.employeeName || assignment.employeeId}?`)) return;
        try {
            await HrShiftsService.deleteShiftAssignment(assignment.id);
            setAssignments((prev) => prev.filter((a) => a.id !== assignment.id));
        } catch (e) {
            setLoadError(e instanceof Error ? e.message : 'Failed to delete assignment');
        }
    };

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true); setLoadError(null);
            try {
                const raw = await HrShiftsService.getShiftAssignments();
                const mapped: ShiftAssignment[] = (raw as any[]).map((r) => ({
                    id: String(r.id ?? ''),
                    employeeId: r.employeeId ?? '',
                    employeeName: r.employeeName ?? '',
                    department: r.department ?? '',
                    shiftCode: r.shiftCode ?? '',
                    shiftName: r.shiftName ?? '',
                    effectiveFrom: r.effectiveFrom ?? '',
                    effectiveTo: r.effectiveTo ?? null,
                    status: (r.status ?? 'Active') as ShiftAssignment['status'],
                    assignedBy: r.assignedBy ?? '',
                    assignedDate: r.assignedDate ?? '',
                }));
                if (!cancelled) setAssignments(mapped);
            } catch (e) {
                if (!cancelled) { setLoadError(e instanceof Error ? e.message : 'Failed to load'); setAssignments([]); }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [reloadKey]);

    const departments = Array.from(new Set(assignments.map(a => a.department)));

    const filteredAssignments = assignments.filter(assignment => {
        const matchesSearch = (assignment.employeeName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (assignment.employeeId ?? '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchesDept = departmentFilter === 'all' || assignment.department === departmentFilter;
        const matchesStatus = statusFilter === 'all' || assignment.status === statusFilter;
        return matchesSearch && matchesDept && matchesStatus;
    });

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'Active': return 'bg-green-50 text-green-700';
            case 'Pending': return 'bg-yellow-50 text-yellow-700';
            case 'Expired': return 'bg-red-50 text-red-700';
            default: return 'bg-gray-500/20 text-gray-600';
        }
    };

    const getShiftColor = (code: string) => {
        switch (code) {
            case 'DAY': return 'bg-blue-50 text-blue-700';
            case 'MOR': return 'bg-yellow-50 text-yellow-700';
            case 'EVE': return 'bg-purple-50 text-purple-700';
            case 'NGT': return 'bg-indigo-50 text-indigo-700';
            default: return 'bg-gray-500/20 text-gray-600';
        }
    };

    return (
        <div className="p-3 bg-white">
            <div className="w-full space-y-2">
                {isLoading && (<div className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading…</div>)}
                {loadError && !isLoading && (<div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-3">
                            Shift Assignment
                        </h1>
                        <p className="text-gray-600 mt-1">Assign shifts to employees</p>
                    </div>
                    <Button
                        onClick={() => { setShowForm((v) => !v); setEditingId(null); setForm({ ...emptyForm }); setFormError(null); }}
                    >
                        <Plus />
                        New Assignment
                    </Button>
                </div>

                {showForm && (
                    <div className="bg-white rounded-lg border border-gray-200 p-3 space-y-3">
                        <h3 className="text-sm font-semibold text-gray-900">{editingId ? 'Edit Shift Assignment' : 'New Shift Assignment'}</h3>
                        {formError && (<div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</div>)}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <input type="text" placeholder="Employee ID" value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })} className="h-8 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm" />
                            <input type="text" placeholder="Employee Name" value={form.employeeName} onChange={(e) => setForm({ ...form, employeeName: e.target.value })} className="h-8 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm" />
                            <input type="text" placeholder="Department" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="h-8 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm" />
                            <select value={form.shiftCode} onChange={(e) => setForm({ ...form, shiftCode: e.target.value, shiftName: shifts.find((s) => s.code === e.target.value)?.name ?? form.shiftName })} className="h-8 rounded border border-gray-300 px-2 text-sm">
                                <option value="">Select Shift</option>
                              <RecordOptions of="shifts" value={form.shiftCode} by="code" />
                            </select>
                            <input type="text" placeholder="Shift Name" value={form.shiftName} onChange={(e) => setForm({ ...form, shiftName: e.target.value })} className="h-8 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm" />
                            <input type="date" value={form.effectiveFrom} onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })} className="h-8 rounded border border-gray-300 px-2 text-sm" />
                        </div>
                        <div className="flex gap-2">
                            <Button onClick={handleCreate} disabled={saving || !form.employeeId || !form.shiftCode}>
                                {saving ? 'Saving…' : editingId ? 'Save' : 'Create'}
                            </Button>
                            <Button variant="outline" onClick={() => { setShowForm(false); setEditingId(null); setForm({ ...emptyForm }); }}>
                                Cancel
                            </Button>
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Total Assignments</p>
                        <p className="text-xl font-semibold text-gray-900">{assignments.length}</p>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Active</p>
                        <p className="text-xl font-semibold text-gray-900">{assignments.filter(a => a.status === 'Active').length}</p>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Pending</p>
                        <p className="text-xl font-semibold text-gray-900">{assignments.filter(a => a.status === 'Pending').length}</p>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Expired</p>
                        <p className="text-xl font-semibold text-gray-900">{assignments.filter(a => a.status === 'Expired').length}</p>
                    </div>
                </div>

                <div className="bg-white rounded-lg p-3 border border-gray-200 flex flex-wrap gap-2 items-center">
                    <div className="flex-1 min-w-[300px] relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600 w-4 h-4" />
                        <input
                            type="text"
                            placeholder="Search employees..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="h-8 w-full pl-8 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <Filter className="w-4 h-4 text-gray-600" />
                        <select
                            value={departmentFilter}
                            onChange={(e) => setDepartmentFilter(e.target.value)}
                            className="h-8 rounded border border-gray-300 px-2 text-sm"
                        >
                            <option value="all">All Departments</option>
                            {departments.map(dept => (
                                <option key={dept} value={dept}>{dept}</option>
                            ))}
                        </select>
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="h-8 rounded border border-gray-300 px-2 text-sm"
                        >
                            <option value="all">All Status</option>
                            <option value="Active">Active</option>
                            <option value="Pending">Pending</option>
                            <option value="Expired">Expired</option>
                        </select>
                    </div>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                    <DataGrid search={false}>
                        <thead>
                            <tr>
                                <th>Employee</th>
                                <th>Department</th>
                                <th>Shift</th>
                                <th>Effective Period</th>
                                <th>Status</th>
                                <th>Assigned By</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredAssignments.map((assignment) => (
                                <tr key={assignment.id}>
                                    <td>
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-full flex items-center justify-center font-semibold bg-primary-100 text-primary-800">
                                                {(assignment.employeeName ?? '').charAt(0)}
                                            </div>
                                            <div>
                                                <p className="text-gray-900 font-medium">{assignment.employeeName}</p>
                                                <p className="text-xs text-gray-600">{readable(assignment.employeeId)}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="text-gray-700">{assignment.department}</td>
                                    <td>
                                        <div className="flex items-center gap-2">
                                            <span className={`px-2 py-1 rounded text-xs font-medium ${getShiftColor(assignment.shiftCode)}`}>
                                                {assignment.shiftCode}
                                            </span>
                                            <span className="text-gray-700">{assignment.shiftName}</span>
                                        </div>
                                    </td>
                                    <td>
                                        <div className="flex items-center gap-1">
                                            <Calendar className="w-4 h-4 text-gray-500" />
                                            <span className="text-gray-700">
                                                {dateText(assignment.effectiveFrom)}
                                                {assignment.effectiveTo ? ` - ${dateText(assignment.effectiveTo)}` : ' - Ongoing'}
                                            </span>
                                        </div>
                                    </td>
                                    <td>
                                        <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(assignment.status)}`}>
                                            {assignment.status}
                                        </span>
                                    </td>
                                    <td>
                                        <div>
                                            <p className="text-gray-700">{assignment.assignedBy}</p>
                                            <p className="text-xs text-gray-500">{dateText(assignment.assignedDate)}</p>
                                        </div>
                                    </td>
                                    <td>
                                        <div className="flex gap-1">
                                            <Button variant="ghost" size="icon" onClick={() => startEdit(assignment)} title="Edit assignment" className="h-7 w-7">
                                                <Edit />
                                            </Button>
                                            <Button variant="ghost" size="icon" onClick={() => handleDelete(assignment)} className="text-red-700 h-7 w-7">
                                                <Trash2 />
                                            </Button>
                                        </div>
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
