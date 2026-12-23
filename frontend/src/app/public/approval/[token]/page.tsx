'use client';

import { buttonVariants } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { designVerificationService } from '@/services/DesignVerificationService';
import { HandoverService } from '@/services/HandoverService';
import { SignatureCanvas } from '@/components/ui/SignatureCanvas';
import { FileText, PenTool, CheckCircle2, Clock, Download, Eye, ChevronRight } from 'lucide-react';
import { openUrl } from '@/lib/safe-url';

export default function ClientApprovalPortal() {
    const { token } = useParams() as { token: string };
    const searchParams = useSearchParams();
    const type = searchParams.get('type') || 'design'; // 'design' or 'handover'

    const [approvalData, setApprovalData] = useState<any>(null);
    const [isSigned, setIsSigned] = useState(false);
    const [clientName, setClientName] = useState('');
    const [clientTitle, setClientTitle] = useState('');
    const [signatureData, setSignatureData] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (token) {
            loadApproval();
        }
    }, [token]);

    const loadApproval = async () => {
        try {
            if (type === 'handover') {
                // For handover, the token would be the certificate ID (simulation)
                const data = await HandoverService.getCertificate(token);
                setApprovalData(data);
                if (data.status === 'signed') setIsSigned(true);
            } else {
                const data = await designVerificationService.getApprovalByToken(token);
                setApprovalData(data);
                if (data.status === 'APPROVED') setIsSigned(true);
            }
        } catch (err) {
            setError('Invalid or expired approval link');
        } finally {
            setLoading(false);
        }
    };

    const handleSignOff = async () => {
        if (!clientName) return alert('Please enter your name');
        if (!signatureData) return alert('Please provide your signature');

        try {
            if (type === 'handover') {
                await HandoverService.signHandover(approvalData.id, clientName, clientTitle, signatureData);
            } else {
                await designVerificationService.submitApproval({
                    token,
                    status: 'APPROVED',
                    comments: `Signed by ${clientName}${clientTitle ? `, ${clientTitle}` : ''}`
                });
            }
            setIsSigned(true);
        } catch (err) {
            alert('Failed to submit approval');
        }
    };

    if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50 font-semibold italic text-slate-400">Loading Secure Portal...</div>;
    if (error) return <div className="min-h-screen flex items-center justify-center bg-slate-50 font-semibold italic text-rose-500 capitalize">{error}</div>;

    const asset = {
        name: type === 'handover' ? 'Project Handover Certificate' : (approvalData?.attachment?.fileName || 'Technical Drawing'),
        type: type === 'handover' ? 'Final Acceptance' : (approvalData?.attachment?.category || 'Project Document'),
        ref: type === 'handover' ? approvalData?.id?.substring(0, 8).toUpperCase() : (approvalData?.id?.substring(0, 8).toUpperCase() || 'DWG-REF'),
        date: dateText(approvalData?.createdAt) || 'N/A'
    };

    return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-3">
            <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-2">
                {/* Left Side: Document Preview */}
                <div className="bg-white rounded-[40px] border border-gray-100 overflow-hidden flex flex-col">
                    <div className="p-3 bg-slate-900 text-white flex justify-between items-center">
                        <div>
                            <h1 className="text-xl font-semibold italic capitalize">
                                {type === 'handover' ? 'Final Handover' : 'Document Review'}
                            </h1>
                            <p className="text-xs text-slate-400 font-semibold mt-1 capitalize">{approvalData?.project?.name || 'Manufacturing Project'}</p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <FileText className="h-4 w-4" />
                        </div>
                    </div>

                    <div className="flex-1 p-3 flex flex-col items-center justify-center text-center space-y-2">
                        <div className="flex-shrink-0 text-gray-400">
                            <Eye className="h-4 w-4" />
                        </div>
                        <div className="space-y-2">
                            <h3 className="text-sm font-semibold text-slate-900 italic capitalize">{asset.name}</h3>
                            <div className="flex items-center justify-center gap-3">
                                <span className="text-xs font-semibold text-slate-400 capitalize">{asset.ref}</span>
                                <span className="w-1 h-1 bg-slate-200 rounded-full"></span>
                                <span className="text-xs font-semibold text-slate-400 capitalize">{asset.date}</span>
                            </div>
                        </div>
                        {type === 'design' && (
                            <a
                                href={approvalData?.attachment?.fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={buttonVariants({ variant: 'outline' })}
                            >
                                <Download /> Download Original File
                            </a>
                        )}
                        {type === 'handover' && (
                            <div className="p-3 bg-blue-50 rounded-lg border border-blue-100 text-left">
                                <p className="text-xs font-semibold text-blue-800 mb-1">Scope of Handover</p>
                                <p className="text-xs text-blue-600 font-medium">Installation completed, site cleaned, and tools returned. Joint inspection cleared.</p>
                            </div>
                        )}
                    </div>

                    <div className="p-3 bg-slate-50 border-t border-gray-100">
                        <div className="flex items-center gap-3 px-3 py-2 bg-amber-50 rounded-lg border border-amber-100">
                            <Clock className="w-4 h-4 text-amber-500" />
                            <p className="text-xs font-semibold text-amber-700 capitalize">
                                {!isSigned ? 'Action Required: Awaiting Sign-off' : `Status: ${type === 'handover' ? 'Signed' : 'Approved'}`}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Right Side: Approval Actions */}
                <div className="flex flex-col justify-center space-y-3">
                    {!isSigned ? (
                        <div className="bg-white rounded-[40px] p-3 border border-gray-100 space-y-3">
                            <div className="space-y-2">
                                <h2 className="text-base font-semibold text-slate-900 leading-none italic">Confirm & Approve</h2>
                                <p className="text-xs text-slate-500 font-semibold leading-relaxed capitalize">
                                    {type === 'handover'
                                        ? 'By signing, you accept the installation as complete and ready for billing.'
                                        : 'By signing, you authorize production to proceed based on these specifications.'}
                                </p>
                            </div>

                            <div className="space-y-3">
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1">
                                        <label className="text-xs font-semibold text-slate-400">Signatory Name</label>
                                        <input
                                            type="text"
                                            value={clientName}
                                            onChange={(e) => setClientName(e.target.value)}
                                            className="h-8 w-full bg-slate-50 rounded border border-gray-300 px-2 text-sm"
                                            placeholder="Full Name"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-xs font-semibold text-slate-400">Title / Position</label>
                                        <input
                                            type="text"
                                            value={clientTitle}
                                            onChange={(e) => setClientTitle(e.target.value)}
                                            className="h-8 w-full bg-slate-50 rounded border border-gray-300 px-2 text-sm"
                                            placeholder="e.g. Project Manager"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <label className="text-xs font-semibold text-slate-400">Digital Signature</label>
                                    <SignatureCanvas onSave={(data) => setSignatureData(data)} />
                                </div>
                            </div>

                            <button
                                onClick={handleSignOff}
                                disabled={!signatureData || !clientName}
                                className="w-full py-4 bg-indigo-600 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-3 hover:bg-indigo-700 disabled:opacity-50 disabled:bg-slate-400 capitalize"
                            >
                                <CheckCircle2 className="w-4 h-4" /> {type === 'handover' ? 'Finalize Handover' : 'Submit Approval'}
                            </button>
                        </div>
                    ) : (
                        <div className="rounded-[40px] p-3 text-center space-y-2 animate-in zoom-in-95 duration-500 bg-white border border-gray-200 text-gray-900">
                            <div className="space-y-2">
                                <h1 className="text-xl font-semibold italic capitalize">
                                    {type === 'handover' ? 'HANDED OVER' : 'APPROVED'}
                                </h1>
                                <p className="text-xs font-semibold text-gray-600 capitalize">Reference: {asset.ref}</p>
                            </div>
                            <p className="text-sm font-semibold text-gray-600 leading-relaxed px-4">
                                Thank you. The project team has been notified. You can now close this window.
                            </p>
                            {type === 'handover' && (
                                <button
                                    onClick={() => openUrl(approvalData?.certificateUrl)}
                                    className="w-full py-4 bg-white text-emerald-600 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 capitalize"
                                >
                                    <Download className="w-4 h-4" /> Download Certificate
                                </button>
                            )}
                        </div>
                    )}

                    <div className="flex items-center justify-center gap-3">
                        <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-emerald-500 rounded-full"></div>
                            <span className="text-xs font-semibold text-slate-400">SSL SECURED</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-slate-300 rounded-full"></div>
                            <span className="text-xs font-semibold text-slate-400">OPTIFORGE v3.1</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
