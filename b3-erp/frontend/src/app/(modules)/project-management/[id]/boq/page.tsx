'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import {
    Table,
    Plus,
    Upload,
    RefreshCw,
    Save,
    Trash2,
    CheckCircle,
    Package,
    AlertTriangle,
    Search,
    Filter,
} from 'lucide-react';
import { boqService, BOQ, BOQItem } from '@/services/BOQService';
import { AttachmentsService } from '@/services/attachments.service';
import { apiErrorMessage, pmBoq, type BoqLineInput } from '@/services/pm-execution.service';

const EMPTY_LINE = { description: '', quantity: '1', unit: 'PCS', rate: '0', category: '', specifications: '', itemCode: '' };

/** Map a spreadsheet row (any common header spelling) to a BOQ line. */
function rowToLine(row: Record<string, string>): BoqLineInput | null {
    const get = (...keys: string[]) => {
        for (const k of Object.keys(row)) {
            if (keys.includes(k.toLowerCase().replace(/[^a-z]/g, ''))) return String(row[k] ?? '').trim();
        }
        return '';
    };
    const description = get('description', 'item', 'itemdescription', 'name');
    if (!description) return null;
    return {
        description,
        quantity: Number(get('quantity', 'qty')) || 0,
        rate: Number(get('rate', 'unitprice', 'price')) || 0,
        unit: get('unit', 'uom') || 'PCS',
        category: get('category') || undefined,
        specifications: get('specifications', 'specs', 'remarks') || undefined,
        itemCode: get('itemcode', 'code', 'sku') || undefined,
    };
}

