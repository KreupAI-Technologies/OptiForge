'use client';

import { cn } from '@/lib/utils';
import { buttonVariants, cardLink } from '@/components/ui/button';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { HelpCircle, BookOpen, MessageCircle, Search, FileText, Loader2, AlertCircle } from 'lucide-react';
import { supportPagesService } from '@/services/support-pages.service';

interface Faq {
    id: string;
    faqId?: string;
    question: string;
    answer?: string;
    category?: string;
    views?: number;
    featured?: boolean;
}

export default function HelpPage() {
    const [searchQuery, setSearchQuery] = useState('');
    const [faqs, setFaqs] = useState<Faq[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                setLoading(true);
                setError(null);
                const rows = (await supportPagesService.getFaqs()) as Faq[];
                if (active) setFaqs(rows);
            } catch (e) {
                if (active) setError(e instanceof Error ? e.message : 'Failed to load help content');
            } finally {
                if (active) setLoading(false);
            }
        })();
        return () => { active = false; };
    }, []);

    const filteredFaqs = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return faqs;
        return faqs.filter(
            (f) => (f.question ?? '').toLowerCase().includes(q) || (f.answer || '').toLowerCase().includes(q),
        );
    }, [faqs, searchQuery]);

    // Derive browse-by-category cards from the real FAQ data.
    const categories = useMemo(() => {
        const map = new Map<string, number>();
        for (const f of faqs) {
            const cat = f.category || 'General';
            map.set(cat, (map.get(cat) || 0) + 1);
        }
        return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
    }, [faqs]);

    const popular = useMemo(
        () => [...faqs].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 4),
        [faqs],
    );

    const categoryColors = ['bg-blue-500', 'bg-purple-500', 'bg-green-500', 'bg-red-500', 'bg-orange-500', 'bg-teal-500'];

    return (
        <div className="p-3">
            <div className="w-full">
                {/* Header */}
                <div className="text-center mb-3">
                    <h1 className="text-xl font-semibold text-gray-900 mb-2">How can we help you?</h1>
                    <p className="text-gray-600 text-base mb-2">Search our knowledge base or browse by category</p>

                    {/* Search Bar */}
                    <div className="max-w-2xl">
                        <div className="relative">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Search for help articles, guides, or tutorials..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="h-8 w-full pl-12 rounded border border-gray-300 px-2 text-sm"
                            />
                        </div>
                    </div>
                </div>

                {error && (
                    <div className="flex items-center gap-2 p-3 mb-2 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                        <AlertCircle className="w-4 h-4" /> {error}
                    </div>
                )}

                {/* Quick Actions */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
                    <Link href="/documentation" className={cn(cardLink, 'block text-center')}>
                        <BookOpen />
                        <h3 className="font-semibold text-gray-900 mb-2">Documentation</h3>
                        <p className="text-sm text-gray-600">Complete system documentation and user guides</p>
                    </Link>

                    <Link href="/support/incidents" className={cn(cardLink, 'block text-center')}>
                        <MessageCircle />
                        <h3 className="font-semibold text-gray-900 mb-2">Contact Support</h3>
                        <p className="text-sm text-gray-600">Get help from our support team</p>
                    </Link>
                </div>

                {loading ? (
                    <div className="flex items-center justify-center py-6 text-gray-400">
                        <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading help center…
                    </div>
                ) : (
                    <>
                        {/* Help Categories */}
                        {categories.length > 0 && (
                            <div className="mb-2">
                                <h2 className="text-base font-semibold text-gray-900 mb-2">Browse by Category</h2>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                                    {categories.map((category, i) => (
                                        <button
                                            key={category.name}
                                            onClick={() => setSearchQuery('')}
                                            className="bg-white rounded-lg border border-gray-200 p-3 text-left"
                                        >
                                            <div className={`${categoryColors[i % categoryColors.length]} w-12 h-12 rounded-lg flex items-center justify-center mb-2`}>
                                                <HelpCircle className="w-4 h-4 text-white" />
                                            </div>
                                            <h3 className="text-sm font-semibold text-gray-900 mb-2">{category.name}</h3>
                                            <p className="text-sm text-blue-600 font-medium">{category.count} article{category.count === 1 ? '' : 's'}</p>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Popular Articles */}
                        {popular.length > 0 && (
                            <div className="mb-2">
                                <h2 className="text-base font-semibold text-gray-900 mb-2">Popular Questions</h2>
                                <div className="bg-white rounded-lg border border-gray-200 divide-y divide-gray-200">
                                    {popular.map((f) => (
                                        <div key={f.id} className="flex items-center justify-between p-3">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <FileText className="w-4 h-4 text-gray-400 shrink-0" />
                                                <div className="min-w-0">
                                                    <h4 className="font-medium text-gray-900 truncate">{f.question}</h4>
                                                    <span className="text-sm text-gray-500">{f.category || 'General'} · {f.views || 0} views</span>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* FAQs */}
                        <div>
                            <h2 className="text-base font-semibold text-gray-900 mb-2">Frequently Asked Questions</h2>
                            {filteredFaqs.length === 0 ? (
                                <div className="bg-white rounded-lg border border-gray-200 p-3 text-center text-sm text-gray-500">
                                    {searchQuery ? `No FAQs match “${searchQuery}”.` : 'No FAQs available yet.'}
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {filteredFaqs.map((faq) => (
                                        <div key={faq.id} className="bg-white rounded-lg border border-gray-200 p-3">
                                            <h4 className="font-semibold text-gray-900 mb-2">{faq.question}</h4>
                                            <p className="text-gray-600">{faq.answer}</p>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </>
                )}

                {/* Contact Support */}
                <div className="mt-3 rounded-lg p-3 text-center bg-white border border-gray-200 text-gray-900">
                    <h3 className="text-sm font-semibold mb-2">Still need help?</h3>
                    <p className="mb-2">Our support team is here to assist you</p>
                    <div className="flex gap-2 justify-center">
                        <Link href="/support/incidents" className={buttonVariants({ variant: 'ghost' })}>
                            Create Support Ticket
                        </Link>
                        <a href="mailto:support@kreupai.com" className={buttonVariants()}>
                            Email Support
                        </a>
                    </div>
                </div>
            </div>
        </div>
    );
}
