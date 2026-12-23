'use client';

import { Button } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  FileSignature,
  Award,
  DollarSign,
  Hammer,
  Printer,
  Download,
  Loader2,
  ClipboardCheck,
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
        <div className="p-3 max-w-4xl space-y-2">
            {/* Header */}
            <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-gray-100">
                <div className="flex items-center gap-3">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 leading-none italic">Project Finalization</h1>
                        <p className="text-xs text-gray-600 font-semibold mt-1">Phase 8.18-8.20 | Closure & Handover Portal</p>
                    </div>
                </div>
                {!isSigned ? (
                    <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 rounded-lg border border-amber-100">
                        <div className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-pulse"></div>
                        <span className="text-xs font-semibold text-amber-600 capitalize">{state?.handoverReady ? "Ready for Closure" : "Open Items Remaining"}</span>
                    </div>
                ) : (
                    <div className="flex items-center gap-2 px-3 py-2 bg-emerald-50 rounded-lg border border-emerald-100">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        <span className="text-xs font-semibold text-emerald-600">Project Completed</span>
                    </div>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {/* Closure Checklist */}
                <div className="space-y-2">
                    <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
                        <div className="p-3 bg-slate-50 border-b border-gray-100">
                            <h2 className="text-base font-semibold text-slate-500">Final Verification Checklist</h2>
                        </div>
                        <div className="p-3 space-y-2">
                            {isLoading && (
                                <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold py-2 justify-center capitalize">
                                    <Loader2 className="w-4 h-4 animate-spin" /> Loading...
                                </div>
                            )}
                            {loadError && !isLoading && (
                                <div className="bg-rose-50 border border-rose-100 text-rose-600 rounded-lg p-3 text-xs font-semibold capitalize">
                                    {loadError}
                                </div>
                            )}
                            {checks.map(check => {
                                const passed = check.open === 0;
                                return (
                                <div key={check.key} className="flex items-center justify-between p-3 bg-slate-50/50 rounded-lg border border-gray-50 group">
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-white border border-gray-100 flex items-center justify-center text-slate-400 group-hover:text-indigo-500 transition-colors">
                                            {ICONS[check.key] ?? <ClipboardCheck className="w-4 h-4" />}
                                        </div>
                                        <span className="text-xs font-semibold text-slate-700 italic capitalize">{check.label}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className={`text-xs font-semibold uppercase px-2 py-0.5 rounded ${passed ? 'text-emerald-600 bg-emerald-50' : 'text-amber-600 bg-amber-50'}`}>{passed ? 'Clear' : `${check.open} open`}</span>
                                        {passed
                                            ? <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                            : <AlertCircle className="w-4 h-4 text-amber-500" />}
                                    </div>
                                </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="bg-slate-900 rounded-lg p-3 text-gray-900 relative overflow-hidden">
                        <div className="flex items-center justify-between relative z-10">
                            <div className="space-y-1">
                                <h3 className="text-sm font-semibold italic">Handover Certificate</h3>
                                <p className="text-xs text-slate-400 font-semibold capitalize">
                                    {isSigned
                                        ? `Signed by ${cert?.clientSignatory ?? ''}`
                                        : cert
                                            ? 'Handover started - awaiting client signature'
                                            : state?.handoverReady ? 'Ready for Handover' : 'Blocked: clear open items first'}
                                </p>
                            </div>
                            <Button variant="ghost" size="icon" onClick={printCertificate} disabled={!isSigned} title={isSigned ? 'Print / save the certificate' : 'Available once signed'}>
                                <Download />
                            </Button>
                        </div>
                        <button
                            onClick={initiate}
                            disabled={busy || !!cert || !state?.handoverReady}
                            className="w-full mt-3 relative z-10 text-center py-8 border border-dashed border-slate-700 rounded-lg bg-gray-50 group hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <FileSignature className="w-4 h-4 mx-auto text-slate-500 group-hover:text-gray-900 transition-colors" />
                            <p className="text-xs font-semibold text-slate-500 mt-3 group-hover:text-slate-300 capitalize">
                                {cert ? 'Sign-off initialized' : 'Click to Initialize Sign-off'}
                            </p>
                        </button>
                    </div>
                </div>

                {/* Status and Summary */}
                <div className="space-y-3">
                    {!isSigned ? (
                        <div className="bg-white rounded-lg border-2 border-slate-950 p-3 relative">
                            <div className="absolute -top-3 left-6 px-3 bg-slate-900 text-gray-900 text-xs font-semibold">Action Required</div>
                            <h2 className="text-base font-semibold text-slate-900 leading-tight italic">Client Acceptance & Handover</h2>
                            <p className="text-xs text-slate-500 font-semibold mt-3 leading-relaxed">
                                By signing this document, the client agrees that all deliverables are met, installation is verified, and the project is officially closed.
                            </p>

                            <div className="mt-3 space-y-3">
                                <div className="space-y-1">
                                    <label className="text-xs font-semibold text-slate-400">Signatory Name</label>
                                    <input type="text" value={signatory} onChange={(e) => setSignatory(e.target.value)} className="h-8 w-full bg-slate-50 rounded border border-gray-300 px-2 text-sm" placeholder="e.g. John Doe" />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-xs font-semibold text-slate-400">Official Title</label>
                                    <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="h-8 w-full bg-slate-50 rounded border border-gray-300 px-2 text-sm" placeholder="e.g. Operations Manager" />
                                </div>
                                <button
                                    onClick={sign}
                                    disabled={busy || !state?.handoverReady}
                                    className="disabled:opacity-50 disabled:cursor-not-allowed w-full py-4 bg-slate-900 text-gray-900 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 mt-3 capitalize"
                                >
                                    <FileSignature className="w-4 h-4" /> Generate Final Sign-off
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="rounded-lg p-3 text-center space-y-2 animate-in zoom-in-95 duration-500 bg-white border border-gray-200 text-gray-900">
                            <div className="space-y-2">
                                <h1 className="text-xl font-semibold italic">Project closed</h1>
                                <p className="text-xs font-semibold text-gray-600">Project Officially Closed</p>
                            </div>
                            <div className="pt-3 space-y-2">
                                <button onClick={printCertificate} className="w-full py-4 bg-white text-emerald-600 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 hover:bg-emerald-50 capitalize">
                                    <Printer className="w-4 h-4" /> Print Handover Certificate
                                </button>
                                {cert?.signedAt && (
                                    <p className="text-xs font-semibold text-gray-600 capitalize">
                                        Signed {dateTimeText(cert.signedAt)} by {cert.clientSignatory}, {cert.signatoryTitle}
                                    </p>
                                )}
                            </div>
                        </div>
                    )}

                    <div className="bg-white rounded-lg border border-gray-100 p-3">
                        <h4 className="text-sm font-semibold text-slate-400 mb-2">Closure Summary</h4>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <div className="text-xs font-semibold text-slate-400">Open Items</div>
                                <div className="text-base font-semibold italic">{checks.reduce((n, c) => n + (Number(c.open) || 0), 0)}</div>
                            </div>
                            <div>
                                <div className="text-xs font-semibold text-slate-400">Project Status</div>
                                <div className="text-base font-semibold italic capitalize">{state?.projectStatus ?? '-'}</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
