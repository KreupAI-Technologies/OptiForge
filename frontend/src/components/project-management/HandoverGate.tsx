'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldCheck, AlertCircle, CheckCircle2, ArrowRight, ClipboardList } from 'lucide-react';

export function HandoverGate({
    projectName,
    status,
    onInitiate,
    reviewHref,
}: {
    projectName: string;
    status: 'PENDING' | 'APPROVED';
    onInitiate: () => void;
    /** Where the open handover items are reviewed (the project's site survey / verification). */
    reviewHref: string;
}) {
    const checks = [
        { label: 'Work Award Confirmation', passed: true },
        { label: 'Detailed BOQ Uploaded', passed: true },
        { label: 'Client Contact Verified', passed: false },
        { label: 'Initial Site Survey Scheduled', passed: false },
    ];

    return (
        <div className="bg-white rounded-lg border-2 border-slate-900 p-3 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-3 opacity-5">
                <ShieldCheck className="w-5 h-5" />
            </div>

            <div className="relative z-10">
                <div className="flex items-center gap-3 mb-2">
                    <div>
                        <h2 className="text-base font-semibold text-slate-900 italic">Sales-to-Project Handover</h2>
                        <p className="text-xs text-slate-400 font-semibold">Mandatory Verification Gate | Phase 1.10</p>
                    </div>
                </div>

                <div className="space-y-2 mb-2">
                    {checks.map((check, idx) => (
                        <div key={idx} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-gray-100">
                            <div className="flex items-center gap-3">
                                <div className={`w-2 h-2 rounded-full ${check.passed ? 'bg-emerald-500' : 'bg-slate-300'}`}></div>
                                <span className="text-xs font-semibold text-slate-700 italic capitalize">{check.label}</span>
                            </div>
                            {check.passed ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            ) : (
                                <AlertCircle className="w-4 h-4 text-slate-300" />
                            )}
                        </div>
                    ))}
                </div>

                <div className="flex gap-3">
                    <Link
                        href={reviewHref}
                        className="flex-1 py-4 bg-slate-50 text-slate-500 hover:text-slate-700 rounded-lg text-xs font-semibold border border-gray-100 text-center"
                    >
                        Review Discrepancies
                    </Link>
                    <button
                        onClick={onInitiate}
                        className="flex-1 py-4 bg-slate-900 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 hover:bg-slate-800 capitalize"
                    >
                        Initiate Handover <ArrowRight className="w-4 h-4 text-indigo-400" />
                    </button>
                </div>
            </div>
        </div>
    );
}
