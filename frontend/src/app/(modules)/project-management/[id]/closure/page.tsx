'use client';

import { dateTimeText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import {
    Flag,
    CheckCircle2,
    AlertCircle,
    FileSignature,
    Award,
    DollarSign,
    Hammer,
    ArrowRight,
    Printer,
    Download,
    Trophy,
    Loader2,
    ClipboardCheck
} from 'lucide-react';
import { useParams } from 'next/navigation';
import { apiErrorMessage, pmClosure, type ClosureStatus as ClosureState } from '@/services/pm-execution.service';

const ICONS: Record<string, React.ReactNode> = {
    installation: <Hammer className="w-4 h-4" />,
    snags: <ClipboardCheck className="w-4 h-4" />,
    tasks: <Award className="w-4 h-4" />,
    billing: <DollarSign className="w-4 h-4" />,
};

export default function ProjectClosureDashboard() {
    const params = useParams();
    const id = String(params?.id ?? '');
    const projectId = id;
    const [state, setState] = useState<ClosureState | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [signatory, setSignatory] = useState('');
    const [title, setTitle] = useState('');

    const load = async () => {
        setIsLoading(true);
        try {
            setState(await pmClosure.status(projectId));
            setLoadError(null);
        } catch (e) {
            setLoadError(apiErrorMessage(e, 'Failed to load'));
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => { if (projectId) load(); }, [projectId]);

    const cert = state?.certificate ?? null;
    const isSigned = cert?.status === 'signed' || state?.projectStatus === 'completed';

    const act = async (fn: () => Promise<unknown>) => {
        setBusy(true);
        setLoadError(null);
        try {
            await fn();
            await load();
        } catch (e) {
            setLoadError(apiErrorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    /** Start the handover: the server refuses while any item is still open. */
    const initiate = () => act(() => pmClosure.initiate(projectId));

    /** Client signs: certificate signed and the project is closed (status completed). */
    const sign = () => {
        if (!signatory.trim() || !title.trim()) { setLoadError('Enter the signatory name and title.'); return; }
        act(async () => {
            const c = cert && cert.status !== 'signed' ? cert : await pmClosure.initiate(projectId);
            await pmClosure.sign(c!.id, signatory, title);
        });
    };

    const printCertificate = () => window.print();

    const checks = state?.openItems ?? [];

    return (
        <div className="w-full max-w-4xl mx-auto space-y-6 px-3 py-4">
            {/* Header */}
            <div className="flex items-center justify-between bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-slate-900 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-slate-100">
                        <Flag className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-xl font-black text-gray-900 leading-none italic uppercase tracking-tighter">Project Finalization</h1>
                        <p className="text-[10px] text-gray-400 font-bold mt-1 tracking-widest uppercase">Phase 8.18-8.20 | Closure & Handover Portal</p>
                    </div>
                </div>
                {!isSigned ? (
                    <div className="flex items-center gap-2 px-4 py-2 bg-amber-50 rounded-xl border border-amber-100">
                        <div className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-pulse"></div>
                        <span className="text-[10px] font-black text-amber-600 uppercase">{state?.handoverReady ? "Ready for Closure" : "Open Items Remaining"}</span>
                    </div>
                ) : (
                    <div className="flex items-center gap-2 px-4 py-2 bg-emerald-50 rounded-xl border border-emerald-100">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        <span className="text-[10px] font-black text-emerald-600 uppercase">Project Completed</span>
                    </div>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Closure Checklist */}
                <div className="space-y-6">
                    <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
                        <div className="p-4 bg-slate-50 border-b border-gray-100">
                            <h2 className="text-[10px] font-black uppercase tracking-widest text-slate-500">Final Verification Checklist</h2>
                        </div>
                        <div className="p-6 space-y-4">
                            {isLoading && (
                                <div className="flex items-center gap-2 text-slate-400 text-[10px] font-black uppercase tracking-widest py-4 justify-center">
                                    <Loader2 className="w-4 h-4 animate-spin" /> Loading...
                                </div>
                            )}
                            {loadError && !isLoading && (
                                <div className="bg-rose-50 border border-rose-100 text-rose-600 rounded-2xl p-4 text-[10px] font-black uppercase tracking-widest">
                                    {loadError}
                                </div>
                            )}
                            {checks.map(check => {
                                const passed = check.open === 0;
                                return (
                                <div key={check.key} className="flex items-center justify-between p-4 bg-slate-50/50 rounded-2xl border border-gray-50 group">
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-white border border-gray-100 flex items-center justify-center text-slate-400 group-hover:text-indigo-500 transition-colors">
                                            {ICONS[check.key] ?? <ClipboardCheck className="w-4 h-4" />}
                                        </div>
                                        <span className="text-xs font-black text-slate-700 uppercase italic tracking-tight">{check.label}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded ${passed ? 'text-emerald-600 bg-emerald-50' : 'text-amber-600 bg-amber-50'}`}>{passed ? 'Clear' : `${check.open} open`}</span>
                                        {passed
                                            ? <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                            : <AlertCircle className="w-4 h-4 text-amber-500" />}
                                    </div>
                                </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="bg-slate-900 rounded-3xl p-6 text-white relative overflow-hidden">
                        <div className="flex items-center justify-between relative z-10">
                            <div className="space-y-1">
                                <h3 className="text-sm font-black uppercase italic tracking-widest">Handover Certificate</h3>
                                <p className="text-[8px] text-slate-400 font-bold uppercase tracking-widest">
                                    {isSigned
                                        ? `Signed by ${cert?.clientSignatory ?? ''}`
                                        : cert
                                            ? 'Handover started - awaiting client signature'
                                            : state?.handoverReady ? 'Ready for Handover' : 'Blocked: clear open items first'}
                                </p>
                            </div>
                            <button onClick={printCertificate} disabled={!isSigned} title={isSigned ? 'Print / save the certificate' : 'Available once signed'} className="p-2 hover:bg-slate-800 rounded-lg text-slate-400 disabled:opacity-40">
                                <Download className="w-4 h-4" />
                            </button>
                        </div>
                        <button
                            onClick={initiate}
                            disabled={busy || !!cert || !state?.handoverReady}
                            className="w-full mt-8 relative z-10 text-center py-8 border border-dashed border-slate-700 rounded-2xl bg-white/5 group hover:bg-white/10 transition-all disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <FileSignature className="w-8 h-8 mx-auto text-slate-500 group-hover:text-white transition-colors" />
                            <p className="text-[10px] font-black text-slate-500 mt-4 uppercase tracking-[0.2em] group-hover:text-slate-300">
                                {cert ? 'Sign-off initialized' : 'Click to Initialize Sign-off'}
                            </p>
                        </button>
                    </div>
                </div>

                {/* Status and Summary */}
                <div className="space-y-6">
                    {!isSigned ? (
                        <div className="bg-white rounded-3xl border-2 border-slate-950 p-8 shadow-2xl relative">
                            <div className="absolute -top-3 left-6 px-3 bg-slate-900 text-white text-[8px] font-black uppercase tracking-widest">Action Required</div>
                            <h2 className="text-xl font-black text-slate-900 leading-tight uppercase italic tracking-tighter">Client Acceptance & Handover</h2>
                            <p className="text-xs text-slate-500 font-bold mt-4 leading-relaxed uppercase tracking-wider">
                                By signing this document, the client agrees that all deliverables are met, installation is verified, and the project is officially closed.
                            </p>

                            <div className="mt-8 space-y-4">
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Signatory Name</label>
                                    <input type="text" value={signatory} onChange={(e) => setSignatory(e.target.value)} className="w-full bg-slate-50 border border-gray-100 rounded-xl p-3 text-xs font-bold outline-none focus:border-indigo-500" placeholder="e.g. John Doe" />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Official Title</label>
                                    <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full bg-slate-50 border border-gray-100 rounded-xl p-3 text-xs font-bold outline-none focus:border-indigo-500" placeholder="e.g. Operations Manager" />
                                </div>
                                <button
                                    onClick={sign}
                                    disabled={busy || !state?.handoverReady}
                                    className="disabled:opacity-50 disabled:cursor-not-allowed w-full py-4 bg-slate-900 text-white rounded-2xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg shadow-slate-200 mt-6 hover:scale-[1.02] transition-all"
                                >
                                    <FileSignature className="w-4 h-4" /> Generate Final Sign-off
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="bg-emerald-600 rounded-3xl p-8 text-white shadow-2xl shadow-emerald-100 text-center space-y-6 animate-in zoom-in-95 duration-500">
                            <div className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center mx-auto border-2 border-white/40">
                                <Trophy className="w-10 h-10" />
                            </div>
                            <div className="space-y-2">
                                <h1 className="text-3xl font-black uppercase italic tracking-tighter">SUCCESS!</h1>
                                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-100">Project Officially Closed</p>
                            </div>
                            <div className="pt-6 space-y-3">
                                <button onClick={printCertificate} className="w-full py-4 bg-white text-emerald-600 rounded-2xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-emerald-50 transition-all">
                                    <Printer className="w-4 h-4" /> Print Handover Certificate
                                </button>
                                {cert?.signedAt && (
                                    <p className="text-[8px] font-black text-emerald-100 uppercase">
                                        Signed {dateTimeText(cert.signedAt)} by {cert.clientSignatory}, {cert.signatoryTitle}
                                    </p>
                                )}
                            </div>
                        </div>
                    )}

                    <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6">
                        <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Closure Summary</h4>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <div className="text-[8px] font-black text-slate-400 uppercase">Open Items</div>
                                <div className="text-lg font-black italic tracking-tighter">{checks.reduce((n, c) => n + (Number(c.open) || 0), 0)}</div>
                            </div>
                            <div>
                                <div className="text-[8px] font-black text-slate-400 uppercase">Project Status</div>
                                <div className="text-lg font-black italic tracking-tighter uppercase">{state?.projectStatus ?? '-'}</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
