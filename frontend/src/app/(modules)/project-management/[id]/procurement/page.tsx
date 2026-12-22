'use client';

import { dateText } from '@/lib/date-text';
import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { projectManagementService } from '@/services/ProjectManagementService';
import { useAuth } from '@/context/AuthContext';
import {
    apiErrorMessage,
    pmRequisitions,
    requisitionCandidates,
    type ProjectRequisition,
    type RequisitionCandidate,
} from '@/services/pm-execution.service';
import {
    ShoppingBag,
    Truck,
    Clock,
    CheckCircle2,
    AlertCircle,
    ArrowRight,
    Search,
    Filter,
    FileText,
    Boxes
} from 'lucide-react';

interface MaterialStatus {
    id: string;
    name: string;
    totalQty: number;
    reserved: number;
    ordered: number;
    received: number;
    status: 'Ready' | 'Procuring' | 'Delayed' | 'Stock Gap';
}

export default function ProcurementDashboard() {
    const params = useParams() as { id?: string };
    const [materials, setMaterials] = useState<MaterialStatus[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const { user } = useAuth();
    const projectId = String(params?.id ?? '');
    const [prs, setPrs] = useState<ProjectRequisition[]>([]);
    const [candidates, setCandidates] = useState<Array<RequisitionCandidate & { selected: boolean; unitPrice: string; qty: string }> | null>(null);
    const [prForm, setPrForm] = useState({ requiredByDate: '', priority: 'Medium' as 'Low' | 'Medium' | 'High' | 'Urgent', purpose: '' });
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);

    const loadPrs = () => pmRequisitions.listForProject(projectId).then(setPrs).catch(() => setPrs([]));
    useEffect(() => { if (projectId) loadPrs(); }, [projectId]);

    const openPr = async () => {
        setError(null);
        try {
            const rows = await requisitionCandidates(projectId);
            if (!rows.length) {
                setError('Nothing to requisition: add BOM lines for this project first (Technical > BOM).');
                return;
            }
            setCandidates(rows.map((r) => ({ ...r, selected: r.quantity > 0, qty: String(r.quantity), unitPrice: '0' })));
            const due = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
            setPrForm({ requiredByDate: due, priority: 'Medium', purpose: `Materials for project ${projectId}` });
        } catch (e) {
            setError(apiErrorMessage(e, 'Could not load BOM lines'));
        }
    };

    const submitPr = async () => {
        if (!candidates) return;
        const lines = candidates.filter((c) => c.selected && Number(c.qty) > 0);
        if (!lines.length) { setError('Select at least one line with a quantity.'); return; }
        if (!user) { setError('Sign in again to raise a requisition.'); return; }
        setBusy(true);
        setError(null);
        try {
            const pr = await pmRequisitions.create({
                projectId,
                requesterId: user.id,
                requesterName: user.fullName || user.username,
                requiredByDate: prForm.requiredByDate,
                priority: prForm.priority,
                purpose: prForm.purpose || `Materials for project ${projectId}`,
                lines: lines.map((c) => ({ itemId: c.itemId, itemCode: c.itemCode, itemName: c.itemName, uom: c.uom, quantity: Number(c.qty), unitPrice: Number(c.unitPrice) || 0 })),
            });
            await pmRequisitions.submit(pr.id);
            setNotice(`Purchase requisition ${pr.prNumber} raised and submitted for approval in Procurement.`);
            setCandidates(null);
            await loadPrs();
        } catch (e) {
            setError(apiErrorMessage(e, 'Could not create the requisition'));
        } finally {
            setBusy(false);
        }
    };

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                setLoading(true);
                const rows = await projectManagementService.listMaterialStatus();
                if (!active) return;
                if (rows && rows.length > 0) {
                    setMaterials(rows.map((r) => ({
                        id: r.id,
                        name: r.name || '',
                        totalQty: r.totalQty ?? 0,
                        reserved: r.reserved ?? 0,
                        ordered: r.ordered ?? 0,
                        received: r.received ?? 0,
                        status: (r.status as MaterialStatus['status']) || 'Procuring',
                    })));
                }
                setError(null);
            } catch (e) {
                if (active) setError('Failed to load materials');
            } finally {
                if (active) setLoading(false);
            }
        })();
        return () => { active = false; };
    }, [params?.id]);

    return (
        <div className="w-full space-y-4 px-3 py-2">
            {error && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-2 rounded-lg">{error}</div>
            )}
            {loading && (
                <div className="bg-slate-50 border border-slate-200 text-slate-500 text-xs font-bold px-4 py-2 rounded-lg">Loading materials…</div>
            )}
            {notice && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold px-4 py-2 rounded-lg">{notice}</div>
            )}
            {/* Header */}
            <div className="flex items-center justify-between bg-white p-4 rounded-xl shadow-sm border border-gray-100">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-amber-500 rounded-xl flex items-center justify-center text-white shadow-lg shadow-amber-100">
                        <ShoppingBag className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-xl font-black text-gray-900 leading-none">Procurement Dashboard</h1>
                        <p className="text-xs text-gray-400 font-bold mt-1 tracking-widest uppercase">Phase 4.2-4.11 | Material Lifecycle</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <button onClick={openPr} className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-slate-800 transition-all border-b-2 border-slate-950 flex items-center gap-2">
                        <FileText className="w-4 h-4" />
                        Generate PR
                    </button>
                </div>
            </div>

            {/* Procurement Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                    <div className="flex justify-between items-center mb-4">
                        <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Stock Commitment</div>
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    </div>
                    <div className="space-y-2">
                        <div className="flex justify-between text-xs font-bold">
                            <span className="text-gray-500">Reserved Items</span>
                            <span className="text-gray-900">{materials.reduce((n, m) => n + (Number(m.reserved) || 0), 0)} / {materials.reduce((n, m) => n + (Number(m.totalQty) || 0), 0)}</span>
                        </div>
                        <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                            <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.min(100, (materials.reduce((n, m) => n + (Number(m.reserved) || 0), 0) / Math.max(1, materials.reduce((n, m) => n + (Number(m.totalQty) || 0), 0))) * 100)}%` }}></div>
                        </div>
                    </div>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                    <div className="flex justify-between items-center mb-4">
                        <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Supply Pipeline</div>
                        <Truck className="w-4 h-4 text-amber-500" />
                    </div>
                    <div className="space-y-2">
                        <div className="flex justify-between text-xs font-bold">
                            <span className="text-gray-500">Requisitions (open)</span>
                            <span className="text-gray-900">{prs.filter((p) => !['Cancelled', 'Rejected', 'Fully Ordered'].includes(p.status)).length} Open PRs</span>
                        </div>
                        <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                            <div className="h-full bg-amber-500 rounded-full" style={{ width: `${Math.min(100, (materials.reduce((n, m) => n + (Number(m.ordered) || 0), 0) / Math.max(1, materials.reduce((n, m) => n + (Number(m.totalQty) || 0), 0))) * 100)}%` }}></div>
                        </div>
                    </div>
                </div>
                <div className="bg-slate-900 p-4 rounded-2xl text-white">
                    <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Requisitioned Value</div>
                    <div className="text-2xl font-black italic">₹{prs.reduce((n, p) => n + (Number(p.totalAmount) || 0), 0).toLocaleString()}</div>
                    <div className="text-[10px] text-slate-500 font-bold mt-1 tracking-widest uppercase">{prs.length} requisition(s) for this project</div>
                </div>
            </div>

            {/* Material Readiness Table */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-4 border-b border-gray-50 flex items-center justify-between">
                    <h2 className="text-xs font-black uppercase tracking-[0.2em] text-slate-500 flex items-center gap-2">
                        <Boxes className="w-4 h-4" /> Material Readiness Matrix
                    </h2>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="bg-slate-50/50 border-b border-gray-100">
                                <th className="p-4 text-[10px] font-black uppercase text-slate-500 tracking-widest">Item Description</th>
                                <th className="p-4 text-[10px] font-black uppercase text-slate-500 tracking-widest">Inventory Reservation</th>
                                <th className="p-4 text-[10px] font-black uppercase text-slate-500 tracking-widest">PO Status</th>
                                <th className="p-4 text-[10px] font-black uppercase text-slate-500 tracking-widest">GRN / In-Store</th>
                                <th className="p-4 text-[10px] font-black uppercase text-slate-500 tracking-widest text-right">Progress</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {materials.map(mat => (
                                <tr key={mat.id} className="hover:bg-slate-50/50 transition-colors">
                                    <td className="p-4">
                                        <div className="text-xs font-bold text-gray-900">{mat.name}</div>
                                        <div className="text-[10px] text-gray-400 font-bold mt-0.5">Total Req: {mat.totalQty} Units</div>
                                    </td>
                                    <td className="p-4">
                                        <div className="flex items-center gap-2">
                                            <div className={`w-2 h-2 rounded-full ${mat.reserved >= mat.totalQty ? 'bg-emerald-500' : 'bg-amber-500'}`}></div>
                                            <span className="text-xs font-bold text-gray-600">{mat.reserved} Reserved</span>
                                        </div>
                                    </td>
                                    <td className="p-4">
                                        <div className="flex items-center gap-2">
                                            <Truck className="w-3.5 h-3.5 text-slate-400" />
                                            <span className="text-xs font-bold text-gray-600">{mat.ordered} Ordered</span>
                                        </div>
                                    </td>
                                    <td className="p-4">
                                        <div className="flex items-center gap-2">
                                            <CheckCircle2 className={`w-3.5 h-3.5 ${mat.received >= mat.totalQty ? 'text-emerald-500' : 'text-slate-300'}`} />
                                            <span className="text-xs font-bold text-gray-600">{mat.received} Received</span>
                                        </div>
                                    </td>
                                    <td className="p-4 text-right">
                                        <div className="flex flex-col items-end gap-1">
                                            <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${mat.status === 'Ready' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
                                                }`}>
                                                {mat.status}
                                            </span>
                                            <div className="w-24 h-1 bg-gray-100 rounded-full overflow-hidden">
                                                <div
                                                    className="h-full bg-slate-900 rounded-full"
                                                    style={{ width: `${mat.totalQty ? Math.min(100, (mat.received / mat.totalQty) * 100) : 0}%` }}
                                                ></div>
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {!loading && materials.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="p-10 text-center text-xs font-bold text-gray-400">No materials found.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
            {/* Project requisitions (procurement module) */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-4 border-b border-gray-50">
                    <h2 className="text-xs font-black uppercase tracking-[0.2em] text-slate-500 flex items-center gap-2"><FileText className="w-4 h-4" /> Purchase Requisitions</h2>
                </div>
                <table className="w-full text-left text-xs">
                    <tbody className="divide-y divide-gray-50">
                        {prs.map((p) => (
                            <tr key={p.id}>
                                <td className="p-3 font-bold"><a href={`/procurement/requisitions/view/${p.id}`} className="text-blue-600 hover:underline">{p.prNumber}</a></td>
                                <td className="p-3">{p.prDate ? dateText(p.prDate) : ''}</td>
                                <td className="p-3">{p.items?.length ?? 0} lines</td>
                                <td className="p-3">{p.priority}</td>
                                <td className="p-3 text-right font-black uppercase">{p.status}</td>
                            </tr>
                        ))}
                        {prs.length === 0 && <tr><td className="p-6 text-center text-gray-400 font-bold">No requisitions raised for this project yet.</td></tr>}
                    </tbody>
                </table>
            </div>

            {candidates && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
                    <div className="bg-white rounded-xl w-full max-w-3xl p-4 space-y-3 max-h-[90vh] overflow-y-auto">
                        <h2 className="text-lg font-black text-gray-900">Generate Purchase Requisition</h2>
                        <p className="text-xs text-gray-500">
                            {candidates[0]?.source === 'shortfall' ? 'Lines are the stock shortfall of the released BOM.' : 'Lines are this project\'s BOM components.'} The requisition is created in Procurement and submitted for approval.
                        </p>
                        {error && <p className="text-xs text-rose-600 font-bold">{error}</p>}
                        <div className="grid grid-cols-3 gap-3 text-xs font-bold text-gray-600">
                            <label>Required by
                                <input type="date" value={prForm.requiredByDate} onChange={(e) => setPrForm({ ...prForm, requiredByDate: e.target.value })} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2" />
                            </label>
                            <label>Priority
                                <select value={prForm.priority} onChange={(e) => setPrForm({ ...prForm, priority: e.target.value as typeof prForm.priority })} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2">
                                    {['Low', 'Medium', 'High', 'Urgent'].map((p) => <option key={p}>{p}</option>)}
                                </select>
                            </label>
                            <label>Purpose
                                <input value={prForm.purpose} onChange={(e) => setPrForm({ ...prForm, purpose: e.target.value })} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2" />
                            </label>
                        </div>
                        <table className="w-full text-xs">
                            <thead><tr className="text-left text-gray-500"><th className="p-2"></th><th className="p-2">Item</th><th className="p-2">Qty</th><th className="p-2">UOM</th><th className="p-2">Est. unit price</th></tr></thead>
                            <tbody>
                                {candidates.map((c, i) => (
                                    <tr key={c.key} className="border-t border-gray-100">
                                        <td className="p-2"><input type="checkbox" checked={c.selected} onChange={(e) => setCandidates(candidates.map((x, j) => (j === i ? { ...x, selected: e.target.checked } : x)))} /></td>
                                        <td className="p-2 font-bold">{c.itemName}<div className="text-[10px] text-gray-400">{c.itemCode}</div></td>
                                        <td className="p-2"><input type="number" min="0" value={c.qty} onChange={(e) => setCandidates(candidates.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} className="w-20 border border-gray-200 rounded px-2 py-1" /></td>
                                        <td className="p-2">{c.uom}</td>
                                        <td className="p-2"><input type="number" min="0" step="0.01" value={c.unitPrice} onChange={(e) => setCandidates(candidates.map((x, j) => (j === i ? { ...x, unitPrice: e.target.value } : x)))} className="w-24 border border-gray-200 rounded px-2 py-1" /></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <div className="flex justify-end gap-2">
                            <button onClick={() => setCandidates(null)} className="px-4 py-2 border border-gray-200 rounded-lg text-sm font-bold">Cancel</button>
                            <button onClick={submitPr} disabled={busy} className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-bold disabled:opacity-50">{busy ? 'Raising…' : 'Raise & Submit PR'}</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
