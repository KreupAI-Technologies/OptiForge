'use client';

import { ListSelect } from '@/components/ui/ListSelect';
import { listStart } from '@/lib/option-lists';
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import {
  Plus,
  Upload,
  RefreshCw,
  Save,
  Trash2,
  CheckCircle,
  Package,
  AlertTriangle,
} from 'lucide-react';
import { boqService, BOQ, BOQItem } from '@/services/BOQService';
import { AttachmentsService } from '@/services/attachments.service';
import { apiErrorMessage, pmBoq, type BoqLineInput } from '@/services/pm-execution.service';
import { boqRowToLine } from '@/components/project-management/boq-import';
import { currencySign } from '@/lib/currency';

const emptyLine = () => ({ description: '', quantity: '1', unit: listStart('units'), rate: '0', category: '', specifications: '', itemCode: '' });

export default function BOQManagementPage() {
    const { id } = useParams() as { id: string };
    const [boqs, setBoqs] = useState<BOQ[]>([]);
    const [selectedBOQ, setSelectedBOQ] = useState<BOQ | null>(null);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'items' | 'history'>('items');
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [lineForm, setLineForm] = useState<ReturnType<typeof emptyLine> | null>(null);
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
        } : emptyLine());
    };

    const saveLine = async () => {
        if (!selectedBOQ || !lineForm) return;
        if (!lineForm.description.trim()) { setError('Description is required.'); return; }
        const payload = {
            description: (lineForm.description ?? '').trim(),
            quantity: Number(lineForm.quantity) || 0,
            unit: lineForm.unit || listStart('units'),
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
            const items = rows.map(boqRowToLine).filter((l): l is BoqLineInput => !!l);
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

    if (loading && boqs.length === 0) return <div className="p-3 text-center">Loading BOQ Data...</div>;

    return (
        <div className="p-3 space-y-2">
            {error && <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold px-3 py-2 rounded-lg">{error}</div>}
            {notice && <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold px-3 py-2 rounded-lg">{notice}</div>}
            {selectedBOQ?.status === 'rejected' && (selectedBOQ as any).rejectionReason && (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold px-3 py-2 rounded-lg">Rejected: {(selectedBOQ as any).rejectionReason}</div>
            )}
            {/* Header */}
            <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-gray-100">
                <div>
                    <h1 className="text-xl font-semibold text-gray-900 leading-none">Bill of Quantities (BOQ)</h1>
                </div>
                <div className="flex gap-2">
                    <input
                        type="file"
                        id="boq-upload"
                        className="hidden"
                        accept=".csv,.xlsx"
                        onChange={handleFileUpload}
                    />
                    <Button
                        variant="outline"
                        onClick={createBOQ}
                        disabled={busy}
                    >
                        <Plus />
                        New BOQ
                    </Button>
                    <Button
                        onClick={() => document.getElementById('boq-upload')?.click()}
                        disabled={!editable || busy}
                        title={editable ? 'Import lines from .xlsx / .csv' : 'Select a draft BOQ first'}
                    >
                        <Upload />
                        Upload Excel
                    </Button>
                    <Button
                        variant="outline"
                        onClick={() => openLine()}
                        disabled={!editable || busy}
                    >
                        <Plus />
                        New Line Item
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-4 gap-2">
                {/* Side Sidebar: BOQ List */}
                <div className="xl:col-span-1 space-y-2">
                    <div className="bg-white p-3 rounded-lg border border-gray-100">
                        <h2 className="text-xs font-semibold text-gray-400 mb-2">BOQ Versions</h2>
                        <div className="space-y-2">
                            {boqs.map(boq => (
                                <div
                                    key={boq.id}
                                    onClick={() => setSelectedBOQ(boq)}
                                    className={`p-3 rounded-lg border cursor-pointer ${selectedBOQ?.id === boq.id ? 'border-blue-500 bg-blue-50/30' : 'border-gray-100 hover:bg-gray-50'}`}
                                >
                                    <div className="flex justify-between items-start">
                                        <div className="font-semibold text-sm text-gray-900">{boq.name}</div>
                                        <div className={`px-2 py-0.5 rounded text-xs font-semibold uppercase border ${getStatusBadge(boq.status)}`}>
                                            {boq.status}
                                        </div>
                                    </div>
                                    <div className="text-xs text-gray-500 mt-1">{dateText(boq.createdAt)}</div>
                                    <div className="text-xs font-semibold text-blue-600 mt-2">{currencySign()}{(boq.totalAmount ?? 0).toLocaleString()}</div>
                                </div>
                            ))}
                            {boqs.length === 0 && <p className="text-xs text-gray-400 py-3 text-center">No BOQs found</p>}
                        </div>
                    </div>
                </div>

                {/* Main Content: Line Items */}
                <div className="xl:col-span-3 space-y-2">
                    {selectedBOQ ? (
                        <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
                            <div className="p-3 border-b border-gray-100 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="flex bg-gray-100 p-1 rounded-lg">
                                        <button
                                            onClick={() => setActiveTab('items')}
                                            className={`px-4 py-1 rounded-md text-xs font-semibold uppercase ${activeTab === 'items' ? 'bg-white text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
                                        >
                                            Line Items
                                        </button>
                                        <button
                                            onClick={() => setActiveTab('history')}
                                            className={`px-4 py-1 rounded-md text-xs font-semibold uppercase ${activeTab === 'history' ? 'bg-white text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
                                        >
                                            Version History
                                        </button>
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={handleSync}
                                    >
                                        <RefreshCw />
                                        Sync Inventory
                                    </Button>
                                    {editable && (
                                        <Button variant="outline" size="sm" onClick={submitBOQ} disabled={busy}>
                                            <Save />
                                            Submit for Approval
                                        </Button>
                                    )}
                                    {selectedBOQ.status === 'pending_approval' && (
                                        <>
                                            <Button variant="outline" size="sm" onClick={approveBOQ} disabled={busy}>
                                                <CheckCircle />
                                                Approve BOQ
                                            </Button>
                                            <Button variant="outline" size="sm" onClick={rejectBOQ} disabled={busy} className="text-red-700">
                                                Reject
                                            </Button>
                                        </>
                                    )}
                                </div>
                            </div>

                            <div className="overflow-x-auto">
                                <DataGrid>
                                    <thead className="font-semibold text-gray-500">
                                        <tr>
                                            <th>Item Details</th>
                                            <th>Category</th>
                                            <th className="text-right">Quantity</th>
                                            <th className="text-right">Rate</th>
                                            <th className="text-right">Total</th>
                                            <th className="text-center">Master Link</th>
                                            <th className="text-right min-w-[100px]">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {activeTab === 'items' && (selectedBOQ.items ?? []).map((item) => (
                                            <tr key={item.id} className="group">
                                                <td>
                                                    <div className="font-semibold text-gray-900">{item.description}</div>
                                                    <div className="text-xs text-gray-400 mt-0.5">{item.specifications || 'No special instructions'}</div>
                                                </td>
                                                <td>
                                                    <span className="text-xs font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded capitalize">
                                                        {item.category || 'N/A'}
                                                    </span>
                                                </td>
                                                <td className="text-right font-semibold">
                                                    {item.quantity} {item.unit}
                                                </td>
                                                <td className="text-right font-semibold">
                                                    {currencySign(item.currency)}{(item.rate ?? 0).toLocaleString()}
                                                </td>
                                                <td className="text-right font-semibold text-gray-900 border-r">
                                                    {currencySign(item.currency)}{(item.amount ?? 0).toLocaleString()}
                                                </td>
                                                <td>
                                                    <div className="flex justify-center">
                                                        {item.itemId ? (
                                                            <div className="flex items-center gap-1.5 text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                                                                <CheckCircle className="w-3 h-3" />
                                                                <span className="text-xs font-semibold capitalize">{item.itemCode}</span>
                                                            </div>
                                                        ) : (
                                                            <div className="flex items-center gap-1.5 text-amber-500 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-100">
                                                                <AlertTriangle className="w-3 h-3" />
                                                                <span className="text-xs font-semibold">Unlinked</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="text-right">
                                                    <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <Button variant="ghost" size="icon" onClick={() => openLine(item)} disabled={!editable} title="Edit line" className="h-7 w-7"><RefreshCw /></Button>
                                                        <Button variant="ghost" size="icon" onClick={() => removeLine(item)} disabled={!editable} title="Remove line" className="h-7 w-7"><Trash2 /></Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                        {activeTab === 'history' && boqs.map((b) => (
                                            <tr key={b.id}>
                                                <td className="font-semibold">{b.name}</td>
                                                <td>{(b.status ?? '').replace('_', ' ')}</td>
                                                <td className="text-right">{(b.items ?? []).length} lines</td>
                                                <td className="text-right">{dateText(b.createdAt)}</td>
                                                <td className="text-right font-semibold">{currencySign()}{(b.totalAmount ?? 0).toLocaleString()}</td>
                                                <td colSpan={2} className="text-gray-500">{(b as any).approvedBy ? `Approved by ${(b as any).approvedBy}` : ''}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                    <tfoot className="bg-gray-50">
                                        <tr>
                                            <td colSpan={4} className="text-right font-semibold text-gray-500">Subtotal</td>
                                            <td className="text-right font-semibold text-blue-700">{currencySign()}{(selectedBOQ.totalAmount ?? 0).toLocaleString()}</td>
                                            <td colSpan={2}></td>
                                        </tr>
                                    </tfoot>
                                </DataGrid>
                            </div>
                        </div>
                    ) : (
                        <div className="bg-white rounded-lg border border-gray-100 p-3 text-center">
                            <Package className="w-5 h-5 text-gray-200 mx-auto mb-3" />
                            <h3 className="text-sm font-semibold text-gray-900">No BOQ Selected</h3>
                            <p className="text-sm text-gray-500 mt-1 max-w-xs mx-auto">Select a Bill of Quantities version from the left or upload a new one to get started.</p>
                        </div>
                    )}
                </div>
            </div>
            {lineForm && (
                <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
                    <div className="bg-white rounded-lg w-full max-w-lg p-3 space-y-3">
                        <h2 className="text-base font-semibold text-gray-900">{editingId ? 'Edit Line Item' : 'New Line Item'}</h2>
                        {error && <p className="text-xs text-rose-600 font-semibold">{error}</p>}
                        <div className="grid grid-cols-2 gap-3 text-xs font-semibold text-gray-600">
                            <label className="col-span-2">Description
                                <input value={lineForm.description} onChange={(e) => setLineForm({ ...lineForm, description: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
                            </label>
                            <label>Quantity
                                <input type="number" min="0" value={lineForm.quantity} onChange={(e) => setLineForm({ ...lineForm, quantity: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
                            </label>
                            <label>Unit
                                <ListSelect list="units" value={lineForm.unit} onChange={(e) => setLineForm({ ...lineForm, unit: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
                            </label>
                            <label>Rate ({currencySign()})
                                <input type="number" min="0" step="0.01" value={lineForm.rate} onChange={(e) => setLineForm({ ...lineForm, rate: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
                            </label>
                            <label>Category
                                <input value={lineForm.category} onChange={(e) => setLineForm({ ...lineForm, category: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
                            </label>
                            <label>Item code
                                <input value={lineForm.itemCode} onChange={(e) => setLineForm({ ...lineForm, itemCode: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
                            </label>
                            <label>Specifications
                                <input value={lineForm.specifications} onChange={(e) => setLineForm({ ...lineForm, specifications: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
                            </label>
                        </div>
                        <p className="text-xs text-gray-500">Line total: {currencySign()}{((Number(lineForm.quantity) || 0) * (Number(lineForm.rate) || 0)).toLocaleString()}</p>
                        <div className="flex justify-end gap-2">
                            <Button variant="outline" onClick={() => { setLineForm(null); setEditingId(null); }}>Cancel</Button>
                            <Button onClick={saveLine} disabled={busy}>Save</Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
