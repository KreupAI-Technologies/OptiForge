'use client';

import { DataGrid } from '@/components/data-grid';
import { buttonVariants } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { ArrowLeft, Folder, FileText, Download, Search, Grid, List, } from 'lucide-react';
import Link from 'next/link';
import { PortalService, type PortalDocumentItem } from '@/services/portal.service';
import { rowMatches } from '@/lib/row-search';

interface DocView { id: string; name: string; type: 'folder' | 'file'; items?: string; size?: string; date: string; downloadUrl?: string; }

function formatBytes(bytes: number): string {
    const b = Number(bytes) || 0;
    if (b <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(Math.floor(Math.log(b) / Math.log(1024)), units.length - 1);
    return `${(b / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function formatDate(value?: string): string {
    if (!value) return '';
    const d = new Date(value);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: '2-digit' });
}

export default function PortalDocumentsPage() {
    const [searchTerm, setSearchTerm] = useState('');
    const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
    const [files, setFiles] = useState<DocView[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const raw = await PortalService.getDocuments();
                if (cancelled) return;
                setFiles((raw as PortalDocumentItem[]).map((d) => {
                    const isFolder = d.docType === 'folder';
                    return {
                        id: String(d.id),
                        name: d.name ?? 'Untitled',
                        type: isFolder ? 'folder' : 'file',
                        items: isFolder ? `${Number(d.itemCount ?? 0)} items` : undefined,
                        size: isFolder ? undefined : formatBytes(Number(d.sizeBytes ?? 0)),
                        date: formatDate(d.updatedAt ?? d.createdAt),
                        downloadUrl: d.downloadUrl || undefined,
                    } as DocView;
                }));
            } catch (err) {
                if (!cancelled) {
                    setLoadError(err instanceof Error ? err.message : 'Failed to load documents');
                    setFiles([]);
                }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
    }, []);

    return (
        <div className="p-3">
            <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <Link href="/portal" className={buttonVariants({ variant: 'outline' })}>
                        <ArrowLeft />
                        <span className="text-gray-700">Back</span>
                    </Link>
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900">Documents</h1>
                        <p className="text-gray-600 mt-1">Access your invoices, contracts, and project files</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                </div>
            </div>

            {/* Toolbar */}
            <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3 flex items-center justify-between">
                <div className="relative w-96">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                    <input
                        type="text"
                        placeholder="Search documents..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                    />
                </div>
                <div className="flex items-center gap-2 border-l border-gray-200 pl-4">
                    <button
                        onClick={() => setViewMode('list')}
                        className={`p-2 rounded-lg ${viewMode === 'list' ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:bg-gray-50'}`}
                    >
                        <List className="w-4 h-4" />
                    </button>
                    <button
                        onClick={() => setViewMode('grid')}
                        className={`p-2 rounded-lg ${viewMode === 'grid' ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:bg-gray-50'}`}
                    >
                        <Grid className="w-4 h-4" />
                    </button>
                </div>
            </div>

            {loadError && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2 text-sm mb-2">
                    {loadError}
                </div>
            )}

            {/* File List */}
            {isLoading ? (
                <div className="bg-white rounded-lg border border-gray-200 p-3 text-center text-sm text-gray-500">
                    Loading documents…
                </div>
            ) : files.length === 0 ? (
                <div className="bg-white rounded-lg border border-gray-200 p-3 text-center text-sm text-gray-500">
                    No documents found.
                </div>
            ) : viewMode === 'list' ? (
                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                    <DataGrid search={false} emptyText={null}>
                        <thead>
                            <tr>
                                <th>Name</th>
                                <th>Date Modified</th>
                                <th>Size / Items</th>
                                <th className="text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {files.filter((r) => rowMatches(r, searchTerm)).map((file) => (
                                <tr key={file.id} className="group">
                                    <td className="flex items-center gap-3">
                                        {file.type === 'folder' ? (
                                            <div className="flex-shrink-0 text-gray-400">
                                                <Folder className="h-4 w-4" />
                                            </div>
                                        ) : (
                                            <div className="flex-shrink-0 text-gray-400">
                                                <FileText className="h-4 w-4" />
                                            </div>
                                        )}
                                        <span className="font-medium text-gray-900">{file.name}</span>
                                    </td>
                                    <td className="text-gray-500">{file.date}</td>
                                    <td className="text-gray-500">{file.type === 'folder' ? file.items : file.size}</td>
                                    <td className="text-right">
                                        {file.downloadUrl ? (
                                            <a href={file.downloadUrl} target="_blank" rel="noopener noreferrer" title="Download" className="inline-flex p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100">
                                                <Download className="w-4 h-4" />
                                            </a>
                                        ) : (
                                            <span className="text-xs text-gray-400">{file.type === 'folder' ? '' : 'No file'}</span>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </DataGrid>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
                    {files.filter((r) => rowMatches(r, searchTerm)).map((file) => (
                        <div key={file.id} className="bg-white rounded-lg border border-gray-200 p-3 group cursor-pointer">
                            <div className="flex justify-between items-start mb-2">
                                {file.type === 'folder' ? (
                                    <div className="flex-shrink-0 text-gray-400">
                                        <Folder className="h-4 w-4" />
                                    </div>
                                ) : (
                                    <div className="flex-shrink-0 text-gray-400">
                                        <FileText className="h-4 w-4" />
                                    </div>
                                )}
                                {file.downloadUrl && (
                                    <a href={file.downloadUrl} target="_blank" rel="noopener noreferrer" title="Download" className="text-gray-400 hover:text-gray-600">
                                        <Download className="w-4 h-4" />
                                    </a>
                                )}
                            </div>
                            <h3 className="font-medium text-gray-900 truncate mb-1">{file.name}</h3>
                            <div className="flex justify-between items-center text-xs text-gray-500">
                                <span>{file.date}</span>
                                <span>{file.type === 'folder' ? file.items : file.size}</span>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
