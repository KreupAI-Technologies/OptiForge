'use client';

import { Button } from '@/components/ui/button';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FileText, Upload, Trash2, Eye, FileImage, Plus, Loader2 } from 'lucide-react';
import { AttachmentsService, type Attachment } from '@/services/attachments.service';
import { openUrl } from '@/lib/safe-url';

/**
 * Project documents kept in the attachments module. Files are linked to the
 * project as entityType "project-doc" (or "project-doc-<category>" when the
 * widget is scoped to a category, e.g. client confirmations).
 */
const entityTypeFor = (category?: string) => (category ? `project-doc-${category.toLowerCase()}` : 'project-doc');

function ago(iso: string): string {
    const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (mins < 60) return `${mins}m ago`;
    if (mins < 60 * 24) return `${Math.round(mins / 60)}h ago`;
    return `${Math.round(mins / 1440)}d ago`;
}

export function DocumentControlWidget({ projectId, category }: { projectId: string; category?: string }) {
    const [attachments, setAttachments] = useState<Attachment[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [dragOver, setDragOver] = useState(false);
    const input = useRef<HTMLInputElement>(null);
    const entityType = entityTypeFor(category);

    const load = useCallback(async () => {
        if (!projectId) {
            setAttachments([]);
            return;
        }
        try {
            setAttachments(await AttachmentsService.list(entityType, projectId));
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not load documents');
        }
    }, [entityType, projectId]);

    useEffect(() => { load(); }, [load]);

    const upload = async (files: FileList | null) => {
        if (!files?.length || !projectId) return;
        setBusy(true);
        setError(null);
        try {
            for (const f of Array.from(files)) await AttachmentsService.upload(f, entityType, projectId);
            await load();
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Upload failed');
        } finally {
            setBusy(false);
            if (input.current) input.current.value = '';
        }
    };

    const remove = async (file: Attachment) => {
        if (!window.confirm(`Delete ${file.fileName}? This cannot be undone.`)) return;
        try {
            await AttachmentsService.remove(file.id);
            await load();
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Delete failed');
        }
    };

    const noProject = !projectId;

    return (
        <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
            <input ref={input} type="file" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
            <div className="p-3 bg-slate-50 border-b border-gray-100 flex justify-between items-center">
                <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-slate-400" />
                    <h3 className="text-xs font-semibold text-slate-500">Document Control</h3>
                </div>
                <Button
                    variant="outline"
                    onClick={() => input.current?.click()}
                    disabled={busy || noProject}
                    title={noProject ? 'Select a project first' : 'Upload documents'}
                >
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                </Button>
            </div>

            {error && <p className="px-4 py-2 text-xs font-semibold text-rose-600">{error}</p>}

            <div className="divide-y divide-gray-50">
                {attachments.map((file) => (
                    <div key={file.id} className="p-3 flex items-center justify-between hover:bg-slate-50/50 group">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors">
                                {file.mimeType?.startsWith('image/') ? <FileImage className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                            </div>
                            <div>
                                <h4 className="text-sm font-semibold text-slate-900 truncate max-w-[150px] capitalize">{file.fileName}</h4>
                                <div className="flex items-center gap-2 mt-0.5">
                                    <span className="text-xs font-semibold text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded capitalize">{category || 'GENERAL'}</span>
                                    <span className="text-xs font-semibold text-slate-300">Added {ago(file.createdAt)}</span>
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => openUrl(AttachmentsService.downloadUrl(file.id), '_blank', 'noopener')}
                                title="Open"
                            >
                                <Eye />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => remove(file)}
                                title="Delete"
                            >
                                <Trash2 />
                            </Button>
                        </div>
                    </div>
                ))}

                {attachments.length === 0 && (
                    <div className="p-3 text-center">
                        <Upload className="w-5 h-5 text-slate-200 mx-auto" />
                        <p className="text-xs font-semibold text-slate-400 mt-3 capitalize">
                            {noProject ? 'Select a project' : 'No documents found'}
                        </p>
                    </div>
                )}
            </div>

            <div className="p-3 bg-slate-50 border-t border-gray-100">
                <button
                    onClick={() => input.current?.click()}
                    disabled={busy || noProject}
                    onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => { e.preventDefault(); setDragOver(false); upload(e.dataTransfer.files); }}
                    className={`w-full py-3 bg-white border-2 border-dashed rounded-lg flex items-center justify-center gap-2 group hover:border-indigo-300 disabled:opacity-50 ${dragOver ? 'border-indigo-400' : 'border-slate-200'}`}
                >
                    <Upload className="w-4 h-4 text-slate-300 group-hover:text-indigo-500" />
                    <span className="text-xs font-semibold text-slate-400 group-hover:text-indigo-600 capitalize">
                        {busy ? 'Uploading…' : 'Drop files or click to upload'}
                    </span>
                </button>
            </div>
        </div>
    );
}
