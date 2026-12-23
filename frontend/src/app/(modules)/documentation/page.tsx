'use client';

import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { FileText, Search, ChevronRight, Download, Loader2, AlertCircle } from 'lucide-react';
import { DocumentationService, DocArticle } from '@/services/documentation.service';

export default function DocumentationPage() {
    const [searchQuery, setSearchQuery] = useState('');
    const [articles, setArticles] = useState<DocArticle[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                setLoading(true);
                setError(null);
                const rows = await DocumentationService.getArticles();
                if (active) setArticles(rows);
            } catch (e) {
                if (active) setError(e instanceof Error ? e.message : 'Failed to load documentation');
            } finally {
                if (active) setLoading(false);
            }
        })();
        return () => { active = false; };
    }, []);

    const filtered = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return articles;
        return articles.filter(
            (a) =>
                (a.title ?? '').toLowerCase().includes(q) ||
                (a.body || '').toLowerCase().includes(q) ||
                (a.tags || '').toLowerCase().includes(q),
        );
    }, [articles, searchQuery]);

    const grouped = useMemo(() => {
        const map = new Map<string, DocArticle[]>();
        for (const a of filtered) {
            const cat = a.category || 'General';
            if (!map.has(cat)) map.set(cat, []);
            map.get(cat)!.push(a);
        }
        return Array.from(map.entries());
    }, [filtered]);

    return (
        <div className="p-3">
            <div className="w-full">
                {/* Header */}
                <div className="mb-3">
                    <div className="flex items-center gap-3 mb-2">
                        <div>
                            <h1 className="text-xl font-semibold text-gray-900">Documentation</h1>
                            <p className="text-gray-600">Complete guides and references for OptiForge ERP</p>
                        </div>
                    </div>

                    {/* Search */}
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search documentation..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>
                </div>

                {/* Quick Access Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
                    <div className="bg-white rounded-lg border border-gray-200 p-3">
                        <h3 className="font-semibold text-gray-900 mb-2">Categories</h3>
                        <p className="text-xl font-semibold text-blue-600 mb-2">{loading ? '—' : grouped.length}</p>
                        <p className="text-sm text-gray-600">Topic areas covered</p>
                    </div>

                    <div className="bg-white rounded-lg border border-gray-200 p-3">
                        <h3 className="font-semibold text-gray-900 mb-2">Total Articles</h3>
                        <p className="text-xl font-semibold text-green-600 mb-2">{loading ? '—' : articles.length}</p>
                        <p className="text-sm text-gray-600">Comprehensive coverage</p>
                    </div>

                    <div className="bg-white rounded-lg border border-gray-200 p-3">
                        <h3 className="font-semibold text-gray-900 mb-2">Download PDF</h3>
                        <button onClick={() => window.print()} title="Use your browser's Save as PDF" className="flex items-center gap-2 text-blue-600 hover:text-blue-700">
                            <Download className="w-4 h-4" />
                            Full Documentation
                        </button>
                    </div>
                </div>

                {/* Documentation Sections */}
                {loading ? (
                    <div className="flex items-center justify-center py-6 text-gray-400">
                        <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading documentation…
                    </div>
                ) : error ? (
                    <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                        <AlertCircle className="w-4 h-4" /> {error}
                    </div>
                ) : grouped.length === 0 ? (
                    <div className="py-6 text-center text-gray-500">
                        {searchQuery ? `No articles match “${searchQuery}”.` : 'No documentation articles available yet.'}
                    </div>
                ) : (
                    <div className="space-y-2">
                        {grouped.map(([category, docs]) => (
                            <div key={category}>
                                <h2 className="text-base font-semibold text-gray-900 mb-2">{category}</h2>
                                <div className="bg-white rounded-lg border border-gray-200 divide-y divide-gray-200">
                                    {docs.map((doc) => (
                                        <Link
                                            key={doc.id}
                                            href={`/documentation/${doc.slug}`}
                                            className={cn(buttonVariants({ variant: 'ghost' }), 'justify-between')}
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                                                <div className="min-w-0">
                                                    <h4 className="font-medium text-gray-900 truncate">{doc.title}</h4>
                                                    <p className="text-sm text-gray-500 truncate">
                                                        {doc.tags ? (doc.tags ?? '').split(',').slice(0, 3).join(' · ') : category}
                                                    </p>
                                                </div>
                                            </div>
                                            <ChevronRight />
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* Help Section */}
                <div className="mt-3 rounded-lg p-3 text-center bg-white border border-gray-200 text-gray-900">
                    <h3 className="text-sm font-semibold mb-2">Need Additional Help?</h3>
                    <p className="mb-2">Visit our help center or contact support for personalized assistance</p>
                    <Link
                        href="/help"
                        className={buttonVariants({ variant: 'ghost' })}
                    >
                        Visit Help Center
                    </Link>
                </div>
            </div>
        </div>
    );
}
