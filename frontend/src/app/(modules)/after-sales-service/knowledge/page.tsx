'use client'

import { useState, useEffect } from 'react'
import {
    BookOpen,
    Search,
    FileText,
    CheckCircle,
    AlertCircle,
    HelpCircle,
    ChevronRight,
    Download
} from 'lucide-react'
import Link from 'next/link'
import { AfterSalesKnowledgeService, apiErrorMessage } from '@/services/after-sales-knowledge.service'

type KbKind = 'Article' | 'Manual' | 'Troubleshooting' | 'FAQ'

const BASE = '/after-sales-service/knowledge'

interface KnowledgeArticle {
    id: string
    title: string
    category: KbKind
    description: string
    href: string
    lastUpdated: string
    views: number
    tags: string[]
}

export default function KnowledgeBasePage() {
    const [searchQuery, setSearchQuery] = useState('')
    const [activeCategory, setActiveCategory] = useState<'All' | KbKind>('All')

    const [articles, setArticles] = useState<KnowledgeArticle[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState<string | null>(null)

    useEffect(() => {
        let cancelled = false
        const load = async () => {
            setIsLoading(true)
            setLoadError(null)
            try {
                const day = (d?: string | null) => (d ?? '').slice(0, 10)
                const [articles, faqs, manuals, guides] = await Promise.all([
                    AfterSalesKnowledgeService.listArticles({ status: 'published' }),
                    AfterSalesKnowledgeService.listFaqs({ status: 'active' }),
                    AfterSalesKnowledgeService.listManuals(),
                    AfterSalesKnowledgeService.listGuides({ status: 'published' }),
                ])
                const mapped: KnowledgeArticle[] = [
                    ...articles.map((a) => ({
                        id: a.id, title: a.title, category: 'Article' as const,
                        description: a.summary || a.content, lastUpdated: day(a.updatedAt),
                        views: a.viewCount, tags: a.tags ?? [], href: `${BASE}/articles`,
                    })),
                    ...faqs.map((f) => ({
                        id: f.id, title: f.question, category: 'FAQ' as const, description: f.answer,
                        lastUpdated: day(f.updatedAt), views: f.views, tags: [f.category], href: `${BASE}/faqs`,
                    })),
                    ...manuals.map((m) => ({
                        id: m.id, title: m.title, category: 'Manual' as const, description: m.description ?? '',
                        lastUpdated: day(m.datePublished ?? m.createdAt), views: m.downloads,
                        tags: [m.category, ...(m.productModel ? [m.productModel] : [])], href: `${BASE}/manuals`,
                    })),
                    ...guides.map((g) => ({
                        id: g.id, title: g.title, category: 'Troubleshooting' as const,
                        description: (g.symptoms ?? []).join(' • ') || g.symptom || '',
                        lastUpdated: day(g.updatedAt), views: g.views, tags: [g.category], href: `${BASE}/troubleshooting`,
                    })),
                ]
                if (!cancelled) setArticles(mapped)
            } catch (err) {
                if (!cancelled) {
                    setLoadError(apiErrorMessage(err, 'Failed to load the knowledge base'))
                    setArticles([])
                }
            } finally {
                if (!cancelled) setIsLoading(false)
            }
        }
        load()
        return () => {
            cancelled = true
        }
    }, [])

    const filteredArticles = articles.filter(article => {
        const matchesSearch = (article.title ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
            (article.tags ?? []).some(t => t.toLowerCase().includes(searchQuery.toLowerCase()))
        const matchesCategory = activeCategory === 'All' || article.category === activeCategory
        return matchesSearch && matchesCategory
    })

    return (
        <div className="w-full min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 px-6 py-8">
            <div className="max-w-6xl mx-auto space-y-8">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
                            <BookOpen className="h-8 w-8 text-blue-600" />
                            Knowledge Base
                        </h1>
                        <p className="text-gray-600 mt-2">Access repair manuals, troubleshooting guides, and FAQs</p>
                    </div>
                    <div className="relative w-full md:w-96">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search articles, tags, or equipment..."
                            className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none shadow-sm"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-2">
                    {['All', 'Article', 'Manual', 'Troubleshooting', 'FAQ'].map((cat) => (
                        <button
                            key={cat}
                            onClick={() => setActiveCategory(cat as any)}
                            className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${activeCategory === cat
                                    ? 'bg-blue-600 text-white shadow-md'
                                    : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'
                                }`}
                        >
                            {cat}
                        </button>
                    ))}
                </div>

                {isLoading && (
                    <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
                        Loading knowledge articles…
                    </div>
                )}
                {loadError && !isLoading && (
                    <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        <AlertCircle className="h-4 w-4" />
                        {loadError}
                    </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredArticles.map((article) => (
                        <div key={article.id} className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-lg transition-all flex flex-col group">
                            <div className="p-6 flex-1">
                                <div className="flex items-center justify-between mb-4">
                                    <span className={`px-2 py-1 rounded text-xs font-bold uppercase ${article.category === 'Manual' ? 'bg-green-100 text-green-700' :
                                            article.category === 'Troubleshooting' ? 'bg-red-100 text-red-700' :
                                                'bg-blue-100 text-blue-700'
                                        }`}>
                                        {article.category}
                                    </span>
                                    <span className="text-xs text-gray-400 flex items-center gap-1">
                                        <FileText className="h-3 w-3" />
                                        {article.views} views
                                    </span>
                                </div>
                                <h3 className="text-lg font-bold text-gray-900 group-hover:text-blue-600 transition-colors">
                                    {article.title}
                                </h3>
                                <p className="text-sm text-gray-600 mt-2 line-clamp-3">
                                    {article.description}
                                </p>
                                <div className="flex flex-wrap gap-1 mt-4">
                                    {(article.tags ?? []).map(tag => (
                                        <span key={tag} className="px-2 py-0.5 bg-gray-100 text-gray-500 text-[10px] rounded uppercase tracking-wider font-semibold">
                                            #{tag}
                                        </span>
                                    ))}
                                </div>
                            </div>
                            <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 rounded-b-xl flex items-center justify-between">
                                <span className="text-xs text-gray-500">Updated: {article.lastUpdated}</span>
                                <Link
                                    href={article.href}
                                    className="text-blue-600 hover:text-blue-700 font-semibold text-sm flex items-center gap-1"
                                >
                                    Read Now
                                    <ChevronRight className="h-4 w-4" />
                                </Link>
                            </div>
                        </div>
                    ))}
                </div>

                {!isLoading && !loadError && filteredArticles.length === 0 && (
                    <div className="py-20 text-center">
                        <HelpCircle className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                        <h2 className="text-xl font-semibold text-gray-600">No articles found matching your criteria</h2>
                        <button
                            onClick={() => { setSearchQuery(''); setActiveCategory('All') }}
                            className="text-blue-600 mt-2 hover:underline"
                        >
                            Clear all filters
                        </button>
                    </div>
                )}

                <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-2xl p-8 text-white flex flex-col md:flex-row items-center justify-between gap-6 shadow-xl">
                    <div className="space-y-2">
                        <h2 className="text-2xl font-bold">Can't find what you're looking for?</h2>
                        <p className="text-blue-100">Our technical experts are available 24/7 to assist you with complex repairs.</p>
                    </div>
                    <div className="flex gap-3">
                        <Link
                            href="/after-sales-service/service-requests/add"
                            className="px-6 py-3 bg-white text-blue-700 rounded-xl font-bold hover:bg-blue-50 transition-colors shadow-lg"
                        >
                            Open Support Ticket
                        </Link>
                        <Link
                            href={`${BASE}/manuals`}
                            className="px-6 py-3 bg-blue-500/30 text-white border border-blue-400/50 rounded-xl font-bold hover:bg-blue-500/50 transition-colors"
                        >
                            Browse Manuals
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    )
}
