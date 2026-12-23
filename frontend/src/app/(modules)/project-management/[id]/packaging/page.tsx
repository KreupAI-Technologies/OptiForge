'use client';

import { Button } from '@/components/ui/button';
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
        <div className="p-3 space-y-2">
            {error && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold px-3 py-2 rounded-lg">{error}</div>
            )}
            {loading && (
                <div className="bg-slate-50 border border-slate-200 text-slate-500 text-xs font-semibold px-3 py-2 rounded-lg">Loading crates…</div>
            )}
            {/* Header */}
            <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-gray-100">
                <div className="flex items-center gap-3">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 leading-none italic">Packaging Control</h1>
                        <p className="text-xs text-gray-400 font-semibold mt-1">Phase 6.4-6.8 | modular Crating & Weight Check</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <button onClick={addCrate} disabled={busy} className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-800 border-b-2 border-slate-950 flex items-center gap-2 disabled:opacity-50">
                        <Boxes className="w-4 h-4" />
                        Add New Crate
                    </button>
                    <Button variant="ghost" size="icon" onClick={() => window.print()} title="Print crate list / labels">
                        <Printer />
                    </Button>
                </div>
            </div>

            {/* Crate Visual Status */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {crates.map(crate => (
                    <div key={crate.id} className={`bg-white rounded-lg border-2 p-3 space-y-2 ${crate.status === 'Mismatch' ? 'border-rose-200' : 'border-gray-100 hover:border-indigo-100'
                        }`}>
                        <div className="flex justify-between items-start">
                            <div className="space-y-1">
                                <div className="text-xs font-semibold text-slate-400">Industrial Crate</div>
                                <h3 className="text-sm font-semibold text-slate-900 italic capitalize">{crate.number}</h3>
                            </div>
                            <div className={`p-2 rounded-lg ${crate.status === 'Sealed' ? 'bg-emerald-50 text-emerald-600' :
                                crate.status === 'Mismatch' ? 'bg-rose-50 text-rose-600' : 'bg-slate-50 text-slate-400'
                                }`}>
                                <QrCode className="w-4 h-4" />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-3 border-t border-gray-50">
                            <div>
                                <div className="text-xs font-semibold text-slate-400 mb-1">Items Packed</div>
                                <div className="text-sm font-semibold text-slate-900">{crate.items} Units</div>
                            </div>
                            <div>
                                <div className="text-xs font-semibold text-slate-400 mb-1">Status</div>
                                <div className={`text-xs font-semibold uppercase inline-block px-1.5 py-0.5 rounded ${crate.status === 'Sealed' ? 'bg-emerald-50 text-emerald-600' :
                                    crate.status === 'Mismatch' ? 'bg-rose-50 text-rose-600' : 'bg-slate-50 text-slate-400'
                                    }`}>{crate.status}</div>
                            </div>
                        </div>

                        <div className={`p-3 rounded-lg space-y-2 ${crate.status === 'Mismatch' ? 'bg-rose-50 border border-rose-100' : 'bg-slate-50'
                            }`}>
                            <div className="flex justify-between items-center text-xs font-semibold">
                                <span className="text-slate-500 flex items-center gap-1.5"><Weight className="w-3.5 h-3.5" /> Design Weight</span>
                                <span className="text-slate-900">{crate.designWeight} KG</span>
                            </div>
                            <div className="flex justify-between items-center text-xs font-semibold">
                                <span className="text-slate-500 flex items-center gap-1.5"><Scaling className="w-3.5 h-3.5" /> Actual Weight</span>
                                <span className={crate.status === 'Mismatch' ? 'text-rose-600 font-semibold underline animate-pulse' : 'text-slate-900'}>
                                    {crate.actualWeight ? `${crate.actualWeight} KG` : 'PENDING'}
                                </span>
                            </div>
                        </div>

                        {crate.status === 'Mismatch' && (
                            <div className="text-xs font-semibold text-rose-500 italic leading-none">
                                Rule 6.8: Deviation {'>'} 5%. Verify contents against BOQ before sealing.
                            </div>
                        )}

                        <button
                            onClick={() => setEditing({ crate, items: String(crate.items), actualWeight: crate.actualWeight != null ? String(crate.actualWeight) : '' })}
                            disabled={crate.status === 'Sealed'}
                            className="w-full py-3 bg-white border border-gray-200 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-900 hover:text-white disabled:opacity-50 capitalize"
                        >
                            {crate.status === 'Sealed' ? 'Sealed' : 'Manage Contents'}
                        </button>
                    </div>
                ))}
                {!loading && crates.length === 0 && (
                    <div className="md:col-span-3 bg-white rounded-lg border-2 border-gray-100 p-3 text-center text-xs font-semibold text-slate-400">
                        No crates found.
                    </div>
                )}
            </div>

            {/* Packaging Progress Analytics */}
            <div className="bg-slate-900 rounded-lg p-3 text-white relative overflow-hidden">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 relative z-10">
                    <div className="space-y-2">
                        <h2 className="text-base font-semibold italic leading-none">Project Dispatch Readiness</h2>
                        <p className="text-xs text-slate-400 font-semibold capitalize">{sealed} of {crates.length} crates sealed</p>
                    </div>
                    <div className="flex gap-3">
                        <div>
                            <div className="text-xs font-semibold text-slate-500">Total Weight</div>
                            <div className="text-xl font-semibold italic">{totalWeight.toLocaleString()} <span className="text-xs">KG</span></div>
                        </div>
                        <div>
                            <div className="text-xs font-semibold text-slate-500">Total Crates</div>
                            <div className="text-xl font-semibold italic">{crates.length} <span className="text-xs">Units</span></div>
                        </div>
                    </div>
                </div>
                <div className="absolute top-0 right-0 p-3 opacity-5">
                    <Package className="w-5 h-5" />
                </div>
            </div>
            {editing && (
                <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
                    <div className="bg-white rounded-lg w-full max-w-sm p-3 space-y-3">
                        <h2 className="text-base font-semibold text-slate-900 capitalize">Crate {editing.crate.number}</h2>
                        {error && <p className="text-xs text-rose-600 font-semibold">{error}</p>}
                        <label className="block text-xs font-semibold text-slate-600">Items packed
                            <input type="number" min="0" value={editing.items} onChange={(e) => setEditing({ ...editing, items: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
                        </label>
                        <label className="block text-xs font-semibold text-slate-600">Actual weight (kg) · design {editing.crate.designWeight} kg
                            <input type="number" min="0" step="0.1" value={editing.actualWeight} onChange={(e) => setEditing({ ...editing, actualWeight: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
                        </label>
                        <div className="flex justify-end gap-2">
                            <Button variant="outline" size="sm" onClick={() => setEditing(null)}>Cancel</Button>
                            <Button variant="outline" size="sm" onClick={saveContents} disabled={busy}>Save</Button>
                            <Button size="sm" onClick={seal} disabled={busy}>Save & Seal</Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
