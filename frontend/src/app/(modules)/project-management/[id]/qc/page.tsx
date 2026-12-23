'use client';

import { Button } from '@/components/ui/button';
import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { AttachmentsService } from '@/services/attachments.service';
import { apiErrorMessage, pmInspections } from '@/services/pm-execution.service';

const CHECKPOINTS = [
    'Dimensional Accuracy (Tolerance ±0.5mm)',
    'Logo Etching Depth & Alignment',
    'Surface Finish (No Scratches/Dents)',
    'Edge Deburring & Smoothness',
];
type Result = 'Pass' | 'Fail' | 'Pending';
import { ClipboardCheck, RotateCcw, AlertTriangle, CheckCircle2, ArrowRight, Camera, Hash } from 'lucide-react';

export default function FinalQCPage() {
    const { id: projectId } = useParams() as { id: string };
    const [status, setStatus] = useState<'IDLE' | 'FAIL' | 'PASS'>('IDLE');
    const [reworkTarget, setReworkTarget] = useState('Back to Bending (Op 5.7)');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [results, setResults] = useState<Record<string, Result>>({});
    const [photos, setPhotos] = useState<File[]>([]);
    const [lastNumber, setLastNumber] = useState<string | null>(null);
    const [history, setHistory] = useState<Array<Record<string, any>>>([]);
    const photoInput = useRef<HTMLInputElement>(null);

    const loadHistory = () =>
        pmInspections.listForProject(projectId)
            .then((rows) => setHistory(rows.filter((r) => r.inspectionType === 'Final Inspection')))
            .catch(() => setHistory([]));
    useEffect(() => { if (projectId) loadHistory(); }, [projectId]);

    const pending = CHECKPOINTS.filter((c) => !results[c] || results[c] === 'Pending').length;
    const mark = (c: string, r: Result) => setResults((prev) => ({ ...prev, [c]: prev[c] === r ? 'Pending' : r }));

    /** Persist the final inspection with its checklist and proof photos. */
    const recordVerdict = async (verdict: 'Passed' | 'Failed') => {
        if (verdict === 'Passed' && pending > 0) {
            setError('Mark every checkpoint before passing the audit.');
            return;
        }
        if (verdict === 'Passed' && CHECKPOINTS.some((c) => results[c] === 'Fail')) {
            setError('A checkpoint failed: reject for rework instead.');
            return;
        }
        setSaving(true);
        setError(null);
        try {
            const created = await pmInspections.create({
                projectId,
                inspectionType: 'Final Inspection',
                phase: 'Production QC',
                overallStatus: verdict,
                checklist: CHECKPOINTS.map((c, i) => ({ id: String(i + 1), checkPoint: c, result: results[c] ?? 'Pending' })),
                defects: CHECKPOINTS.filter((c) => results[c] === 'Fail').length,
                photos: photos.length,
                remarks: verdict === 'Failed' ? `Rework: ${reworkTarget}` : 'Final QC passed',
                signedOff: verdict === 'Passed',
                signOffDate: verdict === 'Passed' ? new Date().toISOString().slice(0, 10) : undefined,
            });
            for (const f of photos) await AttachmentsService.upload(f, 'pm-quality-inspection', String(created.id));
            setLastNumber(created.inspectionNumber ?? null);
            setPhotos([]);
            setStatus(verdict === 'Passed' ? 'PASS' : 'FAIL');
            await loadHistory();
        } catch (e) {
            setError(apiErrorMessage(e, 'Could not record the inspection'));
        } finally {
            setSaving(false);
        }
    };

    const startNew = () => { setResults({}); setStatus('IDLE'); setLastNumber(null); };

    return (
        <div className="p-3 max-w-4xl space-y-2">
            {/* Header */}
            <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-gray-100">
                <div className="flex items-center gap-3">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 leading-none italic">Final Quality Audit</h1>
                        <p className="text-xs text-gray-400 font-semibold mt-1">Phase 6.1-6.3 | Inspection & Rework Loop</p>
                    </div>
                </div>
                <div className="text-right">
                    <div className="text-xs font-semibold text-slate-400">Inspection ID</div>
                    <div className="text-xs font-semibold text-slate-900 mt-0.5">{lastNumber ?? (history[0]?.inspectionNumber ? `Last: ${history[0].inspectionNumber}` : 'New')}</div>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {/* Audit Checklist */}
                <div className="md:col-span-2 space-y-3">
                    <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
                        <div className="p-3 bg-slate-50 border-b border-gray-100 flex items-center justify-between">
                            <h2 className="text-xs font-semibold text-slate-500">Inspection Checklist</h2>
                            <span className="text-xs font-semibold text-indigo-600">{pending} Points Pending</span>
                        </div>
                        <div className="p-3 space-y-2">
                            {error && <div className="text-xs font-semibold text-rose-600">{error}</div>}
                            {CHECKPOINTS.map((item, idx) => (
                                <div key={idx} className="flex items-center justify-between p-3 bg-slate-50/50 rounded-lg border border-gray-50 hover:border-indigo-100 group">
                                    <span className="text-xs font-semibold text-slate-700">{item}</span>
                                    <div className="flex gap-2">
                                        <button onClick={() => mark(item, 'Fail')} disabled={status !== 'IDLE'} title="Fail" className={`w-8 h-8 rounded-lg bg-white border flex items-center justify-center ${results[item] === 'Fail' ? 'text-rose-600 border-rose-300' : 'text-slate-300 border-gray-200 hover:text-rose-500'}`}><AlertTriangle className="w-4 h-4" /></button>
                                        <button onClick={() => mark(item, 'Pass')} disabled={status !== 'IDLE'} title="Pass" className={`w-8 h-8 rounded-lg bg-white border flex items-center justify-center ${results[item] === 'Pass' ? 'text-emerald-600 border-emerald-300' : 'text-slate-300 border-gray-200 hover:text-emerald-500'}`}><CheckCircle2 className="w-4 h-4" /></button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="bg-white rounded-lg border border-gray-100 p-3 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="flex-shrink-0 text-gray-400">
                                <Camera className="h-4 w-4" />
                            </div>
                            <span className="text-xs font-semibold text-slate-400 capitalize">{photos.length ? `${photos.length} image(s) attached` : 'Attach Proof Images'}</span>
                        </div>
                        <input ref={photoInput} type="file" accept="image/*" multiple className="hidden" onChange={(e) => setPhotos([...photos, ...Array.from(e.target.files ?? [])])} />
                        <Button variant="outline" onClick={() => photoInput.current?.click()} disabled={status !== 'IDLE'}>Upload</Button>
                    </div>
                </div>

                {/* Audit Verdict */}
                <div className="space-y-3">
                    <div className="bg-white rounded-lg border border-gray-100 p-3 text-center space-y-3">
                        <div className="text-xs font-semibold text-slate-400">Audit Verdict</div>

                        {status === 'IDLE' && (
                            <div className="space-y-3">
                                <select value={reworkTarget} onChange={(e) => setReworkTarget(e.target.value)} title="Rework target if rejected" className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                                    <option>Back to Bending (Op 5.7)</option>
                                    <option>Back to Laser (Op 5.3)</option>
                                    <option>Back to Etching (Op 5.6)</option>
                                </select>
                                <button
                                    onClick={() => recordVerdict('Passed')}
                                    disabled={saving}
                                    className="w-full py-4 bg-emerald-600 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
                                >
                                    Approve & Pass
                                </button>
                                <button
                                    onClick={() => recordVerdict('Failed')}
                                    disabled={saving}
                                    className="w-full py-4 bg-rose-600 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
                                >
                                    Reject for Rework
                                </button>
                            </div>
                        )}

                        {status === 'PASS' && (
                            <div className="space-y-2 animate-in zoom-in-95 duration-300">
                                <div className="flex-shrink-0 text-gray-400">
                                    <CheckCircle2 className="h-4 w-4" />
                                </div>
                                <h3 className="text-sm font-semibold text-emerald-600 italic">Passed Inspection</h3>
                                <p className="text-xs text-slate-400 font-semibold capitalize">Recorded as {lastNumber}. Ready for packaging.</p>
                                <button onClick={startNew} className="text-xs font-semibold text-slate-300 underline">New inspection</button>
                            </div>
                        )}

                        {status === 'FAIL' && (
                            <div className="space-y-3 animate-in zoom-in-95 duration-300 text-left">
                                <div className="p-3 bg-rose-50 border border-rose-100 rounded-lg space-y-2">
                                    <div className="text-xs font-semibold text-rose-600">Rework Target</div>
                                    <select value={reworkTarget} onChange={(e) => setReworkTarget(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                                        <option>Back to Bending (Op 5.7)</option>
                                        <option>Back to Laser (Op 5.3)</option>
                                        <option>Back to Etching (Op 5.6)</option>
                                    </select>
                                </div>
                                <p className="text-xs font-semibold text-slate-500">Recorded as {lastNumber} ({reworkTarget}). Re-inspect after rework.</p>
                                <button
                                    onClick={startNew}
                                    className="w-full py-4 bg-slate-900 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 capitalize"
                                >
                                    <RotateCcw className="w-4 h-4" /> Re-inspect
                                </button>
                            </div>
                        )}
                    </div>

                    <div className="bg-slate-900 rounded-lg p-3 text-white space-y-2 overflow-hidden relative">
                        <div className="text-xs font-semibold text-slate-500">Final QC History</div>
                        <div className="space-y-2">
                            {history.slice(0, 5).map((h) => (
                                <div key={h.id} className="flex justify-between text-xs font-semibold">
                                    <span>{h.inspectionNumber} · {h.inspectionDate}</span>
                                    <span className={h.overallStatus === 'Passed' ? 'text-emerald-400' : 'text-rose-400'}>{h.overallStatus}</span>
                                </div>
                            ))}
                            {history.length === 0 && <div className="text-xs font-semibold text-slate-500">No final inspections yet.</div>}
                            {history.length > 0 && (
                                <div className="text-xs font-semibold text-slate-400 pt-2">
                                    First-pass yield: {Math.round((history.filter((h) => h.overallStatus === 'Passed').length / history.length) * 100)}%
                                </div>
                            )}
                        </div>
                        <div className="absolute -bottom-4 -right-4 opacity-10">
                            <RotateCcw className="w-5 h-5" />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
