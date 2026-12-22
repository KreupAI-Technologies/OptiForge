'use client';

import { dateText } from '@/lib/date-text';
import React, { useState, useEffect, useRef } from 'react';
import {
    FileText,
    Download,
    Eye,
    History,
    CheckCircle2,
    ArrowLeft,
    Layers,
    Scissors,
    Loader2
} from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { projectManagementService } from '@/services/ProjectManagementService';
import { AttachmentsService } from '@/services/attachments.service';
import { apiErrorMessage, pmNesting } from '@/services/pm-execution.service';
import { openUrl } from '@/lib/safe-url';

interface NestingAsset {
    id: string;
    name: string;
    type: string;
    date: string;
    status: string;
    rev: string;
    attachmentId?: string;
}

export default function NestingGallery() {
    const params = useParams();
    const id = String(params?.id ?? '');
    const projectId = id;

    const [assets, setAssets] = useState<NestingAsset[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [reload, setReload] = useState(0);
    const [busy, setBusy] = useState(false);
    const [historyOf, setHistoryOf] = useState<string | null>(null);
    const fileInput = useRef<HTMLInputElement>(null);
    const router = useRouter();

    const fileType = (name: string) => {
        const ext = name.split('.').pop()?.toLowerCase() ?? '';
        if (['dxf', 'nc', 'lst', 'json', 'geo'].includes(ext)) return 'Laser Nesting';
        if (['dwg', 'pdf', 'step', 'stp'].includes(ext)) return 'Fabrication Drawing';
        return ext.toUpperCase() || 'File';
    };

    const upload = async (files: FileList | null) => {
        const file = files?.[0];
        if (!file) return;
        setBusy(true);
        try {
            const stored = await AttachmentsService.upload(file, 'pm-nesting', projectId);
            await pmNesting.add(projectId, { fileName: file.name, fileType: fileType(file.name), attachmentId: stored.id });
            setReload((n) => n + 1);
        } catch (e) {
            setLoadError(apiErrorMessage(e, 'Upload failed'));
        } finally {
            setBusy(false);
            if (fileInput.current) fileInput.current.value = '';
        }
    };

    const open = (asset: NestingAsset, download: boolean) => {
        if (!asset.attachmentId) return;
        const url = AttachmentsService.downloadUrl(asset.attachmentId);
        if (!download) { openUrl(url, '_blank', 'noopener'); return; }
        const link = document.createElement('a');
        link.href = url;
        link.download = asset.name;
        link.click();
    };

    const approve = async (asset: NestingAsset) => {
        try {
            await pmNesting.setStatus(asset.id, 'approved');
            setReload((n) => n + 1);
        } catch (e) {
            setLoadError(apiErrorMessage(e, 'Could not approve'));
        }
    };

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            if (!projectId) { setIsLoading(false); return; }
            setIsLoading(true);
            setLoadError(null);
            try {
                const raw = await projectManagementService.getProductionNesting(projectId);
                const mapped: NestingAsset[] = (raw || []).map((r: any, idx: number) => ({
                    id: String(r.id ?? r.nestingId ?? idx + 1),
                    name: r.name ?? r.fileName ?? r.file ?? r.title ?? 'Untitled',
                    type: r.type ?? r.assetType ?? r.category ?? 'Laser Nesting',
                    date: r.date ?? r.uploadedAt ?? r.createdAt ?? '',
                    status: r.status ?? 'In Rev',
                    rev: String(r.rev ?? r.revision ?? r.version ?? '1.0'),
                    attachmentId: r.metadata?.attachmentId,
                }));
                if (!cancelled) setAssets(mapped);
            } catch (e) {
                if (!cancelled) {
                    setLoadError(e instanceof Error ? e.message : 'Failed to load');
                    setAssets([]);
                }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
    }, [projectId, reload]);

    const visible = assets.filter((a) => a.status !== 'obsolete');
    const history = historyOf ? assets.filter((a) => a.name === historyOf) : [];

    return (
        <div className="w-full space-y-4 px-3 py-4">
            <div className="flex items-center gap-4 mb-2">
                <button onClick={() => router.back()} className="p-2 hover:bg-slate-100 rounded-full transition-all">
                    <ArrowLeft className="w-5 h-5 text-slate-600" />
                </button>
                <div>
                    <h1 className="text-xl font-black text-slate-900 leading-none uppercase italic tracking-tighter">Manufacturing Assets</h1>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Nesting & Fabrication Drawings | Phase 5.3</p>
                </div>
            </div>

            {isLoading && (
                <div className="flex items-center gap-2 text-slate-400 text-xs font-black uppercase tracking-widest py-8 justify-center">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading assets...
                </div>
            )}
            {loadError && !isLoading && (
                <div className="bg-rose-50 border border-rose-100 text-rose-600 rounded-2xl p-4 text-[10px] font-black uppercase tracking-widest">
                    {loadError}
                </div>
            )}
            {!isLoading && !loadError && visible.length === 0 && (
                <div className="bg-slate-50 border border-gray-100 text-slate-400 rounded-2xl p-6 text-center text-[10px] font-black uppercase tracking-widest">
                    No manufacturing assets found
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visible.map((asset) => (
                    <div key={asset.id} className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-start gap-4 hover:shadow-xl hover:shadow-slate-100 transition-all group">
                        <div className="w-16 h-16 bg-slate-900 rounded-2xl flex items-center justify-center text-white shrink-0 group-hover:scale-110 transition-transform">
                            {asset.type.includes('Laser') ? <Scissors className="w-8 h-8" /> : <Layers className="w-8 h-8" />}
                        </div>
                        <div className="flex-1 space-y-3">
                            <div>
                                <div className="flex justify-between items-start">
                                    <span className="text-[10px] font-black text-indigo-600 uppercase tracking-widest">{asset.type}</span>
                                    <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded ${asset.status === 'Approved' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
                                        }`}>Rev {asset.rev} • {asset.status}</span>
                                </div>
                                <h3 className="text-sm font-black text-slate-900 truncate mt-1">{asset.name}</h3>
                                <p className="text-[10px] text-slate-400 font-bold mt-1">Uploaded: {asset.date}</p>
                            </div>

                            <div className="flex gap-2">
                                <button onClick={() => open(asset, false)} disabled={!asset.attachmentId} className="flex-1 py-2 bg-slate-50 text-slate-600 rounded-lg text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-slate-900 hover:text-white transition-all disabled:opacity-40">
                                    <Eye className="w-3.5 h-3.5" /> View
                                </button>
                                <button onClick={() => open(asset, true)} disabled={!asset.attachmentId} className="flex-1 py-2 bg-slate-50 text-slate-600 rounded-lg text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-slate-900 hover:text-white transition-all disabled:opacity-40">
                                    <Download className="w-3.5 h-3.5" /> Download
                                </button>
                                {asset.status === 'pending' && (
                                    <button onClick={() => approve(asset)} title="Approve for production" className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-lg flex items-center justify-center hover:bg-emerald-100 transition-all">
                                        <CheckCircle2 className="w-4 h-4" />
                                    </button>
                                )}
                                <button onClick={() => setHistoryOf(asset.name)} title="Revision history" className="w-10 h-10 bg-slate-50 text-slate-400 rounded-lg flex items-center justify-center hover:bg-slate-100 transition-all">
                                    <History className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Sync Alert */}
            <div className="bg-indigo-600 p-6 rounded-3xl text-white shadow-xl shadow-indigo-100 flex items-center justify-between">
                <div className="space-y-1">
                    <h4 className="text-sm font-black uppercase italic tracking-tighter">Nesting Programs</h4>
                    <p className="text-[10px] text-indigo-100 font-bold uppercase tracking-widest">Upload the nesting / fabrication file exported from the nesting station. Same file name = next revision.</p>
                </div>
                <input ref={fileInput} type="file" className="hidden" onChange={(e) => upload(e.target.files)} />
                <button onClick={() => fileInput.current?.click()} disabled={busy} className="px-6 py-3 bg-white/20 hover:bg-white/30 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-50">
                    {busy ? 'Uploading…' : 'Upload File'}
                </button>
            </div>
            {historyOf && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
                    <div className="bg-white rounded-2xl w-full max-w-md p-4 space-y-3">
                        <div className="flex justify-between items-center">
                            <h2 className="text-sm font-black text-slate-900 uppercase">Revisions of {historyOf}</h2>
                            <button onClick={() => setHistoryOf(null)} className="text-slate-400">✕</button>
                        </div>
                        {history.map((h) => (
                            <div key={h.id} className="flex items-center justify-between text-xs font-bold border-t border-gray-100 pt-2">
                                <span>Rev {h.rev} · {h.status}</span>
                                <span className="flex items-center gap-3 text-slate-400">
                                    {h.date ? dateText(h.date) : ''}
                                    <button onClick={() => open(h, true)} disabled={!h.attachmentId} className="text-indigo-600 disabled:opacity-40"><Download className="w-4 h-4" /></button>
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
