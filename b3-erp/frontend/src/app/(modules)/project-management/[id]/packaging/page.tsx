'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { apiErrorMessage, pmCrates } from '@/services/pm-execution.service';
import {
    Package,
    Weight,
    QrCode,
    CheckCircle2,
    AlertCircle,
    ArrowRight,
    Boxes,
    Search,
    Printer,
    Scaling
} from 'lucide-react';

interface Crate {
    id: string;
    number: string;
    items: number;
    designWeight: number;
    actualWeight?: number;
    status: 'Open' | 'Sealed' | 'Mismatch';
}

export default function PackingDashboard() {
    const params = useParams() as { id?: string };
    const [crates, setCrates] = useState<Crate[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const projectId = String(params?.id ?? '');
    const [busy, setBusy] = useState(false);
    const [editing, setEditing] = useState<{ crate: Crate; items: string; actualWeight: string } | null>(null);

    const load = async () => {
        try {
            setLoading(true);
            const rows = await pmCrates.list(projectId);
            setCrates(rows.map((r) => ({
                id: r.id,
                number: r.number || '',
                items: Number(r.items) || 0,
                designWeight: Number(r.designWeight) || 0,
                actualWeight: r.actualWeight != null ? Number(r.actualWeight) : undefined,
                status: r.status || 'Open',
            })));
            setError(null);
        } catch (e) {
            setError(apiErrorMessage(e, 'Failed to load crates'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { if (projectId) load(); }, [projectId]);

    const act = async (fn: () => Promise<unknown>) => {
        setBusy(true);
        setError(null);
        try {
            await fn();
            await load();
            return true;
        } catch (e) {
            setError(apiErrorMessage(e));
            return false;
        } finally {
            setBusy(false);
        }
    };

    const addCrate = () => {
        const w = window.prompt('Design weight of the new crate (kg)');
        if (w === null) return;
        const weight = Number(w);
        if (!Number.isFinite(weight) || weight <= 0) { setError('Enter a positive design weight.'); return; }
        act(() => pmCrates.create(projectId, weight));
    };

    const saveContents = async () => {
        if (!editing) return;
        const ok = await act(() => pmCrates.update(editing.crate.id, {
            items: Number(editing.items) || 0,
            actualWeight: editing.actualWeight === '' ? null : Number(editing.actualWeight),
        }));
        if (ok) setEditing(null);
    };

    const seal = async () => {
        if (!editing) return;
        const ok = await act(async () => {
            await pmCrates.update(editing.crate.id, {
                items: Number(editing.items) || 0,
                actualWeight: editing.actualWeight === '' ? null : Number(editing.actualWeight),
            });
            await pmCrates.seal(editing.crate.id);
        });
        if (ok) setEditing(null);
    };

    const totalWeight = crates.reduce((n, c) => n + (c.actualWeight ?? c.designWeight), 0);
    const sealed = crates.filter((c) => c.status === 'Sealed').length;

    return (
        <div className="w-full space-y-4 px-3 py-2">
            {error && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-2 rounded-lg">{error}</div>
            )}
            {loading && (
                <div className="bg-slate-50 border border-slate-200 text-slate-500 text-xs font-bold px-4 py-2 rounded-lg">Loading crates…</div>
            )}
            {/* Header */}
            <div className="flex items-center justify-between bg-white p-4 rounded-xl shadow-sm border border-gray-100">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-amber-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-amber-100">
                        <Package className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-xl font-black text-gray-900 leading-none italic uppercase tracking-tighter">Packaging Control</h1>
                        <p className="text-xs text-gray-400 font-bold mt-1 tracking-widest uppercase">Phase 6.4-6.8 | modular Crating & Weight Check</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <button onClick={addCrate} disabled={busy} className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-slate-800 transition-all border-b-2 border-slate-950 flex items-center gap-2 disabled:opacity-50">
                        <Boxes className="w-4 h-4" />
                        Add New Crate
                    </button>
                    <button onClick={() => window.print()} title="Print crate list / labels" className="p-2 hover:bg-slate-100 rounded-lg transition-all border border-gray-200">
                        <Printer className="w-5 h-5 text-slate-400" />
                    </button>
                </div>
            </div>

            {/* Crate Visual Status */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {crates.map(crate => (
                    <div key={crate.id} className={`bg-white rounded-3xl border-2 transition-all p-6 space-y-6 ${crate.status === 'Mismatch' ? 'border-rose-200 shadow-lg shadow-rose-50' : 'border-gray-100 hover:border-indigo-100'
                        }`}>
                        <div className="flex justify-between items-start">
                            <div className="space-y-1">
                                <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Industrial Crate</div>
                                <h3 className="text-xl font-black text-slate-900 italic uppercase tracking-tighter">{crate.number}</h3>
                            </div>
                            <div className={`p-2 rounded-xl ${crate.status === 'Sealed' ? 'bg-emerald-50 text-emerald-600' :
                                crate.status === 'Mismatch' ? 'bg-rose-50 text-rose-600' : 'bg-slate-50 text-slate-400'
                                }`}>
                                <QrCode className="w-6 h-6" />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4 pt-4 border-t border-gray-50">
                            <div>
                                <div className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">Items Packed</div>
                                <div className="text-sm font-black text-slate-900">{crate.items} Units</div>
                            </div>
                            <div>
                                <div className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">Status</div>
                                <div className={`text-[8px] font-black uppercase inline-block px-1.5 py-0.5 rounded ${crate.status === 'Sealed' ? 'bg-emerald-50 text-emerald-600' :
                                    crate.status === 'Mismatch' ? 'bg-rose-50 text-rose-600' : 'bg-slate-50 text-slate-400'
                                    }`}>{crate.status}</div>
                            </div>
                        </div>

                        <div className={`p-4 rounded-2xl space-y-3 ${crate.status === 'Mismatch' ? 'bg-rose-50 border border-rose-100' : 'bg-slate-50'
                            }`}>
                            <div className="flex justify-between items-center text-[10px] font-bold">
                                <span className="text-slate-500 flex items-center gap-1.5"><Weight className="w-3.5 h-3.5" /> Design Weight</span>
                                <span className="text-slate-900">{crate.designWeight} KG</span>
                            </div>
                            <div className="flex justify-between items-center text-[10px] font-bold">
                                <span className="text-slate-500 flex items-center gap-1.5"><Scaling className="w-3.5 h-3.5" /> Actual Weight</span>
                                <span className={crate.status === 'Mismatch' ? 'text-rose-600 font-black underline animate-pulse' : 'text-slate-900'}>
                                    {crate.actualWeight ? `${crate.actualWeight} KG` : 'PENDING'}
                                </span>
                            </div>
                        </div>

                        {crate.status === 'Mismatch' && (
                            <div className="text-[8px] font-bold text-rose-500 italic leading-none">
                                Rule 6.8: Deviation {'>'} 5%. Verify contents against BOQ before sealing.
                            </div>
                        )}

                        <button
                            onClick={() => setEditing({ crate, items: String(crate.items), actualWeight: crate.actualWeight != null ? String(crate.actualWeight) : '' })}
                            disabled={crate.status === 'Sealed'}
                            className="w-full py-3 bg-white border border-gray-200 rounded-xl text-[10px] font-black uppercase tracking-widest text-slate-600 hover:bg-slate-900 hover:text-white transition-all disabled:opacity-50"
                        >
                            {crate.status === 'Sealed' ? 'Sealed' : 'Manage Contents'}
                        </button>
                    </div>
                ))}
                {!loading && crates.length === 0 && (
                    <div className="md:col-span-3 bg-white rounded-3xl border-2 border-gray-100 p-10 text-center text-xs font-bold text-slate-400">
                        No crates found.
                    </div>
                )}
            </div>

            {/* Packaging Progress Analytics */}
            <div className="bg-slate-900 rounded-3xl p-8 text-white relative overflow-hidden">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-8 relative z-10">
                    <div className="space-y-2">
                        <h2 className="text-2xl font-black uppercase italic tracking-tighter leading-none">Project Dispatch Readiness</h2>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">{sealed} of {crates.length} crates sealed</p>
                    </div>
                    <div className="flex gap-12">
                        <div>
                            <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Total Weight</div>
                            <div className="text-2xl font-black italic">{totalWeight.toLocaleString()} <span className="text-xs">KG</span></div>
                        </div>
                        <div>
                            <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Total Crates</div>
                            <div className="text-2xl font-black italic">{crates.length} <span className="text-xs">Units</span></div>
                        </div>
                    </div>
                </div>
                <div className="absolute top-0 right-0 p-8 opacity-5">
                    <Package className="w-32 h-32" />
                </div>
            </div>
            {editing && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
                    <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3">
                        <h2 className="text-sm font-black text-slate-900 uppercase">Crate {editing.crate.number}</h2>
                        {error && <p className="text-xs text-rose-600 font-bold">{error}</p>}
                        <label className="block text-xs font-bold text-slate-600">Items packed
                            <input type="number" min="0" value={editing.items} onChange={(e) => setEditing({ ...editing, items: e.target.value })} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2" />
                        </label>
                        <label className="block text-xs font-bold text-slate-600">Actual weight (kg) · design {editing.crate.designWeight} kg
                            <input type="number" min="0" step="0.1" value={editing.actualWeight} onChange={(e) => setEditing({ ...editing, actualWeight: e.target.value })} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2" />
                        </label>
                        <div className="flex justify-end gap-2">
                            <button onClick={() => setEditing(null)} className="px-3 py-2 border border-gray-200 rounded-lg text-xs font-bold">Cancel</button>
                            <button onClick={saveContents} disabled={busy} className="px-3 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold disabled:opacity-50">Save</button>
                            <button onClick={seal} disabled={busy} className="px-3 py-2 bg-emerald-600 text-white rounded-lg text-xs font-bold disabled:opacity-50">Save & Seal</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
