'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { projectManagementService } from '@/services/ProjectManagementService';
import { apiErrorMessage, pmProduction, type ProductionLogRow } from '@/services/pm-execution.service';

const OPERATIONS = [
    { value: 'laser', label: 'Laser Cutting' },
    { value: 'etching', label: 'Logo Etching' },
    { value: 'bending', label: 'Bending' },
    { value: 'welding', label: 'Welding' },
    { value: 'powder_coating', label: 'Powder Coating' },
    { value: 'assembly', label: 'Assembly' },
];
import { Zap, BarChart3 } from 'lucide-react';

interface MachineStatus {
    id: string;
    name: string;
    type: string;
    status: 'Running' | 'Idle' | 'Maintenance' | 'Offline';
    oee: number;
    currentJob: string;
}

export default function FactoryDashboard() {
    const params = useParams() as { id?: string };
    const [machines, setMachines] = useState<MachineStatus[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const projectId = String(params?.id ?? '');
    const [logs, setLogs] = useState<ProductionLogRow[]>([]);
    const [logForm, setLogForm] = useState<{ machineId: string; operationType: string; yieldCount: string; rejectCount: string; idleReason: string } | null>(null);
    const [saving, setSaving] = useState(false);
    const [oeeFor, setOeeFor] = useState<{ machine: string; value: { availability: number; performance: number; quality: number; oee: number } } | null>(null);

    const loadLogs = () => pmProduction.logs(projectId).then(setLogs).catch(() => setLogs([]));
    useEffect(() => { if (projectId) loadLogs(); }, [projectId]);

    const openLog = (machineId = '') => setLogForm({ machineId, operationType: 'laser', yieldCount: '0', rejectCount: '0', idleReason: '' });

    const saveLog = async () => {
        if (!logForm) return;
        setSaving(true);
        setError(null);
        try {
            await pmProduction.log({
                projectId,
                operationType: logForm.operationType,
                machineId: logForm.machineId || undefined,
                yieldCount: Number(logForm.yieldCount) || 0,
                rejectCount: Number(logForm.rejectCount) || 0,
                idleReason: logForm.idleReason || undefined,
            });
            setLogForm(null);
            await loadLogs();
        } catch (e) {
            setError(apiErrorMessage(e, 'Could not log the operation'));
        } finally {
            setSaving(false);
        }
    };

    const showOee = async (machine: MachineStatus) => {
        try {
            setOeeFor({ machine: machine.name, value: await pmProduction.oee(machine.id) });
        } catch (e) {
            setError(apiErrorMessage(e, 'Could not compute OEE'));
        }
    };

    const machineName = (mid?: string | null) => machines.find((m) => m.id === mid)?.name ?? mid ?? '-';
    const plantOee = machines.length ? machines.reduce((n, m) => n + (Number(m.oee) || 0), 0) / (machines.length || 1) : 0;

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                setLoading(true);
                const rows = await projectManagementService.listMachineStatus();
                if (!active) return;
                if (rows && rows.length > 0) {
                    setMachines(rows.map((r) => ({
                        id: r.id,
                        name: r.name || '',
                        type: r.type || '',
                        status: (r.status as MachineStatus['status']) || 'Idle',
                        oee: r.oee ?? 0,
                        currentJob: r.currentJob || '',
                    })));
                }
                setError(null);
            } catch (e) {
                if (active) setError('Failed to load machines');
            } finally {
                if (active) setLoading(false);
            }
        })();
        return () => { active = false; };
    }, [params?.id]);

    return (
        <div className="p-3 space-y-2">
            {error && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold px-3 py-2 rounded-lg">{error}</div>
            )}
            {loading && (
                <div className="bg-slate-50 border border-slate-200 text-slate-500 text-xs font-semibold px-3 py-2 rounded-lg">Loading machines…</div>
            )}
            {/* Header */}
            <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-gray-100">
                <div className="flex items-center gap-3">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 leading-none">Factory Floor Control</h1>
                        <p className="text-xs text-gray-400 font-semibold mt-1">Phase 5.5-5.10 | Real-Time OEE & Operations</p>
                    </div>
                </div>
                <div className="flex gap-3">
                    <div className="text-right">
                        <div className="text-xs font-semibold text-emerald-600">Global Plant OEE</div>
                        <div className="text-xl font-semibold text-slate-900 leading-none">{plantOee.toFixed(1)}%</div>
                    </div>
                    <div className="h-8 w-px bg-gray-100"></div>
                    <button onClick={() => openLog()} className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-indigo-700 border-b-2 border-indigo-800">
                        Production Log
                    </button>
                </div>
            </div>

            {/* Machine Status Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {machines.map(machine => (
                    <div key={machine.id} className="bg-white rounded-lg border border-gray-100 overflow-hidden group">
                        <div className="p-3 space-y-2">
                            <div className="flex justify-between items-start">
                                <div className="space-y-1">
                                    <div className="text-xs font-semibold text-slate-400 capitalize">{machine.type}</div>
                                    <h3 className="text-sm font-semibold text-slate-900">{machine.name}</h3>
                                </div>
                                <div className={`flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs font-semibold uppercase border ${machine.status === 'Running' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-slate-50 text-slate-700 border-slate-100'
                                    }`}>
                                    <div className={`w-1.5 h-1.5 rounded-full ${machine.status === 'Running' ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`}></div>
                                    {machine.status}
                                </div>
                            </div>

                            <div className="flex items-center gap-3">
                                <div className="relative w-20 h-20">
                                    <svg className="w-full h-full -rotate-90">
                                        <circle cx="40" cy="40" r="34" stroke="currentColor" strokeWidth="6" fill="transparent" className="text-slate-100" />
                                        <circle cx="40" cy="40" r="34" stroke="currentColor" strokeWidth="6" fill="transparent" className="text-indigo-600" strokeDasharray={2 * Math.PI * 34} strokeDashoffset={2 * Math.PI * 34 * (1 - machine.oee / 100)} />
                                    </svg>
                                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                                        <span className="text-xs font-semibold text-indigo-600 leading-none">{machine.oee}%</span>
                                        <span className="text-xs font-semibold text-slate-400">OEE</span>
                                    </div>
                                </div>
                                <div className="space-y-2 flex-1">
                                    <div className="space-y-1">
                                        <div className="text-xs font-semibold text-slate-400">Active Job</div>
                                        <div className="text-xs font-semibold text-slate-800 line-clamp-1">{machine.currentJob}</div>
                                    </div>
                                    <div className="flex gap-2">
                                        <button onClick={() => showOee(machine)} title="OEE (last 7 days)" className="flex-1 py-1.5 bg-slate-50 rounded-lg text-slate-400 hover:text-indigo-600"><BarChart3 className="w-3.5 h-3.5 mx-auto" /></button>
                                        <button onClick={() => openLog(machine.id)} title="Log an operation on this machine" className="flex-1 py-1.5 bg-slate-50 rounded-lg text-slate-400 hover:text-amber-500"><Zap className="w-3.5 h-3.5 mx-auto" /></button>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="bg-slate-50 p-3 border-t border-gray-100 flex items-center justify-between">
                            <div className="flex -space-x-2">
                                {[1, 2].map(i => (
                                    <div key={i} className="w-6 h-6 rounded-full border-2 border-white bg-slate-200 flex items-center justify-center text-xs font-semibold text-slate-500">OP</div>
                                ))}
                            </div>
                            <span className="text-xs font-semibold text-slate-400">2 Operators Assigned</span>
                        </div>
                    </div>
                ))}
                {!loading && machines.length === 0 && (
                    <div className="md:col-span-3 bg-white rounded-lg border border-gray-100 p-3 text-center text-xs font-semibold text-slate-400">
                        No machines found.
                    </div>
                )}
            </div>

            {/* Production Log Stream */}
            <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
                <div className="p-3 border-b border-gray-50 flex items-center justify-between">
                    <h2 className="text-base font-semibold text-slate-500">Real-Time Yield Stream</h2>
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-500 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-100 italic">{logs.length} entries</span>
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <DataGrid>
                        <thead>
                            <tr className="bg-slate-50/50">
                                <th>Time</th>
                                <th>Machine</th>
                                <th>Operation</th>
                                <th className="text-center">Yield</th>
                                <th className="text-center">Reject</th>
                                <th className="text-right">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {logs.map((log) => {
                                const op = OPERATIONS.find((o) => o.value === log.operationType)?.label ?? log.operationType;
                                const ok = !log.idleReason;
                                return (
                                <tr key={log.id} className="group">
                                    <td className="font-semibold text-slate-400">{new Date(log.startTime || log.createdAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                                    <td className="font-semibold text-slate-900">{machineName(log.machineId)}</td>
                                    <td className="font-semibold text-indigo-600">{op}</td>
                                    <td className="text-center font-semibold text-emerald-600 italic">+{log.yieldCount}</td>
                                    <td className="text-center font-semibold text-rose-600 italic">{log.rejectCount}</td>
                                    <td className="text-right">
                                        <span className={`text-xs font-semibold uppercase px-2 py-0.5 rounded border ${ok ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-rose-50 text-rose-600 border-rose-100'}`}>
                                            {ok ? 'Logged' : `Idle: ${log.idleReason}`}
                                        </span>
                                    </td>
                                </tr>
                                );
                            })}
                            {logs.length === 0 && (
                                <tr><td colSpan={6} className="text-center font-semibold text-slate-400">No operations logged for this project yet.</td></tr>
                            )}
                        </tbody>
                    </DataGrid>
                </div>
            </div>
            {oeeFor && (
                <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3" onClick={() => setOeeFor(null)}>
                    <div className="bg-white rounded-lg w-full max-w-sm p-3 space-y-2" onClick={(e) => e.stopPropagation()}>
                        <h2 className="text-base font-semibold text-slate-900 capitalize">{oeeFor.machine}: OEE (7 days)</h2>
                        {(['availability', 'performance', 'quality', 'oee'] as const).map((k) => (
                            <div key={k} className="flex justify-between text-xs font-semibold"><span className="text-slate-500 capitalize">{k}</span><span>{oeeFor.value?.[k] == null ? 'Not recorded' : `${Number(oeeFor.value[k]).toFixed(1)}%`}</span></div>
                        ))}
                        <button onClick={() => setOeeFor(null)} className="w-full py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold">Close</button>
                    </div>
                </div>
            )}
            {logForm && (
                <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
                    <div className="bg-white rounded-lg w-full max-w-md p-3 space-y-3">
                        <h2 className="text-base font-semibold text-slate-900">Log Production Operation</h2>
                        {error && <p className="text-xs text-rose-600 font-semibold">{error}</p>}
                        <div className="grid grid-cols-2 gap-3 text-xs font-semibold text-slate-600">
                            <label>Operation
                                <select value={logForm.operationType} onChange={(e) => setLogForm({ ...logForm, operationType: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm">
                                    {OPERATIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                                </select>
                            </label>
                            <label>Machine
                                <select value={logForm.machineId} onChange={(e) => setLogForm({ ...logForm, machineId: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm">
                                    <option value="">-</option>
                                    {machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                                </select>
                            </label>
                            <label>Good qty
                                <input type="number" min="0" value={logForm.yieldCount} onChange={(e) => setLogForm({ ...logForm, yieldCount: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
                            </label>
                            <label>Rejects
                                <input type="number" min="0" value={logForm.rejectCount} onChange={(e) => setLogForm({ ...logForm, rejectCount: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
                            </label>
                            <label className="col-span-2">Idle / stoppage reason (optional)
                                <input value={logForm.idleReason} onChange={(e) => setLogForm({ ...logForm, idleReason: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
                            </label>
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button variant="outline" size="sm" onClick={() => setLogForm(null)}>Cancel</Button>
                            <Button size="sm" onClick={saveLog} disabled={saving}>Log</Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
