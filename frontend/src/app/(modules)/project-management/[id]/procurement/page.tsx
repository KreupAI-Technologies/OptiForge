'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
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
import { Truck, CheckCircle2, FileText } from 'lucide-react';
import { currencySign } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';
import { listStart } from '@/lib/option-lists';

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
    const [prForm, setPrForm] = useState({ requiredByDate: '', priority: listStart('projects_procurement_priority') as 'Low' | 'Medium' | 'High' | 'Urgent', purpose: '' });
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
            setPrForm({ requiredByDate: due, priority: listStart('projects_procurement_priority'), purpose: `Materials for project ${projectId}` });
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
        <div className="p-3 space-y-2">
            {error && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold px-3 py-2 rounded-lg">{error}</div>
            )}
            {loading && (
                <div className="bg-slate-50 border border-slate-200 text-slate-500 text-xs font-semibold px-3 py-2 rounded-lg">Loading materials…</div>
            )}
            {notice && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold px-3 py-2 rounded-lg">{notice}</div>
            )}
            {/* Header */}
            <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-gray-100">
                <div className="flex items-center gap-3">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 leading-none">Procurement Dashboard</h1>
                        <p className="text-xs text-gray-400 font-semibold mt-1">Phase 4.2-4.11 | Material Lifecycle</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <button onClick={openPr} className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-800 border-b-2 border-slate-950 flex items-center gap-2">
                        <FileText className="w-4 h-4" />
                        Generate PR
                    </button>
                </div>
            </div>

            {/* Procurement Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <div className="bg-white p-3 rounded-lg border border-gray-100">
                    <div className="flex justify-between items-center mb-2">
                        <div className="text-xs font-semibold text-gray-400">Stock Commitment</div>
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    </div>
                    <div className="space-y-2">
                        <div className="flex justify-between text-xs font-semibold">
                            <span className="text-gray-500">Reserved Items</span>
                            <span className="text-gray-900">{materials.reduce((n, m) => n + (Number(m.reserved) || 0), 0)} / {materials.reduce((n, m) => n + (Number(m.totalQty) || 0), 0)}</span>
                        </div>
                        <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                            <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.min(100, (materials.reduce((n, m) => n + (Number(m.reserved) || 0), 0) / Math.max(1, materials.reduce((n, m) => n + (Number(m.totalQty) || 0), 0))) * 100)}%` }}></div>
                        </div>
                    </div>
                </div>
                <div className="bg-white p-3 rounded-lg border border-gray-100">
                    <div className="flex justify-between items-center mb-2">
                        <div className="text-xs font-semibold text-gray-400">Supply Pipeline</div>
                        <Truck className="w-4 h-4 text-amber-500" />
                    </div>
                    <div className="space-y-2">
                        <div className="flex justify-between text-xs font-semibold">
                            <span className="text-gray-500">Requisitions (open)</span>
                            <span className="text-gray-900">{prs.filter((p) => !['Cancelled', 'Rejected', 'Fully Ordered'].includes(p.status)).length} Open PRs</span>
                        </div>
                        <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                            <div className="h-full bg-amber-500 rounded-full" style={{ width: `${Math.min(100, (materials.reduce((n, m) => n + (Number(m.ordered) || 0), 0) / Math.max(1, materials.reduce((n, m) => n + (Number(m.totalQty) || 0), 0))) * 100)}%` }}></div>
                        </div>
                    </div>
                </div>
                <div className="p-3 rounded-lg border border-gray-200 bg-white">
                    <div className="text-xs font-semibold text-slate-400 mb-2">Requisitioned Value</div>
                    <div className="text-xl font-semibold italic">{currencySign()}{prs.reduce((n, p) => n + (Number(p.totalAmount) || 0), 0).toLocaleString()}</div>
                    <div className="text-xs text-slate-500 font-semibold mt-1 capitalize">{prs.length} requisition(s) for this project</div>
                </div>
            </div>

            {/* Material Readiness Table */}
            <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
                <div className="p-3 border-b border-gray-50 flex items-center justify-between">
                    <h2 className="text-base font-semibold text-slate-500 flex items-center gap-2 capitalize">
                         Material Readiness Matrix
                    </h2>
                </div>
                <div className="overflow-x-auto">
                    <DataGrid>
                        <thead>
                            <tr className="bg-slate-50/50">
                                <th>Item Description</th>
                                <th>Inventory Reservation</th>
                                <th>PO Status</th>
                                <th>GRN / In-Store</th>
                                <th className="text-right">Progress</th>
                            </tr>
                        </thead>
                        <tbody>
                            {materials.map(mat => (
                                <tr key={mat.id}>
                                    <td>
                                        <div className="text-xs font-semibold text-gray-900">{mat.name}</div>
                                        <div className="text-xs text-gray-400 font-semibold mt-0.5">Total Req: {mat.totalQty} Units</div>
                                    </td>
                                    <td>
                                        <div className="flex items-center gap-2">
                                            <div className={`w-2 h-2 rounded-full ${mat.reserved >= mat.totalQty ? 'bg-emerald-500' : 'bg-amber-500'}`}></div>
                                            <span className="text-xs font-semibold text-gray-600">{mat.reserved} Reserved</span>
                                        </div>
                                    </td>
                                    <td>
                                        <div className="flex items-center gap-2">
                                            <Truck className="w-3.5 h-3.5 text-slate-400" />
                                            <span className="text-xs font-semibold text-gray-600">{mat.ordered} Ordered</span>
                                        </div>
                                    </td>
                                    <td>
                                        <div className="flex items-center gap-2">
                                            <CheckCircle2 className={`w-3.5 h-3.5 ${mat.received >= mat.totalQty ? 'text-emerald-500' : 'text-slate-300'}`} />
                                            <span className="text-xs font-semibold text-gray-600">{mat.received} Received</span>
                                        </div>
                                    </td>
                                    <td className="text-right">
                                        <div className="flex flex-col items-end gap-1">
                                            <span className={`text-xs font-semibold uppercase px-2 py-0.5 rounded ${mat.status === 'Ready' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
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
                                    <td colSpan={5} className="text-center font-semibold text-gray-400">No materials found.</td>
                                </tr>
                            )}
                        </tbody>
                    </DataGrid>
                </div>
            </div>
            {/* Project requisitions (procurement module) */}
            <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
                <div className="p-3 border-b border-gray-50">
                    <h2 className="text-base font-semibold text-slate-500 flex items-center gap-2 capitalize"> Purchase Requisitions</h2>
                </div>
                <table className="of-table">
                    <tbody>
                        {prs.map((p) => (
                            <tr key={p.id}>
                                <td className="font-semibold"><a href={`/procurement/requisitions/view/${p.id}`} className="text-blue-600 hover:underline">{p.prNumber}</a></td>
                                <td>{p.prDate ? dateText(p.prDate) : ''}</td>
                                <td>{p.items?.length ?? 0} lines</td>
                                <td>{p.priority}</td>
                                <td className="text-right font-semibold">{p.status}</td>
                            </tr>
                        ))}
                        {prs.length === 0 && <tr><td className="text-center text-gray-400 font-semibold">No requisitions raised for this project yet.</td></tr>}
                    </tbody>
                </table>
            </div>

            {candidates && (
                <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
                    <div className="bg-white rounded-lg w-full max-w-3xl p-3 space-y-3 max-h-[90vh] overflow-y-auto">
                        <h2 className="text-base font-semibold text-gray-900">Generate Purchase Requisition</h2>
                        <p className="text-xs text-gray-500">
                            {candidates[0]?.source === 'shortfall' ? 'Lines are the stock shortfall of the released BOM.' : 'Lines are this project\'s BOM components.'} The requisition is created in Procurement and submitted for approval.
                        </p>
                        {error && <p className="text-xs text-rose-600 font-semibold">{error}</p>}
                        <div className="grid grid-cols-3 gap-3 text-xs font-semibold text-gray-600">
                            <label>Required by
                                <input type="date" value={prForm.requiredByDate} onChange={(e) => setPrForm({ ...prForm, requiredByDate: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
                            </label>
                            <label>Priority
                                <ListSelect list="projects_procurement_priority" value={prForm.priority} onChange={(e) => setPrForm({ ...prForm, priority: e.target.value as typeof prForm.priority })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
                            </label>
                            <label>Purpose
                                <input value={prForm.purpose} onChange={(e) => setPrForm({ ...prForm, purpose: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
                            </label>
                        </div>
                        <table className="of-table">
                            <thead><tr className="text-gray-500"><th></th><th>Item</th><th>Qty</th><th>UOM</th><th>Est. unit price</th></tr></thead>
                            <tbody>
                                {candidates.map((c, i) => (
                                    <tr key={c.key} className="border-t">
                                        <td><input type="checkbox" checked={c.selected} onChange={(e) => setCandidates(candidates.map((x, j) => (j === i ? { ...x, selected: e.target.checked } : x)))} /></td>
                                        <td className="font-semibold">{c.itemName}<div className="text-xs text-gray-400">{c.itemCode}</div></td>
                                        <td><input type="number" min="0" value={c.qty} onChange={(e) => setCandidates(candidates.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} className="h-8 w-20 rounded border border-gray-300 px-2 text-sm" /></td>
                                        <td>{c.uom}</td>
                                        <td><input type="number" min="0" step="0.01" value={c.unitPrice} onChange={(e) => setCandidates(candidates.map((x, j) => (j === i ? { ...x, unitPrice: e.target.value } : x)))} className="h-8 w-24 rounded border border-gray-300 px-2 text-sm" /></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <div className="flex justify-end gap-2">
                            <Button variant="outline" onClick={() => setCandidates(null)}>Cancel</Button>
                            <Button variant="outline" onClick={submitPr} disabled={busy}>{busy ? 'Raising…' : 'Raise & Submit PR'}</Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
