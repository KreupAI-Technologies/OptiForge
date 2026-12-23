'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Truck, ScanBarcode, AlertCircle, Camera, ClipboardCheck, ArrowLeft } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { AttachmentsService } from '@/services/attachments.service';
import { apiErrorMessage, pmReceipts, type ProjectPurchaseOrder } from '@/services/pm-execution.service';

const CHECKLIST = [
    'Item counts match the PO',
    'Part numbers / specs match',
    'Packaging intact',
    'Test certificates received',
];

export default function GoodsReceiptPage() {
    const { id } = useParams() as { id: string };
    const [step, setStep] = useState(1);
    const [poRef, setPoRef] = useState('');
    const [deliveryNote, setDeliveryNote] = useState('');
    const [qcPassed, setQcPassed] = useState(false);
    const [noDamage, setNoDamage] = useState(false);
    const [posting, setPosting] = useState(false);
    const [postError, setPostError] = useState<string | null>(null);

    const router = useRouter();
    const { user } = useAuth();
    const [orders, setOrders] = useState<ProjectPurchaseOrder[]>([]);
    const [proofs, setProofs] = useState<File[]>([]);
    const [showChecklist, setShowChecklist] = useState(false);
    const [checked, setChecked] = useState<string[]>([]);
    const [notes, setNotes] = useState('');
    const [result, setResult] = useState<{ id: string; status: string } | null>(null);
    const proofInput = useRef<HTMLInputElement>(null);

    useEffect(() => {
        pmReceipts.purchaseOrders(id).then(setOrders).catch(() => setOrders([]));
    }, [id]);

    /** Post the GRN, record the inward QC result and attach the proof photos to it. */
    const postReceipt = async () => {
        setPosting(true);
        setPostError(null);
        try {
            const po = orders.find((o) => o.poNumber === poRef || o.id === poRef);
            const grn = await pmReceipts.create(po?.id ?? poRef, user?.username ?? user?.id ?? 'unknown', deliveryNote);
            const passed = qcPassed && noDamage;
            const qcNotes = [
                `QC ${qcPassed ? 'passed' : 'failed'}; ${noDamage ? 'no visible damage' : 'damage reported'}.`,
                checked.length ? `Checklist: ${checked.join('; ')}.` : '',
                notes,
            ].filter(Boolean).join(' ');
            const qc = await pmReceipts.recordQc(grn.id, passed, qcNotes);
            for (const f of proofs) await AttachmentsService.upload(f, 'pm-grn', grn.id);
            setResult({ id: grn.id, status: qc?.status ?? grn.status });
            setStep(3);
        } catch (e) {
            setPostError(apiErrorMessage(e, 'Failed to post GRN'));
        } finally {
            setPosting(false);
        }
    };

    return (
        <div className="p-3 max-w-2xl space-y-2">
            <div className="flex items-center gap-3 mb-2">
                <button onClick={() => router.back()} className="p-2 hover:bg-slate-100 rounded-full">
                    <ArrowLeft className="w-4 h-4 text-slate-600" />
                </button>
                <div>
                    <h1 className="text-xl font-semibold text-slate-900 leading-none italic">Goods Receipt (GRN)</h1>
                    <p className="text-xs text-slate-400 font-semibold mt-1">Mobile Receiving Terminal</p>
                </div>
            </div>

            {/* GRN Form */}
            <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
                <div className="p-1 flex">
                    <div className={`flex-1 py-1 text-center rounded-lg text-xs font-semibold uppercase ${step === 1 ? 'bg-slate-900 text-white' : 'text-slate-400'}`}>1. Reference</div>
                    <div className={`flex-1 py-1 text-center rounded-lg text-xs font-semibold uppercase ${step === 2 ? 'bg-slate-900 text-white' : 'text-slate-400'}`}>2. Inspection</div>
                    <div className={`flex-1 py-1 text-center rounded-lg text-xs font-semibold uppercase ${step === 3 ? 'bg-slate-900 text-white' : 'text-slate-400'}`}>3. Completion</div>
                </div>

                <div className="p-3 space-y-2">
                    {step === 1 && (
                        <div className="space-y-3 animate-in slide-in-from-right-4 duration-300">
                            <div className="space-y-2">
                                <label className="text-xs font-semibold text-slate-500 ml-1">Purchase Order Reference</label>
                                <div className="relative">
                                    <input
                                        value={poRef}
                                        list="project-pos"
                                        onChange={(e) => setPoRef(e.target.value)}
                                        placeholder="PO-2026-0042"
                                        className="h-8 w-full bg-slate-50 rounded border border-gray-300 px-2 text-sm"
                                    />
                                    <datalist id="project-pos">
                                        {orders.map((o) => <option key={o.id} value={o.poNumber}>{o.vendorName}</option>)}
                                    </datalist>
                                    <ScanBarcode className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs font-semibold text-slate-500 ml-1">Delivery Note #</label>
                                <input
                                    value={deliveryNote}
                                    onChange={(e) => setDeliveryNote(e.target.value)}
                                    placeholder="DN-VEND-9981"
                                    className="h-8 w-full bg-slate-50 rounded border border-gray-300 px-2 text-sm"
                                />
                            </div>
                            <button
                                onClick={() => setStep(2)}
                                disabled={!poRef.trim()}
                                className="disabled:opacity-50 w-full py-4 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800"
                            >
                                Start Inward Inspection
                            </button>
                        </div>
                    )}

                    {step === 2 && (
                        <div className="space-y-3 animate-in slide-in-from-right-4 duration-300">
                            <div className="bg-amber-50 border border-amber-100 p-3 rounded-lg flex gap-3">
                                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                                <div className="text-xs text-amber-700 font-semibold leading-relaxed italic">
                                    Mandatory Quality Check: Verify Item Counts vs PO before final receipt.
                                </div>
                            </div>

                            <div className="space-y-3">
                                <div className="p-3 border border-gray-100 rounded-lg space-y-3">
                                    <div className="flex justify-between items-center">
                                        <span className="text-xs font-semibold text-slate-900">Technical QC Passed?</span>
                                        <input type="checkbox" checked={qcPassed} onChange={(e) => setQcPassed(e.target.checked)} className="w-5 h-5 rounded border-gray-300 text-slate-900" />
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-xs font-semibold text-slate-900">No Visible Damage?</span>
                                        <input type="checkbox" checked={noDamage} onChange={(e) => setNoDamage(e.target.checked)} className="w-5 h-5 rounded border-gray-300 text-slate-900" />
                                    </div>
                                </div>

                                <div className="flex gap-3">
                                    <input ref={proofInput} type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={(e) => setProofs([...proofs, ...Array.from(e.target.files ?? [])])} />
                                    <button onClick={() => proofInput.current?.click()} className="flex-1 p-8 bg-slate-50 border-2 border-dashed border-gray-200 rounded-lg flex flex-col items-center justify-center gap-2 hover:border-slate-300">
                                        <Camera className="w-4 h-4 text-slate-400" />
                                        <span className="text-xs font-semibold text-slate-500 italic capitalize">{proofs.length ? `${proofs.length} file(s) attached` : 'Upload Proof'}</span>
                                    </button>
                                    <button onClick={() => setShowChecklist(!showChecklist)} className="flex-1 p-8 bg-slate-50 border-2 border-dashed border-gray-200 rounded-lg flex flex-col items-center justify-center gap-2 hover:border-slate-300">
                                        <ClipboardCheck className="w-4 h-4 text-slate-400" />
                                        <span className="text-xs font-semibold text-slate-500 italic capitalize">Checklist ({checked.length}/{CHECKLIST.length})</span>
                                    </button>
                                </div>
                                {showChecklist && (
                                    <div className="p-3 border border-gray-100 rounded-lg space-y-2">
                                        {CHECKLIST.map((c) => (
                                            <label key={c} className="flex items-center justify-between text-xs font-semibold text-slate-700">
                                                {c}
                                                <input type="checkbox" checked={checked.includes(c)} onChange={(e) => setChecked(e.target.checked ? [...checked, c] : checked.filter((x) => x !== c))} />
                                            </label>
                                        ))}
                                    </div>
                                )}
                                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Inspection notes (shortages, damage…)" className="py-1.5 w-full bg-slate-50 rounded border border-gray-300 px-2 text-sm" />
                            </div>

                            {postError && (
                                <div className="text-xs font-semibold text-red-600 capitalize">{postError}</div>
                            )}
                            <div className="flex gap-3 pt-3">
                                <button onClick={() => setStep(1)} className="flex-1 p-4 bg-white border border-gray-200 rounded-lg text-xs font-semibold text-slate-400">Back</button>
                                <button onClick={postReceipt} disabled={posting || !poRef} className="grow-[2] p-4 bg-emerald-600 text-white rounded-lg text-xs font-semibold disabled:opacity-50 capitalize">{posting ? 'Posting…' : 'Post Receipt (GRN)'}</button>
                            </div>
                        </div>
                    )}

                    {step === 3 && (
                        <div className="text-center py-6 space-y-2 animate-in zoom-in-95 duration-500">
                            <div>
                                <h2 className="text-base font-semibold text-slate-900 italic leading-none capitalize">{result?.status === 'rejected' ? 'Receipt Rejected at QC' : 'Receipt Posted'}</h2>
                                <p className="text-xs text-slate-400 font-semibold mt-2 capitalize">GRN {result?.id.slice(0, 8)} for {poRef || 'PO'} · status {result?.status}</p>
                            </div>
                            <div className="bg-slate-50 p-3 rounded-lg border border-gray-100 max-w-xs mx-auto">
                                <div className="text-xs font-semibold text-slate-400 mb-1">Delivery Note</div>
                                <div className="text-xs font-semibold text-slate-700 italic">{deliveryNote || '-'} · Project {id.slice(0, 8)}</div>
                            </div>
                            <button onClick={() => window.print()} className="w-full max-w-xs py-4 bg-slate-900 text-white rounded-lg text-xs font-semibold">Print Label</button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
