'use client';

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Upload, Loader2, AlertCircle, ScanText, RefreshCw, ExternalLink, X } from 'lucide-react';
import {
    advancedFeaturesService,
    OCR_DOC_TYPES,
    type OcrDocument,
    type OcrStats,
} from '@/services/advanced-features.service';
import { AttachmentsService } from '@/services/attachments.service';

const STATUS_STYLES: Record<string, string> = {
    completed: 'bg-green-100 text-green-700',
    processing: 'bg-blue-100 text-blue-700',
    queued: 'bg-gray-100 text-gray-700',
    failed: 'bg-red-100 text-red-700',
};

const METHOD_LABEL: Record<string, string> = {
    tesseract: 'Image OCR',
    'pdf-text': 'PDF text layer',
    'pdf-ocr': 'Scanned PDF OCR',
};

const ACCEPT = '.pdf,.png,.jpg,.jpeg,.tif,.tiff,.webp,.bmp';
const MAX_BYTES = 10 * 1024 * 1024;
const POLL_MS = 3000;

const isPending = (d: OcrDocument) => d.status === 'queued' || d.status === 'processing';

export default function OCRPage() {
    const [documents, setDocuments] = useState<OcrDocument[]>([]);
    const [stats, setStats] = useState<OcrStats | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [docType, setDocType] = useState<string>('invoice');
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [dragOver, setDragOver] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    const [selected, setSelected] = useState<OcrDocument | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [reprocessing, setReprocessing] = useState(false);

    const load = useCallback(async (quiet = false) => {
        try {
            if (!quiet) setLoading(true);
            const [list, s] = await Promise.all([
                advancedFeaturesService.listOcrDocuments(),
                advancedFeaturesService.ocrStats(),
            ]);
            setDocuments(list.data);
            setStats(s);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Failed to load OCR documents');
        } finally {
            if (!quiet) setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    // Refresh while documents are being read.
    const pending = documents.some(isPending);
    useEffect(() => {
        if (!pending) return;
        const t = setInterval(() => void load(true), POLL_MS);
        return () => clearInterval(t);
    }, [pending, load]);

    // Keep the open detail in step with the list.
    const selectedId = selected?.id;
    const selectedRow = documents.find((d) => d.id === selectedId);
    const selectedStatus = selectedRow?.status;
    useEffect(() => {
        if (!selectedId || !selectedStatus || selected?.status === selectedStatus) return;
        void advancedFeaturesService.getOcrDocument(selectedId).then(setSelected).catch(() => undefined);
    }, [selectedId, selectedStatus, selected?.status]);

    const upload = async (files: FileList | null) => {
        const list = Array.from(files ?? []);
        if (list.length === 0) return;
        setUploadError(null);
        const tooBig = list.find((f) => f.size > MAX_BYTES);
        if (tooBig) {
            setUploadError(`${tooBig.name} is larger than 10 MB`);
            return;
        }
        setUploading(true);
        try {
            for (const f of list) {
                await advancedFeaturesService.uploadOcrDocument(f, docType);
            }
            await load(true);
        } catch (e) {
            setUploadError(e instanceof Error ? e.message : 'Upload failed');
        } finally {
            setUploading(false);
            if (inputRef.current) inputRef.current.value = '';
        }
    };

    const open = async (doc: OcrDocument) => {
        setSelected(doc);
        setDetailLoading(true);
        try {
            setSelected(await advancedFeaturesService.getOcrDocument(doc.id));
        } catch {
            /* the row's summary stays shown */
        } finally {
            setDetailLoading(false);
        }
    };

    const reprocess = async () => {
        if (!selected) return;
        setReprocessing(true);
        try {
            const doc = await advancedFeaturesService.reprocessOcrDocument(selected.id);
            setSelected(doc);
            await load(true);
        } catch (e) {
            setSelected({ ...selected, error: e instanceof Error ? e.message : 'Failed to read the document again' });
        } finally {
            setReprocessing(false);
        }
    };

    return (
        <div className="p-3">
            <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <Link href="/advanced-features" className={buttonVariants({ variant: 'outline' })}>
                        <ArrowLeft />
                        <span className="text-gray-700">Back</span>
                    </Link>
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900">OCR Integration</h1>
                        <p className="text-gray-600 mt-1">Read text and header fields from scanned invoices, orders and receipts</p>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-2">
                {[
                    { label: 'Total', value: stats?.total ?? 0 },
                    { label: 'Completed', value: stats?.completed ?? 0 },
                    { label: 'Processing', value: stats?.processing ?? 0 },
                    { label: 'Queued', value: stats?.queued ?? 0 },
                    { label: 'Failed', value: stats?.failed ?? 0 },
                ].map((k) => (
                    <div key={k.label} className="bg-white rounded-lg border border-gray-200 p-3">
                        <p className="text-xl font-semibold text-gray-900">{loading ? '—' : k.value}</p>
                        <p className="text-sm text-gray-600 mt-1">{k.label}</p>
                    </div>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
                <div className="lg:col-span-1 space-y-3">
                    <div className="bg-white rounded-lg border border-gray-200 p-3">
                        <h2 className="text-base font-semibold text-gray-900 mb-2">Upload Document</h2>
                        <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="ocr-doc-type">Document type</label>
                        <select
                            id="ocr-doc-type"
                            value={docType}
                            onChange={(e) => setDocType(e.target.value)}
                            className="h-8 w-full mb-3 rounded border border-gray-300 px-2 text-sm"
                        >
                            {OCR_DOC_TYPES.map((t) => (
                                <option key={t.value} value={t.value}>{t.label}</option>
                            ))}
                        </select>
                        <div
                            onClick={() => !uploading && inputRef.current?.click()}
                            onDragOver={(e) => {
                                e.preventDefault();
                                setDragOver(true);
                            }}
                            onDragLeave={() => setDragOver(false)}
                            onDrop={(e) => {
                                e.preventDefault();
                                setDragOver(false);
                                if (!uploading) void upload(e.dataTransfer.files);
                            }}
                            className={`border-2 border-dashed rounded-lg p-3 text-center transition-colors cursor-pointer ${dragOver ? 'border-blue-500 bg-blue-50' : 'border-gray-300 bg-gray-50 hover:border-blue-500'}`}
                        >
                            <div className="w-12 h-12 mx-auto bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mb-2">
                                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                            </div>
                            <p className="text-gray-900 font-medium mb-1">{uploading ? 'Uploading…' : 'Click to upload or drag and drop'}</p>
                            <p className="text-sm text-gray-500">PDF, PNG, JPG, TIFF, WebP up to 10 MB</p>
                            <input
                                ref={inputRef}
                                type="file"
                                accept={ACCEPT}
                                multiple
                                className="hidden"
                                onChange={(e) => void upload(e.target.files)}
                            />
                        </div>
                        {uploadError && (
                            <p className="mt-2 text-sm text-red-600 flex items-center gap-1">
                                <AlertCircle className="w-4 h-4" /> {uploadError}
                            </p>
                        )}
                        <p className="mt-3 text-xs text-gray-500">
                            Text is read on the server. PDFs with a text layer are read directly; scans and photos go through OCR.
                            Found fields are suggestions to check against the document, nothing is posted automatically.
                        </p>
                    </div>

                    {selected && (
                        <div className="bg-white rounded-lg border border-gray-200 p-3">
                            <div className="flex items-start justify-between gap-2 mb-2">
                                <div className="min-w-0">
                                    <h2 className="text-base font-semibold text-gray-900 truncate">{selected.fileName}</h2>
                                    <p className="text-xs text-gray-500">
                                        {selected.method ? METHOD_LABEL[selected.method] ?? selected.method : '—'}
                                        {selected.pages ? ` · ${selected.pages} page${selected.pages === 1 ? '' : 's'}` : ''}
                                        {selected.status === 'completed' ? ` · ${Math.round(selected.confidence * 100)}% confidence` : ''}
                                    </p>
                                </div>
                                <button onClick={() => setSelected(null)} className="p-1 text-gray-500 hover:text-gray-800" aria-label="Close">
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                            <div className="flex gap-2 mb-2">
                                {selected.fileUrl && (
                                    <a
                                        href={AttachmentsService.resolveUrl(selected.fileUrl)}
                                        target="_blank"
                                        rel="noreferrer"
                                        className={buttonVariants({ variant: 'outline', size: 'sm' })}
                                    >
                                        <ExternalLink /> Original
                                    </a>
                                )}
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => void reprocess()}
                                    disabled={reprocessing || isPending(selected)}
                                >
                                    <RefreshCw className={`w-3 h-3 ${reprocessing ? 'animate-spin' : ''}`} /> Read again
                                </Button>
                            </div>
                            {selected.error && <p className="text-sm text-red-600 mb-2">{selected.error}</p>}
                            {isPending(selected) ? (
                                <p className="text-sm text-gray-500 flex items-center gap-2">
                                    <Loader2 className="w-4 h-4 animate-spin" /> Reading the document…
                                </p>
                            ) : (
                                <>
                                    <h3 className="text-sm font-medium text-gray-700 mb-1">Fields found</h3>
                                    {(selected.fields ?? []).length === 0 ? (
                                        <p className="text-sm text-gray-500 mb-2">No labelled fields were recognised.</p>
                                    ) : (
                                        <dl className="mb-3 divide-y divide-gray-100 border rounded-lg">
                                            {(selected.fields ?? []).map((f) => (
                                                <div key={f.name} className="px-2 py-1.5" title={f.source}>
                                                    <dt className="text-xs text-gray-500">{f.label}</dt>
                                                    <dd className="text-sm font-medium text-gray-900 break-all">{f.value}</dd>
                                                </div>
                                            ))}
                                        </dl>
                                    )}
                                    <h3 className="text-sm font-medium text-gray-700 mb-1">Text</h3>
                                    {detailLoading ? (
                                        <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
                                    ) : (
                                        <pre className="text-xs bg-gray-50 border rounded-lg p-2 max-h-80 overflow-auto whitespace-pre-wrap">
                                            {selected.text || '—'}
                                        </pre>
                                    )}
                                </>
                            )}
                        </div>
                    )}
                </div>

                <div className="lg:col-span-2">
                    <div className="bg-white rounded-lg border border-gray-200 p-3">
                        <div className="flex items-center gap-3 mb-2 border-b border-gray-100 pb-3">
                            <div>
                                <h2 className="text-base font-semibold text-gray-900">Processed Documents</h2>
                                <p className="text-sm text-gray-500">Select a document to see its text and fields</p>
                            </div>
                        </div>

                        {loading ? (
                            <div className="flex items-center justify-center gap-2 text-gray-500 py-6">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Loading documents…</span>
                            </div>
                        ) : error ? (
                            <div className="flex flex-col items-center justify-center text-center py-6">
                                <AlertCircle className="w-5 h-5 text-red-500 mb-2" />
                                <p className="text-red-700 font-medium">{error}</p>
                            </div>
                        ) : documents.length === 0 ? (
                            <div className="flex flex-col items-center justify-center text-center py-6">
                                <ScanText className="w-5 h-5 text-gray-400 mb-2" />
                                <p className="text-gray-900 font-medium">No documents processed yet</p>
                                <p className="text-sm text-gray-500 mt-1">Upload an invoice or receipt to get started.</p>
                            </div>
                        ) : (
                            <div className="border rounded-lg overflow-hidden">
                                <DataGrid emptyText={null}>
                                    <thead>
                                        <tr>
                                            <th>File</th>
                                            <th>Type</th>
                                            <th>Uploaded</th>
                                            <th>Status</th>
                                            <th className="text-right">Fields</th>
                                            <th className="text-right">Confidence</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {documents.map((doc) => (
                                            <tr
                                                key={doc.id}
                                                onClick={() => void open(doc)}
                                                className={`cursor-pointer hover:bg-gray-50 ${selectedId === doc.id ? 'bg-blue-50' : ''}`}
                                            >
                                                <td className="text-gray-900">{doc.fileName}</td>
                                                <td className="text-gray-600 capitalize">{(doc.docType ?? '').replace(/_/g, ' ')}</td>
                                                <td className="text-gray-600">{dateTimeText(doc.uploadedAt)}</td>
                                                <td>
                                                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium capitalize ${STATUS_STYLES[doc.status] ?? STATUS_STYLES.queued}`}>
                                                        {doc.status}
                                                    </span>
                                                </td>
                                                <td className="text-gray-900 text-right">{doc.status === 'completed' ? (doc.fields ?? []).length : '—'}</td>
                                                <td className="text-gray-900 text-right">
                                                    {doc.status === 'completed' ? `${Math.round((doc.confidence ?? 0) * 100)}%` : '—'}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </DataGrid>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
