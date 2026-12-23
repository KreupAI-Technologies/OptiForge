'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import {
    CheckCircle,
    XCircle,
    FileText,
    Shield,
    Download,
    Eye,
    PenTool,
    MessageCircle,
    Lock,
    Loader2
} from 'lucide-react';
import { designVerificationService } from '@/services/DesignVerificationService';
import { changeOrdersService } from '@/services/project-change-orders.service';
import { openUrl } from '@/lib/safe-url';

export default function ClientApprovalPortal() {
    const { projectId, token } = useParams() as { projectId: string, token: string };
    const [status, setStatus] = useState<'review' | 'success' | 'reject'>('review');
    const [approval, setApproval] = useState<any | null>(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [rejectComments, setRejectComments] = useState('');

    useEffect(() => {
        if (!token) return;
        let cancelled = false;
        designVerificationService
            .getApprovalByToken(token)
            .then((data) => {
                if (cancelled) return;
                setApproval(data);
                if (data?.status === 'APPROVED') setStatus('success');
                else if (data?.status === 'REJECTED') setStatus('reject');
            })
            .catch(() => { /* keep review view; token may be invalid */ })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [token]);

    /** Opens the drawing under review (the shared attachment store). */
    const openDrawing = () => {
        if (approval?.attachmentId) openUrl(changeOrdersService.fileUrl(String(approval.attachmentId)), '_blank', 'noopener');
    };

    const handleApprove = async () => {
        setSubmitting(true);
        try {
            await designVerificationService.submitApproval({ token, status: 'APPROVED' });
            setStatus('success');
        } catch {
            alert('Failed to submit approval. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleReject = async () => {
        setSubmitting(true);
        try {
            await designVerificationService.submitApproval({ token, status: 'REJECTED', comments: rejectComments });
            setStatus('reject');
        } catch {
            alert('Failed to submit request. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center">
                <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50 flex flex-col">
            {/* Branded Header */}
            <div className="bg-white border-b border-gray-100 p-3 flex flex-col items-center">
                <div className="text-xl font-semibold text-slate-900 leading-none flex items-center gap-2">
                    <Shield className="w-4 h-4 text-blue-600" />
                    OptiForge <span className="text-gray-400 font-semibold border-l pl-2 border-gray-200">Client Portal</span>
                </div>
            </div>

            <main className="flex-1 max-w-4xl w-full mx-auto p-3 md:p-3 space-y-2">
                {status === 'review' ? (
                    <>
                        {/* Approval Header */}
                        <div className="text-center space-y-2">
                            <h1 className="text-xl font-semibold text-gray-900 leading-tight">Review & Approval Required</h1>
                            <p className="text-sm text-gray-400 font-semibold">Project: Industrial Kitchen 2026-B</p>
                        </div>

                        {/* Document Preview Card */}
                        <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
                            <div className="bg-slate-900 p-3 text-white flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="flex-shrink-0 text-gray-400">
                                        <FileText className="h-4 w-4" />
                                    </div>
                                    <div>
                                        <div className="text-sm font-semibold italic">Kitchen_Layout_v3.dwg</div>
                                        <div className="text-xs text-blue-300 font-semibold">Final Submittal for Production</div>
                                    </div>
                                </div>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={openDrawing}
                                    disabled={!approval?.attachmentId}
                                    title={approval?.attachmentId ? 'Download the drawing' : 'No drawing is attached to this request'}
                                >
                                    <Download />
                                </Button>
                            </div>

                            <div className="aspect-[16/10] bg-slate-100 flex items-center justify-center relative group">
                                <img
                                    src="https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=1200&q=80"
                                    className="w-full h-full object-cover blur-[2px] opacity-40"
                                />
                                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                                    <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center animate-pulse">
                                        <Eye className="w-5 h-5 text-blue-600" />
                                    </div>
                                    <Button size="sm" onClick={openDrawing} disabled={!approval?.attachmentId}>
                                        Click to Preview Full Drawing
                                    </Button>
                                </div>
                            </div>

                            <div className="p-3 bg-blue-50/30">
                                <h3 className="text-xs font-semibold text-blue-600 mb-2">Project Team Note</h3>
                                <p className="text-sm text-slate-700 italic border-l-4 border-blue-400 pl-4 py-1 leading-relaxed">
                                    "Dear Client, please review the final placement of the electrical conduits and the drainage slope. Once approved, we will begin the stainless steel fabrication process."
                                </p>
                            </div>
                        </div>

                        {/* Signature Pad Section */}
                        <div className="bg-white rounded-lg border border-gray-100 p-3 space-y-2">
                            <div className="flex flex-col items-center gap-2">
                                <div className="text-xs font-semibold text-gray-400">Formal Authorization</div>
                                <h2 className="text-base font-semibold text-gray-900 italic">Sign to Approve</h2>
                            </div>

                            <div className="border-4 border-dashed border-gray-100 rounded-lg h-48 bg-gray-50/50 flex flex-col items-center justify-center gap-3 group hover:border-blue-100 cursor-crosshair">
                                <PenTool className="w-5 h-5 text-gray-200 group-hover:text-blue-300 transition-colors" />
                                <span className="text-xs font-semibold text-gray-300 group-hover:text-blue-400 italic">Sign here...</span>
                            </div>

                            <div className="flex flex-col md:flex-row gap-3">
                                <button
                                    onClick={() => setStatus('reject')}
                                    disabled={submitting}
                                    className="flex-1 flex items-center justify-center gap-2 border-2 border-rose-200 text-rose-600 py-4 rounded-lg font-semibold text-sm hover:bg-rose-50 disabled:opacity-50 capitalize"
                                >
                                    <XCircle className="w-4 h-4" />
                                    Request Changes
                                </button>
                                <button
                                    onClick={handleApprove}
                                    disabled={submitting}
                                    className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 text-white py-4 rounded-lg font-semibold text-sm hover:bg-emerald-700 disabled:opacity-50 capitalize"
                                >
                                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                                    Sign & Approve
                                </button>
                            </div>

                            <div className="flex items-center justify-center gap-2 text-xs font-semibold text-gray-400">
                                <Lock className="w-3.5 h-3.5" />
                                This is a legally binding electronic signature via OptiForge ID
                            </div>
                        </div>
                    </>
                ) : status === 'success' ? (
                    <div className="bg-white rounded-lg border border-gray-100 p-3 text-center space-y-2 animate-in zoom-in-95 duration-500">
                        <div>
                            <h2 className="text-base font-semibold text-gray-900 leading-none">Drawing Approved!</h2>
                            <p className="text-gray-500 mt-3 font-medium max-w-sm mx-auto">Thank you for your response. Our production team has been notified and will proceed with fabrication.</p>
                        </div>
                        <div className="pt-3">
                            <div className="inline-flex items-center gap-2 text-xs font-semibold text-gray-400 border border-gray-100 px-1.5 py-0.5 rounded capitalize">
                                Reference ID: LOG-V3-{Date.now().toString().slice(-6)}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="bg-white rounded-lg border border-gray-100 p-3 text-center space-y-3 animate-in zoom-in-95 duration-500">
                        <h2 className="text-base font-semibold text-gray-900 leading-none italic">Revisions Requested</h2>
                        <div className="pt-3 max-w-md mx-auto">
                            <textarea
                                placeholder="Tell us what needs to be changed..."
                                value={rejectComments}
                                onChange={(e) => setRejectComments(e.target.value)}
                                disabled={approval?.status === 'REJECTED'}
                                className="py-1.5 w-full bg-slate-50 disabled:opacity-60 rounded border border-gray-300 px-2 text-sm"
                            />
                        </div>
                        <Button
                            variant="outline"
                            onClick={handleReject}
                            disabled={submitting || approval?.status === 'REJECTED'}
                        >
                            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                            {approval?.status === 'REJECTED' ? 'Revision Request Submitted' : 'Submit Revision Request'}
                        </Button>
                    </div>
                )}
            </main>

            <footer className="p-3 text-center text-xs font-semibold text-gray-400 space-y-2 capitalize">
                <div className="flex items-center justify-center gap-3">
                    <span>Legal</span>
                    <span>Privacy</span>
                    <span>OptiForge © 2026</span>
                </div>
            </footer>
        </div>
    );
}