export default function BOQManagementPage() {
    const { id } = useParams() as { id: string };
    const [boqs, setBoqs] = useState<BOQ[]>([]);
    const [selectedBOQ, setSelectedBOQ] = useState<BOQ | null>(null);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'items' | 'history'>('items');
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [lineForm, setLineForm] = useState<typeof EMPTY_LINE | null>(null);
    const [editingId, setEditingId] = useState<string | null>(null);
    const editable = !!selectedBOQ && (selectedBOQ.status === 'draft' || selectedBOQ.status === 'rejected');

    const act = async (fn: () => Promise<unknown>, done?: string) => {
        setBusy(true);
        setError(null);
        try {
            await fn();
            if (done) setNotice(done);
            await loadBOQs();
            return true;
        } catch (e) {
            setError(apiErrorMessage(e));
            return false;
        } finally {
            setBusy(false);
        }
    };

    const createBOQ = () => {
        const name = window.prompt('Name for the new BOQ version', `BOQ v${boqs.length + 1}`);
        if (!name) return;
        act(async () => {
            const created = await pmBoq.create(id, name);
            setSelectedBOQ(created);
        }, 'BOQ created.');
    };

    const openLine = (item?: BOQItem) => {
        setEditingId(item?.id ?? null);
        setLineForm(item ? {
            description: item.description,
            quantity: String(item.quantity),
            unit: item.unit,
            rate: String(item.rate),
            category: item.category || '',
            specifications: item.specifications || '',
            itemCode: item.itemCode || '',
        } : EMPTY_LINE);
    };

    const saveLine = async () => {
        if (!selectedBOQ || !lineForm) return;
        if (!lineForm.description.trim()) { setError('Description is required.'); return; }
        const payload = {
            description: lineForm.description.trim(),
            quantity: Number(lineForm.quantity) || 0,
            unit: lineForm.unit || 'PCS',
            rate: Number(lineForm.rate) || 0,
            category: lineForm.category || undefined,
            specifications: lineForm.specifications || undefined,
            itemCode: lineForm.itemCode || undefined,
        };
        const ok = await act(() => editingId
            ? boqService.updateItem(editingId, payload)
            : boqService.addItem(selectedBOQ.id, payload), editingId ? 'Line updated.' : 'Line added.');
        if (ok) { setLineForm(null); setEditingId(null); }
    };

    const removeLine = (item: BOQItem) => {
        if (!window.confirm(`Remove "${item.description}" from the BOQ?`)) return;
        act(() => boqService.removeItem(item.id), 'Line removed.');
    };

    const submitBOQ = () => selectedBOQ && act(() => pmBoq.submit(selectedBOQ.id), 'BOQ sent for approval.');
    const approveBOQ = () => selectedBOQ && act(() => pmBoq.approve(selectedBOQ.id), 'BOQ approved.');
    const rejectBOQ = () => {
        if (!selectedBOQ) return;
        const reason = window.prompt('Reason for rejecting this BOQ');
        if (!reason?.trim()) return;
        act(() => pmBoq.reject(selectedBOQ.id, reason), 'BOQ rejected and returned for changes.');
    };

    useEffect(() => {
        loadBOQs();
    }, [id]);

    const loadBOQs = async () => {
        setLoading(true);
        try {
            const data = (await boqService.getProjectBOQs(id)).map((b) => ({
                ...b,
                totalAmount: Number(b.totalAmount) || 0,
                items: (b.items || []).map((i) => ({ ...i, rate: Number(i.rate) || 0, amount: Number(i.amount) || 0 })),
            }));
            setBoqs(data);
            setSelectedBOQ((prev) => data.find((b) => b.id === prev?.id) ?? data[0] ?? null);
        } catch (error) {
            setError(apiErrorMessage(error, 'Failed to load BOQs'));
        } finally {
            setLoading(false);
        }
    };

    const handleSync = async () => {
        if (!selectedBOQ) return;
        await act(() => boqService.syncWithInventory(selectedBOQ.id), 'Lines linked to inventory items where a match was found.');
    };

    const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file || !selectedBOQ) return;

        await act(async () => {
            const { rows } = await AttachmentsService.parseSpreadsheet(file);
            const items = rows.map(rowToLine).filter((l): l is BoqLineInput => !!l);
            if (!items.length) throw new Error('No lines found. Use columns Description, Quantity, Unit, Rate.');
            await pmBoq.bulkAdd(selectedBOQ.id, items);
        }, 'Spreadsheet imported.');
        event.target.value = '';
    };

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'approved': return 'bg-green-100 text-green-700 border-green-200';
            case 'pending_approval': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
            case 'rejected': return 'bg-red-100 text-red-700 border-red-200';
            default: return 'bg-blue-100 text-blue-700 border-blue-200';
        }
    };

    if (loading && boqs.length === 0) return <div className="p-8 text-center">Loading BOQ Data...</div>;

    return (
        <div className="w-full space-y-4 px-3 py-2">
            {error && <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-2 rounded-lg">{error}</div>}
            {notice && <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold px-4 py-2 rounded-lg">{notice}</div>}
            {selectedBOQ?.status === 'rejected' && (selectedBOQ as any).rejectionReason && (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold px-4 py-2 rounded-lg">Rejected: {(selectedBOQ as any).rejectionReason}</div>
            )}
            {/* Header */}
            <div className="flex items-center justify-between bg-white p-4 rounded-xl shadow-sm border border-gray-100">
                <div>
                    <h1 className="text-xl font-black text-gray-900 leading-none">Bill of Quantities (BOQ)</h1>
                    <p className="text-xs text-gray-400 font-bold mt-1">Project ID: {id}</p>
                </div>
                <div className="flex gap-2">
                    <input
                        type="file"
                        id="boq-upload"
                        className="hidden"
                        accept=".csv,.xlsx"
                        onChange={handleFileUpload}
                    />
                    <button
                        onClick={createBOQ}
                        disabled={busy}
                        className="flex items-center gap-2 bg-white border border-gray-200 text-gray-700 px-4 py-2 rounded-lg text-sm font-bold hover:bg-gray-50 transition-all"
                    >
                        <Plus className="w-4 h-4" />
                        New BOQ
                    </button>
                    <button
                        onClick={() => document.getElementById('boq-upload')?.click()}
                        disabled={!editable || busy}
                        title={editable ? 'Import lines from .xlsx / .csv' : 'Select a draft BOQ first'}
                        className="disabled:opacity-50 flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-lg shadow-blue-200 hover:bg-blue-700 transition-all"
                    >
                        <Upload className="w-4 h-4" />
                        Upload Excel
                    </button>
                    <button
                        onClick={() => openLine()}
                        disabled={!editable || busy}
                        className="flex items-center gap-2 bg-white border border-gray-200 text-gray-700 px-4 py-2 rounded-lg text-sm font-bold hover:bg-gray-50 transition-all disabled:opacity-50"
                    >
                        <Plus className="w-4 h-4" />
                        New Line Item
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
                {/* Side Sidebar: BOQ List */}
                <div className="xl:col-span-1 space-y-3">
                    <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-100">
                        <h2 className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">BOQ Versions</h2>
                        <div className="space-y-2">
                            {boqs.map(boq => (
                                <div
                                    key={boq.id}
                                    onClick={() => setSelectedBOQ(boq)}
                                    className={`p-3 rounded-lg border cursor-pointer transition-all ${selectedBOQ?.id === boq.id ? 'border-blue-500 bg-blue-50/30' : 'border-gray-100 hover:bg-gray-50'}`}
                                >
                                    <div className="flex justify-between items-start">
                                        <div className="font-bold text-sm text-gray-900">{boq.name}</div>
                                        <div className={`px-2 py-0.5 rounded text-[8px] font-black uppercase border ${getStatusBadge(boq.status)}`}>
                                            {boq.status}
                                        </div>
                                    </div>
                                    <div className="text-[10px] text-gray-500 mt-1">{new Date(boq.createdAt).toLocaleDateString()}</div>
                                    <div className="text-xs font-black text-blue-600 mt-2">₹{boq.totalAmount.toLocaleString()}</div>
                                </div>
                            ))}
                            {boqs.length === 0 && <p className="text-xs text-gray-400 py-4 text-center">No BOQs found</p>}
                        </div>
                    </div>
                </div>

                {/* Main Content: Line Items */}
                <div className="xl:col-span-3 space-y-4">
                    {selectedBOQ ? (
                        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                            <div className="p-4 border-b border-gray-100 flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <div className="flex bg-gray-100 p-1 rounded-lg">
                                        <button
                                            onClick={() => setActiveTab('items')}
                                            className={`px-4 py-1 rounded-md text-[10px] font-black uppercase transition-all ${activeTab === 'items' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                                        >
                                            Line Items
                                        </button>
                                        <button
                                            onClick={() => setActiveTab('history')}
                                            className={`px-4 py-1 rounded-md text-[10px] font-black uppercase transition-all ${activeTab === 'history' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                                        >
                                            Version History
                                        </button>
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        onClick={handleSync}
                                        className="flex items-center gap-2 bg-emerald-50 text-emerald-700 border border-emerald-100 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-emerald-100 transition-all"
                                    >
                                        <RefreshCw className="w-3.5 h-3.5" />
                                        Sync Inventory
                                    </button>
                                    {editable && (
                                        <button onClick={submitBOQ} disabled={busy} className="flex items-center gap-2 bg-blue-50 text-blue-700 border border-blue-100 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-blue-100 transition-all disabled:opacity-50">
                                            <Save className="w-3.5 h-3.5" />
                                            Submit for Approval
                                        </button>
                                    )}
                                    {selectedBOQ.status === 'pending_approval' && (
                                        <>
                                            <button onClick={approveBOQ} disabled={busy} className="flex items-center gap-2 bg-blue-50 text-blue-700 border border-blue-100 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-blue-100 transition-all disabled:opacity-50">
                                                <CheckCircle className="w-3.5 h-3.5" />
                                                Approve BOQ
                                            </button>
                                            <button onClick={rejectBOQ} disabled={busy} className="flex items-center gap-2 bg-rose-50 text-rose-700 border border-rose-100 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-rose-100 transition-all disabled:opacity-50">
                                                Reject
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead className="bg-gray-50 text-[10px] font-black text-gray-500 uppercase tracking-wider">
                                        <tr>
                                            <th className="px-4 py-3 border-b">Item Details</th>
                                            <th className="px-4 py-3 border-b">Category</th>
                                            <th className="px-4 py-3 border-b text-right">Quantity</th>
                                            <th className="px-4 py-3 border-b text-right">Rate</th>
                                            <th className="px-4 py-3 border-b text-right">Total</th>
                                            <th className="px-4 py-3 border-b text-center">Master Link</th>
                                            <th className="px-4 py-3 border-b text-right min-w-[100px]">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {activeTab === 'items' && selectedBOQ.items.map((item) => (
                                            <tr key={item.id} className="hover:bg-gray-50 group transition-all">
                                                <td className="px-4 py-3">
                                                    <div className="text-sm font-bold text-gray-900">{item.description}</div>
                                                    <div className="text-[10px] text-gray-400 mt-0.5">{item.specifications || 'No special instructions'}</div>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span className="text-[10px] font-black text-gray-500 bg-gray-100 px-2 py-0.5 rounded uppercase">
                                                        {item.category || 'N/A'}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 text-right text-xs font-bold">
                                                    {item.quantity} {item.unit}
                                                </td>
                                                <td className="px-4 py-3 text-right text-xs font-bold">
                                                    ₹{item.rate.toLocaleString()}
                                                </td>
                                                <td className="px-4 py-3 text-right text-xs font-black text-gray-900 border-r border-gray-50">
                                                    ₹{item.amount.toLocaleString()}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex justify-center">
                                                        {item.itemId ? (
                                                            <div className="flex items-center gap-1.5 text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                                                                <CheckCircle className="w-3 h-3" />
                                                                <span className="text-[8px] font-black uppercase">{item.itemCode}</span>
                                                            </div>
                                                        ) : (
                                                            <div className="flex items-center gap-1.5 text-amber-500 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-100">
                                                                <AlertTriangle className="w-3 h-3" />
                                                                <span className="text-[8px] font-black uppercase">Unlinked</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <button onClick={() => openLine(item)} disabled={!editable} title="Edit line" className="p-1.5 text-blue-600 hover:bg-blue-50 rounded disabled:opacity-40"><RefreshCw className="w-3.5 h-3.5" /></button>
                                                        <button onClick={() => removeLine(item)} disabled={!editable} title="Remove line" className="p-1.5 text-gray-400 hover:bg-gray-100 rounded disabled:opacity-40"><Trash2 className="w-3.5 h-3.5" /></button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                        {activeTab === 'history' && boqs.map((b) => (
                                            <tr key={b.id} className="text-xs">
                                                <td className="px-4 py-3 font-bold">{b.name}</td>
                                                <td className="px-4 py-3 uppercase">{b.status.replace('_', ' ')}</td>
                                                <td className="px-4 py-3 text-right">{b.items.length} lines</td>
                                                <td className="px-4 py-3 text-right">{new Date(b.createdAt).toLocaleDateString()}</td>
                                                <td className="px-4 py-3 text-right font-black">₹{b.totalAmount.toLocaleString()}</td>
                                                <td colSpan={2} className="px-4 py-3 text-gray-500">{(b as any).approvedBy ? `Approved by ${(b as any).approvedBy}` : ''}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                    <tfoot className="bg-gray-50">
                                        <tr>
                                            <td colSpan={4} className="px-4 py-3 text-right text-xs font-black text-gray-500 uppercase">Subtotal</td>
                                            <td className="px-4 py-3 text-right text-sm font-black text-blue-700">₹{selectedBOQ.totalAmount.toLocaleString()}</td>
                                            <td colSpan={2}></td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </div>
                    ) : (
                        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
                            <Package className="w-12 h-12 text-gray-200 mx-auto mb-4" />
                            <h3 className="text-lg font-bold text-gray-900">No BOQ Selected</h3>
                            <p className="text-sm text-gray-500 mt-1 max-w-xs mx-auto">Select a Bill of Quantities version from the left or upload a new one to get started.</p>
                        </div>
                    )}
                </div>
            </div>
            {lineForm && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
                    <div className="bg-white rounded-xl w-full max-w-lg p-4 space-y-3">
                        <h2 className="text-lg font-black text-gray-900">{editingId ? 'Edit Line Item' : 'New Line Item'}</h2>
                        {error && <p className="text-xs text-rose-600 font-bold">{error}</p>}
                        <div className="grid grid-cols-2 gap-3 text-xs font-bold text-gray-600">
                            <label className="col-span-2">Description
                                <input value={lineForm.description} onChange={(e) => setLineForm({ ...lineForm, description: e.target.value })} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                            </label>
                            <label>Quantity
                                <input type="number" min="0" value={lineForm.quantity} onChange={(e) => setLineForm({ ...lineForm, quantity: e.target.value })} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                            </label>
                            <label>Unit
                                <input value={lineForm.unit} onChange={(e) => setLineForm({ ...lineForm, unit: e.target.value })} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                            </label>
                            <label>Rate (₹)
                                <input type="number" min="0" step="0.01" value={lineForm.rate} onChange={(e) => setLineForm({ ...lineForm, rate: e.target.value })} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                            </label>
                            <label>Category
                                <input value={lineForm.category} onChange={(e) => setLineForm({ ...lineForm, category: e.target.value })} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                            </label>
                            <label>Item code
                                <input value={lineForm.itemCode} onChange={(e) => setLineForm({ ...lineForm, itemCode: e.target.value })} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                            </label>
                            <label>Specifications
                                <input value={lineForm.specifications} onChange={(e) => setLineForm({ ...lineForm, specifications: e.target.value })} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                            </label>
                        </div>
                        <p className="text-xs text-gray-500">Line total: ₹{((Number(lineForm.quantity) || 0) * (Number(lineForm.rate) || 0)).toLocaleString()}</p>
                        <div className="flex justify-end gap-2">
                            <button onClick={() => { setLineForm(null); setEditingId(null); }} className="px-4 py-2 border border-gray-200 rounded-lg text-sm font-bold">Cancel</button>
                            <button onClick={saveLine} disabled={busy} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-bold disabled:opacity-50">Save</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
