'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { apiErrorMessage, pmBom, type BomLine } from '@/services/pm-execution.service';
import {
    Package,
    Layers,
    ChevronRight,
    ChevronDown,
    Plus,
    Trash2,
    RefreshCw,
    Lock,
    Unlock,
    Info,
    AlertCircle,
    CheckCircle2,
    Search
} from 'lucide-react';

interface BOMItem {
    id: string;
    itemId: string;
    name: string;
    sku: string;
    quantity: number;
    uom: string;
    level: number;
    status: string;
    children?: BOMItem[];
}

export default function BOMManagementPage() {
    const { id } = useParams() as { id: string };
    const router = useRouter();
    const [isLocked, setIsLocked] = useState(false);
    const [expandedRows, setExpandedRows] = useState<string[]>([]);
    const [bom, setBom] = useState<BOMItem[]>([]);
    const [lineCount, setLineCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [form, setForm] = useState<{ parentId: string | null; name: string; sku: string; quantity: string; uom: string } | null>(null);

    const load = async () => {
        try {
            setLoading(true);
            const rows: BomLine[] = await pmBom.list(id);
            const byId = new Map<string, BOMItem>();
            rows.forEach((r) => byId.set(r.id, {
                id: r.id,
                itemId: r.itemId || '',
                name: r.name || '',
                sku: r.sku || '',
                quantity: Number(r.quantity) || 0,
                uom: r.uom || '',
                level: r.level ?? 0,
                status: r.status || 'In Stock',
                children: [],
            }));
            const roots: BOMItem[] = [];
            rows.forEach((r) => {
                const node = byId.get(r.id)!;
                if (r.parentId && byId.has(r.parentId)) byId.get(r.parentId)!.children!.push(node);
                else roots.push(node);
            });
            setBom(roots);
            setLineCount(rows.length);
            setIsLocked(rows.length > 0 && rows.every((r) => r.locked));
            setExpandedRows((prev) => (prev.length ? prev : roots.map((r) => r.id)));
            setError(null);
        } catch (e) {
            setError(apiErrorMessage(e, 'Failed to load BOM'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, [id]);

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

    const toggleLock = () => act(() => pmBom.setLocked(id, !isLocked));

    const saveLine = async () => {
        if (!form) return;
        if (!form.name.trim()) { setError('Component name is required.'); return; }
        const ok = await act(() => pmBom.create({
            projectId: id,
            parentId: form.parentId,
            name: (form.name ?? '').trim(),
            sku: form.sku || null,
            quantity: Number(form.quantity) || 1,
            uom: form.uom || 'NOS',
            level: form.parentId ? 1 : 0,
        }));
        if (ok) {
            if (form.parentId) setExpandedRows((prev) => Array.from(new Set([...prev, form.parentId!])));
            setForm(null);
        }
    };

    const removeLine = (item: BOMItem) => {
        const extra = item.children?.length ? ` and its ${(item.children ?? []).length} sub-component(s)` : '';
        if (!window.confirm(`Remove ${item.name}${extra}?`)) return;
        act(() => pmBom.remove(item.id));
    };

    const updateQty = (item: BOMItem, value: string) => {
        const qty = Number(value);
        if (!Number.isFinite(qty) || qty <= 0 || qty === item.quantity) return;
        act(() => pmBom.update(item.id, { quantity: qty }));
    };

    const toggleRow = (rowId: string) => {
        setExpandedRows(prev =>
            prev.includes(rowId) ? prev.filter(i => i !== rowId) : [...prev, rowId]
        );
    };

    const getStatusStyle = (status: string) => {
        if (status === 'In Stock') return 'text-emerald-600 bg-emerald-50 border-emerald-100';
        if (status === 'Low Stock') return 'text-amber-600 bg-amber-50 border-amber-100';
        return 'text-rose-600 bg-rose-50 border-rose-100';
    };

    return (
        <div className="w-full space-y-4 px-3 py-2">
            {error && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-2 rounded-lg">{error}</div>
            )}
            {loading && (
                <div className="bg-slate-50 border border-slate-200 text-slate-500 text-xs font-bold px-4 py-2 rounded-lg">Loading BOM…</div>
            )}
            {/* Header */}
            <div className="flex items-center justify-between bg-white p-4 rounded-xl shadow-sm border border-gray-100">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-100">
                        <Layers className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-xl font-black text-gray-900 leading-none">Bill of Materials (BOM)</h1>
                        <p className="text-xs text-gray-400 font-bold mt-1 tracking-widest uppercase">Phase 3.8-3.11 | Technical Manufacturing Specs</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={toggleLock}
                        disabled={busy || lineCount === 0}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all border-b-2 ${isLocked ? 'bg-amber-100 text-amber-700 border-amber-200' : 'bg-slate-900 text-white border-slate-950 hover:bg-slate-800'
                            }`}
                    >
                        {isLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                        {isLocked ? 'BOM Locked' : 'Verified & Lock'}
                    </button>
                    {!isLocked && (
                        <button
                            onClick={() => setForm({ parentId: null, name: '', sku: '', quantity: '1', uom: 'NOS' })}
                            className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-indigo-700 transition-all border-b-2 border-indigo-800 flex items-center gap-2"
                        >
                            <Plus className="w-4 h-4" />
                            Add Root Item
                        </button>
                    )}
                </div>
            </div>

            {/* BOM Grid */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-50/50 border-b border-gray-100">
                                <th className="p-4 text-[10px] font-black uppercase text-slate-500 tracking-widest">Component Hierarchy</th>
                                <th className="p-4 text-[10px] font-black uppercase text-slate-500 tracking-widest">SKU / Item Code</th>
                                <th className="p-4 text-[10px] font-black uppercase text-slate-500 tracking-widest text-center">Qty</th>
                                <th className="p-4 text-[10px] font-black uppercase text-slate-500 tracking-widest">UOM</th>
                                <th className="p-4 text-[10px] font-black uppercase text-slate-500 tracking-widest">Inventory Status</th>
                                <th className="p-4 text-[10px] font-black uppercase text-slate-500 tracking-widest text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {bom.map(item => (
                                <React.Fragment key={item.id}>
                                    <tr className="hover:bg-slate-50/30 transition-colors">
                                        <td className="p-4">
                                            <div className="flex items-center gap-2">
                                                {!!item.children?.length && (
                                                    <button onClick={() => toggleRow(item.id)} className="text-slate-400">
                                                        {expandedRows.includes(item.id) ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                                    </button>
                                                )}
                                                <div className="w-8 h-8 rounded bg-indigo-50 flex items-center justify-center text-indigo-600">
                                                    <Package className="w-4 h-4" />
                                                </div>
                                                <span className="text-xs font-bold text-gray-900">{item.name}</span>
                                            </div>
                                        </td>
                                        <td className="p-4 font-mono text-[10px] font-black text-slate-500">{item.sku}</td>
                                        <td className="p-4 text-center">
                                            <span className="text-xs font-black text-indigo-600 px-2 py-1 bg-indigo-50 rounded-lg">{item.quantity}</span>
                                        </td>
                                        <td className="p-4 text-xs font-bold text-gray-500 uppercase">{item.uom}</td>
                                        <td className="p-4">
                                            <span className={`px-2 py-1 rounded text-[8px] font-black uppercase border ${getStatusStyle(item.status)}`}>
                                                {item.status}
                                            </span>
                                        </td>
                                        <td className="p-4 text-right space-x-2">
                                            <button
                                                onClick={() => setForm({ parentId: item.id, name: '', sku: '', quantity: '1', uom: 'NOS' })}
                                                disabled={isLocked}
                                                title="Add sub-component"
                                                className="text-slate-400 hover:text-indigo-600 transition-colors disabled:opacity-30"
                                            ><Plus className="w-4 h-4" /></button>
                                            <button onClick={() => removeLine(item)} disabled={isLocked} title="Remove" className="text-slate-400 hover:text-rose-600 transition-colors disabled:opacity-30"><Trash2 className="w-4 h-4" /></button>
                                        </td>
                                    </tr>
                                    {expandedRows.includes(item.id) && item.children?.map(child => (
                                        <tr key={child.id} className="bg-slate-50/20 hover:bg-slate-50 transition-colors">
                                            <td className="p-4 pl-12">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-1.5 h-1.5 rounded-full bg-slate-300"></div>
                                                    <span className="text-xs font-bold text-gray-700">{child.name}</span>
                                                </div>
                                            </td>
                                            <td className="p-4 font-mono text-[10px] font-bold text-slate-400">{child.sku}</td>
                                            <td className="p-4 text-center">
                                                <input
                                                    type="number"
                                                    defaultValue={child.quantity}
                                                    disabled={isLocked || busy}
                                                    onBlur={(e) => updateQty(child, e.target.value)}
                                                    className="w-16 bg-white border border-gray-200 rounded p-1 text-center text-xs font-bold outline-none focus:ring-1 focus:ring-indigo-500"
                                                />
                                            </td>
                                            <td className="p-4 text-xs font-bold text-gray-500 uppercase">{child.uom}</td>
                                            <td className="p-4">
                                                <span className={`px-2 py-1 rounded text-[8px] font-black uppercase border ${getStatusStyle(child.status)}`}>
                                                    {child.status}
                                                </span>
                                            </td>
                                            <td className="p-4 text-right">
                                                {!isLocked && <button onClick={() => removeLine(child)} title="Remove" className="text-slate-300 hover:text-rose-500"><Trash2 className="w-4 h-4" /></button>}
                                            </td>
                                        </tr>
                                    ))}
                                </React.Fragment>
                            ))}
                            {!loading && bom.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="p-10 text-center text-xs font-bold text-gray-400">No BOM items found.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Action Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-2xl flex gap-4">
                    <div className="w-10 h-10 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600 shadow-sm border border-emerald-200">
                        <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <div>
                        <h4 className="text-[10px] font-black text-emerald-900 uppercase tracking-widest">Inventory Linked</h4>
                        <p className="text-[10px] text-emerald-700 font-bold mt-1">{lineCount} BOM line(s); {bom.reduce((n, r) => n + (r.children?.length ?? 0), 0)} sub-components.</p>
                    </div>
                </div>
                <div className="bg-indigo-50 border border-indigo-100 p-4 rounded-2xl flex gap-4">
                    <div className="w-10 h-10 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-600 shadow-sm border border-indigo-200">
                        <RefreshCw className="w-5 h-5" />
                    </div>
                    <div>
                        <h4 className="text-[10px] font-black text-indigo-900 uppercase tracking-widest">Lock Status</h4>
                        <p className="text-[10px] text-indigo-700 font-bold mt-1">{isLocked ? 'Verified and locked: lines can no longer change.' : 'Unlocked: verify and lock before raising a purchase requisition.'}</p>
                    </div>
                </div>
                <div className="bg-slate-900 p-4 rounded-2xl flex items-center justify-between text-white">
                    <div className="space-y-1">
                        <div className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Procurement Status</div>
                        <div className="text-xs font-bold italic">{isLocked ? 'Ready for requisition' : 'Awaiting BOM lock'}</div>
                    </div>
                    <button
                        onClick={() => router.push(`/project-management/${id}/procurement`)}
                        disabled={!isLocked}
                        className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${isLocked ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/20' : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            }`}
                    >
                        Push to PR
                    </button>
                </div>
            </div>
            {form && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
                    <div className="bg-white rounded-xl w-full max-w-md p-4 space-y-3">
                        <h2 className="text-lg font-black text-gray-900">{form.parentId ? 'Add Sub-component' : 'Add Root Item'}</h2>
                        {error && <p className="text-xs text-rose-600 font-bold">{error}</p>}
                        <div className="grid grid-cols-2 gap-3 text-xs font-bold text-gray-600">
                            <label className="col-span-2">Component name
                                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                            </label>
                            <label>SKU / item code
                                <input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                            </label>
                            <label>Quantity
                                <input type="number" min="1" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                            </label>
                            <label>UOM
                                <input value={form.uom} onChange={(e) => setForm({ ...form, uom: e.target.value })} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                            </label>
                        </div>
                        <div className="flex justify-end gap-2">
                            <button onClick={() => setForm(null)} className="px-4 py-2 border border-gray-200 rounded-lg text-sm font-bold">Cancel</button>
                            <button onClick={saveLine} disabled={busy} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-bold disabled:opacity-50">Add</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
