'use client';

import { dateText } from '@/lib/date-text';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams } from 'next/navigation';
import { AttachmentsService } from '@/services/attachments.service';
import { apiErrorMessage, pmDesignAssets } from '@/services/pm-execution.service';
import {
    Image as ImageIcon,
    FileText,
    Download,
    History,
    MoreVertical,
    CheckCircle2,
    Clock,
    AlertCircle,
    Maximize2,
    Filter,
    Plus,
} from 'lucide-react';
import { openUrl } from '@/lib/safe-url';

interface DesignAsset {
    id: string;
    fileName: string;
    category: 'drawing' | 'render';
    version: number;
    uploadDate: string;
    status: 'pending' | 'approved' | 'rejected';
    thumbnailUrl?: string;
    fileUrl: string;
    comments?: string | null;
    isLatest: boolean;
}

export default function DesignAssetGallery() {
    const { id } = useParams() as { id: string };
    const [assets, setAssets] = useState<DesignAsset[]>([]);
    const [filter, setFilter] = useState<'all' | 'drawing' | 'render'>('all');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [busy, setBusy] = useState(false);
    const [historyOf, setHistoryOf] = useState<string | null>(null);
    const [menuFor, setMenuFor] = useState<string | null>(null);
    const [uploadCategory, setUploadCategory] = useState<'drawing' | 'render'>('drawing');
    const fileInput = useRef<HTMLInputElement>(null);

    const load = useCallback(async () => {
        try {
            setLoading(true);
            const rows = await pmDesignAssets.list(id);
            setAssets(rows.map((r) => ({
                id: r.id,
                fileName: r.fileName || '',
                category: r.category || 'drawing',
                version: r.version ?? 1,
                uploadDate: r.uploadDate || '',
                status: r.status || 'pending',
                thumbnailUrl: r.thumbnailUrl ?? undefined,
                fileUrl: r.fileUrl || '',
                comments: r.comments,
                isLatest: r.isLatest ?? true,
            })));
            setError(null);
        } catch (e) {
            setError(apiErrorMessage(e, 'Failed to load design assets'));
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => { load(); }, [load]);

    /** Store the file in the attachments module, then register it (same name = new revision). */
    const upload = async (files: FileList | null) => {
        const file = files?.[0];
        if (!file) return;
        setBusy(true);
        try {
            const stored = await AttachmentsService.upload(file, 'pm-design-asset', id);
            const url = AttachmentsService.downloadUrl(stored.id);
            await pmDesignAssets.create({
                projectId: id,
                fileName: file.name,
                category: uploadCategory,
                fileUrl: url,
                thumbnailUrl: (file.type ?? '').startsWith('image/') ? url : null,
            });
            await load();
        } catch (e) {
            setError(apiErrorMessage(e, 'Upload failed'));
        } finally {
            setBusy(false);
            if (fileInput.current) fileInput.current.value = '';
        }
    };

    const startUpload = (category: 'drawing' | 'render') => {
        setUploadCategory(category);
        fileInput.current?.click();
    };

    const review = async (asset: DesignAsset, status: 'approved' | 'rejected') => {
        const comments = window.prompt(status === 'approved' ? 'Approval comments (optional)' : 'Reason for rejection');
        if (comments === null) return;
        if (status === 'rejected' && !comments.trim()) {
            setError('A rejection needs a reason.');
            return;
        }
        setMenuFor(null);
        try {
            await pmDesignAssets.update(asset.id, { status, comments: comments || asset.comments || null });
            await load();
        } catch (e) {
            setError(apiErrorMessage(e, 'Could not update the asset'));
        }
    };

    const download = (asset: DesignAsset) => {
        if (!asset.fileUrl) return;
        const link = document.createElement('a');
        link.href = asset.fileUrl;
        link.download = asset.fileName;
        link.click();
    };

    const history = historyOf
        ? assets.filter((a) => a.fileName === historyOf).sort((a, b) => b.version - a.version)
        : [];

    const latest = assets.filter(a => a.isLatest);
    const filteredAssets = filter === 'all' ? latest : latest.filter(a => a.category === filter);

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'approved': return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
            case 'rejected': return <AlertCircle className="w-4 h-4 text-rose-500" />;
            default: return <Clock className="w-4 h-4 text-amber-500" />;
        }
    };

    return (
        <div className="w-full space-y-4 px-3 py-2">
            {error && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-2 rounded-lg">{error}</div>
            )}
            {loading && (
                <div className="bg-slate-50 border border-slate-200 text-slate-500 text-xs font-bold px-4 py-2 rounded-lg">Loading assets…</div>
            )}
            {/* Header */}
            <div className="flex items-center justify-between bg-white p-4 rounded-xl shadow-sm border border-gray-100">
                <div>
                    <h1 className="text-xl font-black text-gray-900 leading-none">Design Assets & Drawings</h1>
                    <p className="text-xs text-gray-400 font-bold mt-1">Project ID: {id}</p>
                </div>
                <div className="flex gap-2">
                    <div className="flex bg-gray-100 p-1 rounded-lg">
                        <button
                            onClick={() => setFilter('all')}
                            className={`px-3 py-1.5 rounded-md text-[10px] font-black uppercase transition-all ${filter === 'all' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'}`}
                        >
                            All
                        </button>
                        <button
                            onClick={() => setFilter('drawing')}
                            className={`px-3 py-1.5 rounded-md text-[10px] font-black uppercase transition-all ${filter === 'drawing' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'}`}
                        >
                            Drawings
                        </button>
                        <button
                            onClick={() => setFilter('render')}
                            className={`px-3 py-1.5 rounded-md text-[10px] font-black uppercase transition-all ${filter === 'render' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'}`}
                        >
                            Renders
                        </button>
                    </div>
                    <input ref={fileInput} type="file" className="hidden" onChange={(e) => upload(e.target.files)} />
                    <button
                        onClick={() => startUpload(filter === 'render' ? 'render' : 'drawing')}
                        disabled={busy}
                        className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-lg shadow-blue-200 hover:bg-blue-700 transition-all disabled:opacity-50"
                    >
                        <Plus className="w-4 h-4" />
                        {busy ? 'Uploading…' : filter === 'render' ? 'Upload Render' : 'Upload Drawing'}
                    </button>
                </div>
            </div>

            {/* Gallery Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
                {filteredAssets.map(asset => (
                    <div key={asset.id} className="bg-white rounded-xl shadow-sm border border-gray-100 group overflow-hidden hover:shadow-md transition-all">
                        {/* Preview Area */}
                        <div className="aspect-video bg-gray-50 relative flex items-center justify-center overflow-hidden border-b border-gray-50">
                            {asset.thumbnailUrl ? (
                                <img src={asset.thumbnailUrl} alt={asset.fileName} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                            ) : (
                                <div className="flex flex-col items-center gap-2 text-gray-300">
                                    {asset.category === 'drawing' ? <FileText className="w-12 h-12" /> : <ImageIcon className="w-12 h-12" />}
                                    <span className="text-[10px] font-black uppercase tracking-widest">{(asset.fileName ?? '').split('.').pop()}</span>
                                </div>
                            )}
                            <div className="absolute top-2 left-2 flex gap-1">
                                <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase bg-white border shadow-sm ${asset.category === 'drawing' ? 'text-purple-600 border-purple-100' : 'text-blue-600 border-blue-100'}`}>
                                    {asset.category}
                                </span>
                                {asset.isLatest && (
                                    <span className="px-2 py-0.5 rounded text-[8px] font-black uppercase bg-blue-600 text-white shadow-sm">
                                        Latest
                                    </span>
                                )}
                            </div>
                            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-all flex items-center justify-center gap-3 opacity-0 group-hover:opacity-100">
                                <button onClick={() => asset.fileUrl && openUrl(asset.fileUrl, '_blank', 'noopener')} disabled={!asset.fileUrl} title="Open" className="p-2 bg-white text-blue-600 rounded-lg shadow-lg hover:scale-110 transition-transform"><Maximize2 className="w-4 h-4" /></button>
                                <button onClick={() => download(asset)} disabled={!asset.fileUrl} title="Download" className="p-2 bg-white text-blue-600 rounded-lg shadow-lg hover:scale-110 transition-transform"><Download className="w-4 h-4" /></button>
                            </div>
                        </div>

                        {/* Info Area */}
                        <div className="p-3">
                            <div className="flex justify-between items-start gap-2">
                                <div className="flex-1 min-w-0">
                                    <h3 className="text-sm font-bold text-gray-900 truncate" title={asset.fileName}>{asset.fileName}</h3>
                                    <p className="text-[10px] text-gray-400 font-bold mt-0.5 flex items-center gap-1.5">
                                        Version {asset.version} • {dateText(asset.uploadDate)}
                                    </p>
                                </div>
                                <div className="flex flex-col items-end gap-1.5">
                                    {getStatusIcon(asset.status)}
                                </div>
                            </div>

                            {asset.comments && (
                                <div className="mt-2 p-2 bg-gray-50 rounded-lg text-[10px] text-gray-600 italic border border-gray-100 line-clamp-2">
                                    "{asset.comments}"
                                </div>
                            )}

                            <div className="mt-3 pt-3 border-t border-gray-50 flex items-center justify-between">
                                <button onClick={() => setHistoryOf(asset.fileName)} className="flex items-center gap-1.5 text-[10px] font-black text-gray-500 hover:text-blue-600 transition-colors">
                                    <History className="w-3 h-3" />
                                    Revision History
                                </button>
                                <div className="relative">
                                    <button onClick={() => setMenuFor(menuFor === asset.id ? null : asset.id)} title="Actions" className="p-1 text-gray-400 hover:bg-gray-100 rounded transition-colors"><MoreVertical className="w-4 h-4" /></button>
                                    {menuFor === asset.id && (
                                        <div className="absolute right-0 bottom-7 z-10 w-44 bg-white border border-gray-200 rounded-lg shadow-lg text-xs font-bold">
                                            <button onClick={() => review(asset, 'approved')} disabled={asset.status === 'approved'} className="block w-full text-left px-3 py-2 hover:bg-gray-50 disabled:opacity-40">Approve</button>
                                            <button onClick={() => review(asset, 'rejected')} disabled={asset.status === 'rejected'} className="block w-full text-left px-3 py-2 hover:bg-gray-50 disabled:opacity-40">Reject</button>
                                            <button onClick={() => { setMenuFor(null); startUpload(asset.category); }} className="block w-full text-left px-3 py-2 hover:bg-gray-50">Upload new revision</button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
            {historyOf && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
                    <div className="bg-white rounded-xl w-full max-w-lg p-4 space-y-3">
                        <div className="flex justify-between items-center">
                            <h2 className="text-lg font-black text-gray-900">Revisions of {historyOf}</h2>
                            <button onClick={() => setHistoryOf(null)} className="text-gray-500">✕</button>
                        </div>
                        <ul className="divide-y divide-gray-100">
                            {history.map((rev) => (
                                <li key={rev.id} className="py-2 flex items-center justify-between text-sm">
                                    <span className="flex items-center gap-2">
                                        {getStatusIcon(rev.status)} Version {rev.version}
                                        {rev.isLatest && <span className="text-[10px] font-black text-blue-600 uppercase">Latest</span>}
                                    </span>
                                    <span className="flex items-center gap-3 text-xs text-gray-500">
                                        {rev.uploadDate ? dateText(rev.uploadDate) : ''}
                                        <button onClick={() => download(rev)} disabled={!rev.fileUrl} className="text-blue-600 disabled:opacity-40"><Download className="w-4 h-4" /></button>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            )}
            {!loading && filteredAssets.length === 0 && (
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-10 text-center text-xs font-bold text-gray-400">
                    No design assets found.
                </div>
            )}
        </div>
    );
}
